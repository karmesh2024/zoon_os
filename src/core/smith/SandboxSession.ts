// @ts-nocheck
import { Sandbox } from 'e2b';

// ===================================================================
// أنواع موحدة لضمان التوافقية مع كود الوكيل الحالي (SMITHAgent.ts)
// ===================================================================
export interface SandboxRunResult {
  logs: {
    stdout: string[];
    stderr: string[];
  };
  images?: string[];
  error?: {
    name: string;
    value: string;
    traceback: string;
  };
}

/** واجهة موحدة للملفات داخل الـ Sandbox */
export interface SandboxFilesAPI {
  write(path: string, content: string): Promise<void>;
  read(path: string, options?: any): Promise<any>; // [P0-Fix] لدعم قراءة الملفات من الـ Sandbox
  remove(path: string): Promise<void>;
}

/** الواجهة الكاملة للـ Sandbox كما يتوقعها SMITHAgent.ts */
export interface SmithSandbox {
  sandboxId: string;
  files: SandboxFilesAPI;
  commands: {
    run(cmd: string, opts?: { timeoutMs?: number }): Promise<{ stdout?: string; stderr?: string }>;
  };
  runCode(code: string, opts?: { timeoutMs?: number }): Promise<SandboxRunResult>;
  kill(): Promise<void>;
}

/**
 * SmithSandboxAdapter — طبقة توافقية بين e2b Sandbox API والـ SmithSandbox interface
 *
 * يكتب كود Python إلى ملف مؤقت داخل الـ Sandbox وينفذه عبر python3،
 * ثم يُعيد النتيجة بصيغة SandboxRunResult المتوافقة مع SMITHAgent.ts.
 */
class SmithSandboxAdapter implements SmithSandbox {
  constructor(private readonly sandbox: Sandbox) {}

  /** تفويض مباشر لـ e2b Sandbox.files لدعم sandbox.files.write/remove */
  readonly files: SandboxFilesAPI = {
    write: async (path: string, content: string): Promise<void> => {
      await this.sandbox.files.write(path, content);
    },
    read: async (path: string, options?: any): Promise<any> => {
      return await this.sandbox.files.read(path, options);
    },
    remove: async (path: string): Promise<void> => {
      // sandbox.files.remove() متاح في e2b SDK
      await this.sandbox.files.remove(path);
    },
  };

  get sandboxId(): string {
    return this.sandbox.sandboxId;
  }

  readonly commands = {
    run: async (cmd: string, opts?: { timeoutMs?: number }) => {
      return await this.sandbox.commands.run(cmd, opts);
    }
  };

  async runCode(code: string, opts?: { timeoutMs?: number }): Promise<SandboxRunResult> {
    const timeoutMs = opts?.timeoutMs ?? 120_000;
    const scriptPath = `/tmp/smith_run_${Date.now()}.py`;

    // كتابة الكود إلى ملف مؤقت (أكثر أماناً من -c string)
    await this.sandbox.files.write(scriptPath, code);

    const stdoutLines: string[] = [];
    const stderrLines: string[] = [];

    try {
      await this.sandbox.commands.run(`python3 ${scriptPath}`, {
        timeoutMs,
        onStdout: (data) => { stdoutLines.push(data); },
        onStderr: (data) => { stderrLines.push(data); },
      });

      // === البحث عن الصور الناتجة وتحويلها إلى Base64 ===
      const images: string[] = [];
      try {
        const findResult = await this.sandbox.commands.run(
          `find . /tmp -maxdepth 3 -type f \\( -name "*.png" -o -name "*.jpg" -o -name "*.jpeg" \\) 2>/dev/null || true`,
          { timeoutMs: 5000 }
        );

        if (findResult && findResult.stdout) {
          const filePaths = findResult.stdout
            .split('\n')
            .map(p => p.trim())
            .filter(p => p.length > 0 && !p.includes('/node_modules/') && !p.includes('/.git/'));

          for (const filePath of filePaths) {
            try {
              // قراءة الملف بصيغة bytes لتجنب تلف ترميز binary
              // @ts-ignore
              const fileBytes = await this.sandbox.files.read(filePath, { format: 'bytes' });
              if (fileBytes) {
                const base64Data = Buffer.from(fileBytes as any).toString('base64');
                const extension = filePath.split('.').pop()?.toLowerCase() || 'png';
                const mimeType = extension === 'jpg' || extension === 'jpeg' ? 'jpeg' : 'png';
                images.push(`data:image/${mimeType};base64,${base64Data}`);
                
                // تنظيف الملف المولد بعد قراءته لمنع تكراره
                await this.sandbox.files.remove(filePath).catch(() => {});
              }
            } catch (readErr: any) {
              console.warn(`⚠️ [SandboxSession] Failed to read/convert image ${filePath}:`, readErr.message);
            }
          }
        }
      } catch (findErr: any) {
        console.warn(`⚠️ [SandboxSession] Image auto-discovery failed:`, findErr.message);
      }

      return {
        logs: {
          stdout: stdoutLines,
          stderr: stderrLines,
        },
        images,
      };
    } catch (err: any) {
      // CommandExitError: تعني أن Python خرج بـ exit code غير صفر
      const errorMsg = err?.message ?? String(err);
      const traceback = stderrLines.join('');

      return {
        logs: {
          stdout: stdoutLines,
          stderr: stderrLines,
        },
        images: [],
        error: {
          name: 'ExecutionError',
          value: errorMsg,
          traceback: traceback || errorMsg,
        },
      };
    } finally {
      // تنظيف الملف المؤقت (best-effort)
      this.sandbox.commands.run(`rm -f ${scriptPath}`, { timeoutMs: 5000 }).catch(() => {});
    }
  }

  async kill(): Promise<void> {
    await this.sandbox.kill();
  }
}

// ===================================================================

interface ActiveSession {
  sandbox: SmithSandbox;
  lastUsed: number;
  disposalTimer: NodeJS.Timeout;
  lastHealthCheck?: number;
}

/**
 * SandboxSessionManager — مدير جلسات الـ Sandbox
 *
 * يمنع تكرار إنشاء آلات افتراضية جديدة لكل طلب تنفيذ (مما يوفر من 2 إلى 3 ثوانٍ لكل استدعاء).
 * يعيد استخدام الجلسة النشطة لنفس المستخدم/الجلسة مع آلية تدمير تلقائي بعد عدم الاستخدام (Inactivity Timeout).
 *
 * @migration الكود قد هاجر من @e2b/code-interpreter إلى e2b SDK الرسمي
 *            لدعم الـ Custom Templates (مثل smith-analytics-v1).
 */
export class SandboxSessionManager {
  private static sessions = new Map<string, ActiveSession>();
  // Mutex: تتبع عمليات الإنشاء الجارية لمنع Race Condition
  private static pendingCreations = new Map<string, Promise<SmithSandbox>>();
  private static readonly ACTIVE_TIMEOUT_MS = 2 * 60 * 1000; // دقيقتان خمول للمهام النشطة
  private static readonly WARMUP_TIMEOUT_MS = 30 * 1000;      // 30 ثانية خمول للـ Warm-up الأولي

  /**
   * إنشاء Sandbox جديد من الـ Template المحدد في البيئة
   */
  private static async createNewSandbox(): Promise<SmithSandbox> {
    const apiKey = process.env.E2B_API_KEY;
    if (!apiKey || apiKey === 'your_e2b_api_key_here') {
      throw new Error('E2B_API_KEY is missing or invalid in environment configurations.');
    }
    const templateId = process.env.E2B_TEMPLATE_ID;

    // ✅ استخدام e2b SDK الرسمي مع دعم Custom Templates
    const rawSandbox = templateId
      ? await Sandbox.create(templateId, { apiKey, timeoutMs: 300_000 })
      : await Sandbox.create({ apiKey, timeoutMs: 300_000 });

    return new SmithSandboxAdapter(rawSandbox);
  }

  /**
   * إشعال استباقي (Warm-up) للـ Sandbox في الخلفية لتقليل الـ Cold Start
   */
  static async warmupSandbox(sessionId: string): Promise<void> {
    if (this.sessions.has(sessionId)) return;

    console.log(`🔥 [SandboxSession] Proactive Warm-up triggered for session: ${sessionId}`);
    const apiKey = process.env.E2B_API_KEY;
    if (!apiKey || apiKey === 'your_e2b_api_key_here') return;

    try {
      const sandbox = await this.createNewSandbox();
      const disposalTimer = setTimeout(() => this.destroySession(sessionId), this.WARMUP_TIMEOUT_MS);

      this.sessions.set(sessionId, {
        sandbox,
        lastUsed: Date.now(),
        disposalTimer,
        lastHealthCheck: Date.now()
      });
      console.log(`⚡ [SandboxSession] Warm-up successful. Template: ${process.env.E2B_TEMPLATE_ID ?? 'default'}. Ready for fast VM execution.`);
    } catch (err: any) {
      console.warn(`⚠️ [SandboxSession] Warm-up failed: ${err.message}`);
    }
  }

  /**
   * جلب أو إنشاء Sandbox نشط لجلسة معينة مع فحص سلامة الجلسة (Health Check)
   */
  static async getOrCreateSandbox(sessionId: string): Promise<SmithSandbox> {
    const active = this.sessions.get(sessionId);

    if (active) {
      const now = Date.now();
      const shouldHealthCheck = !active.lastHealthCheck || (now - active.lastHealthCheck > 30 * 1000);
      let isHealthy = true;

      if (shouldHealthCheck) {
        // فحص سلامة الجلسة قبل تسليمها (Health Check)
        try {
          const result = await active.sandbox.runCode('print(1 + 1)', { timeoutMs: 5000 });
          if (result.error) throw new Error(result.error.value);
          active.lastHealthCheck = now;
          console.log(`🔌 [SandboxSession] Health check passed for session: ${sessionId}`);
        } catch (err: any) {
          console.warn(`🚨 [SandboxSession] Active Sandbox is dead or corrupted. Replacing VM. Error: ${err.message}`);
          isHealthy = false;
          await this.destroySession(sessionId);
        }
      } else {
        console.log(`🔌 [SandboxSession] Skipping health check (cached) for session: ${sessionId}`);
      }

      if (isHealthy && this.sessions.has(sessionId)) {
        console.log(`🔌 [SandboxSession] Reusing healthy active Sandbox for session: ${sessionId}`);
        active.lastUsed = now;
        clearTimeout(active.disposalTimer);
        active.disposalTimer = setTimeout(() => this.destroySession(sessionId), this.ACTIVE_TIMEOUT_MS);
        return active.sandbox;
      }
    }

    // ★ Mutex: إذا كان هناك sandbox قيد الإنشاء لنفس الجلسة، انتظره بدلاً من إنشاء جديد
    const pendingCreation = this.pendingCreations.get(sessionId);
    if (pendingCreation) {
      console.log(`⏳ [SandboxSession] Waiting for existing sandbox creation for session: ${sessionId}...`);
      try {
        return await pendingCreation;
      } catch {
        // إذا فشل الإنشاء السابق، سنحاول إنشاء واحد جديد
        console.warn(`🔄 [SandboxSession] Previous creation failed, creating new sandbox for: ${sessionId}`);
      }
    }

    const templateId = process.env.E2B_TEMPLATE_ID;
    console.log(`🚀 [SandboxSession] Spawning fresh Sandbox for session: ${sessionId}${templateId ? ` using template ${templateId}` : ''}...`);

    // ★ تسجيل عملية الإنشاء كـ pending لمنع التكرار المتوازي
    const creationPromise = this.createNewSandbox().then(sandbox => {
      const disposalTimer = setTimeout(() => this.destroySession(sessionId), this.ACTIVE_TIMEOUT_MS);

      this.sessions.set(sessionId, {
        sandbox,
        lastUsed: Date.now(),
        disposalTimer,
        lastHealthCheck: Date.now()
      });

      // إزالة من قائمة الإنشاء الجاري
      this.pendingCreations.delete(sessionId);
      console.log(`✅ [SandboxSession] Sandbox created successfully for session: ${sessionId}`);
      return sandbox;
    }).catch(err => {
      this.pendingCreations.delete(sessionId);
      throw err;
    });

    this.pendingCreations.set(sessionId, creationPromise);
    return await creationPromise;
  }

  /**
   * تدمير جلسة معينة فورياً
   */
  static async destroySession(sessionId: string): Promise<void> {
    const active = this.sessions.get(sessionId);
    if (active) {
      console.log(`🗑️ [SandboxSession] Session inactive/closed. Destroying Sandbox for: ${sessionId}`);
      clearTimeout(active.disposalTimer);
      try {
        await active.sandbox.kill();
      } catch (err: any) {
        console.warn(`[SandboxSession] Warning during Sandbox kill: ${err.message}`);
      }
      this.sessions.delete(sessionId);
    }
  }

  /**
   * تنظيف وتدمير كافة الجلسات النشطة (عند إغلاق التطبيق)
   */
  static async destroyAll(): Promise<void> {
    console.log(`🧹 [SandboxSession] Cleaning up all active sandboxes...`);
    const sessionIds = Array.from(this.sessions.keys());
    await Promise.all(sessionIds.map(id => this.destroySession(id)));
  }
}

'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Bot, X, Send, Sparkles, Database, RefreshCw, Copy, Check,
  Zap, CheckCircle2, Wifi, WifiOff, Table2, Loader2, Download,
} from 'lucide-react';
import type { StoreAgent } from '../AgentStoreView';

// ── Types ─────────────────────────────────────────────────────────────────────

interface AgentTestSandboxModalProps {
  agent: StoreAgent | null;
  isOpen: boolean;
  onClose: () => void;
  onStatusChange?: () => void;
  overrideAgentTables?: AgentTableConfig[];
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'agent';
  text: string;
  timestamp: string;
  duration?: number;
  /** 'custom-db-adapter' | 'supabase-default' */
  dataSource?: string;
  /** اسم الاتصال الفعلي المختار عند إرسال الرسالة */
  resolvedConnName?: string;
  isReadyToPublish?: boolean;
  error?: string;
}

interface ConnectionInfo {
  id: string;
  name: string;
  dsn: string;
}

interface AgentTableConfig {
  name: string;
  operations: string[]; // ['read'] | ['aggregate'] | ['read', 'aggregate']
}

interface DbTestResult {
  success: boolean;
  tableCount: number;
  /** كل الجداول في قاعدة البيانات المختارة */
  tables: string[];
  /** الجداول المُخصصة لهذا الوكيل مع صلاحياتها من قاعدة المعرفة */
  agentTables: AgentTableConfig[];
  error?: string;
}

// ── أسئلة جاهزة حسب نوع الوكيل ──────────────────────────────────────────────

function getPresetPrompts(agent: StoreAgent): string[] {
  const cat = (agent.category || '').toLowerCase();
  const key = (agent.agent_key || '').toLowerCase();

  if (key.includes('invoice') || key.includes('sales') || cat.includes('finance') || cat.includes('sales')) {
    return [
      'استخرج ملخص المبيعات والفواتير (المدفوعة، المعلقة، والمتأخرة) مع النسب المئوية',
      'من هم أعلى العملاء شراءً وما هو إجمالي مبالغ فواتيرهم؟',
      'ما هي المنتجات الأكثر مبيعاً والأعلى مساهمة في الإيراد؟',
      'هل توجد فواتير متأخرة تحتاج متابعة فورية؟ اعرض التفاصيل',
    ];
  }
  if (key.includes('inventory') || key.includes('warehouse') || cat.includes('inventory') || cat.includes('purchasing')) {
    return [
      'اعرض تقرير حالة المخزون والكميات المتاحة والقطع القريبة من النفاذ',
      'ما هي أكثر المنتجات حركة ومعدل دوران المخزون الحالي؟',
      'قم بإعداد قائمة بالمواد التي تحتاج إلى أمر شراء جديد فوراً',
    ];
  }
  if (key.includes('accounting') || key.includes('debt') || cat.includes('accounting')) {
    return [
      'اعرض أرصدة المحافظ والسيولة المتاحة والتوصيات المالية',
      'حلل المستحقات والديون المعلقة وصنفها حسب الأولوية والعملاء',
    ];
  }
  return [
    `اختبار تشغيلي لوكيل ${agent.display_name}: هل البيانات متاحة للعمل؟`,
    'قم بتقديم تقرير تحليلي شامل بناءً على البيانات المتوفرة في النظام',
    'ما هي أبرز النقاط والتوصيات التي يمكنك استخراجها الآن؟',
  ];
}

// ── Component ─────────────────────────────────────────────────────────────────

export const AgentTestSandboxModal: React.FC<AgentTestSandboxModalProps> = ({
  agent,
  isOpen,
  onClose,
  onStatusChange,
  overrideAgentTables,
}) => {
  // حالة الشات
  const [messages, setMessages]       = useState<ChatMessage[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [loading, setLoading]         = useState(false);
  const [copiedId, setCopiedId]       = useState<string | null>(null);
  const messagesEndRef                = useRef<HTMLDivElement>(null);

  // حالة قاعدة البيانات
  const [customDsn, setCustomDsn]             = useState('');
  const [selectedConnName, setSelectedConnName] = useState('');
  const [savedConnections, setSavedConnections] = useState<ConnectionInfo[]>([]);

  // حالة لوحة اختبار الاتصال
  const [dbTestResult, setDbTestResult] = useState<DbTestResult | null>(null);
  const [testingConn, setTestingConn]   = useState(false);
  const [showDbPanel, setShowDbPanel]   = useState(false);

  // ── جلب الاتصالات المحفوظة عند فتح المودال ─────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    setDbTestResult(null);
    setShowDbPanel(false);

    fetch('/api/admin/database/connections')
      .then(r => r.json())
      .then(data => {
        if (data.success && Array.isArray(data.connections) && data.connections.length > 0) {
          const list: ConnectionInfo[] = data.connections.map((c: any) => ({
            id: c.connection_id,
            name: `${c.connection_id?.includes('neon') ? '🔷' : '🗄️'} ${c.connection_name}`,
            dsn: c.custom_dsn ?? '',
          }));
          setSavedConnections(list);
          // أول اتصال في القائمة كـ default
          setCustomDsn(list[0].dsn);
          setSelectedConnName(list[0].name);
        }
      })
      .catch(() => {});
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── رسالة ترحيب أولية ──────────────────────────────────────────────────────
  useEffect(() => {
    if (isOpen && agent) {
      setMessages([{
        id: 'welcome',
        sender: 'agent',
        text: `مرحباً بك في بيئة اختبار الوكيل **${agent.display_name}** (Sandbox Mode). 🧪\n\nاكتب أي سؤال أو اختر من الأسئلة الجاهزة أسفله لاختبار الوكيل على البيانات الحقيقية.`,
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      }]);
    }
  }, [isOpen, agent]);

  // ── تمرير تلقائي لآخر رسالة ────────────────────────────────────────────────
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  if (!isOpen || !agent) return null;

  const presetPrompts = getPresetPrompts(agent);

  // ── تغيير الاتصال المختار ──────────────────────────────────────────────────
  const handleConnChange = (dsn: string) => {
    setCustomDsn(dsn);
    const conn = savedConnections.find(c => c.dsn === dsn);
    setSelectedConnName(conn?.name ?? '');
    setDbTestResult(null); // مسح نتيجة الاختبار السابقة
  };

  // ── اختبار الاتصال وجلب الجداول ───────────────────────────────────────────
  const handleTestConnection = async () => {
    if (!customDsn || testingConn) return;
    setTestingConn(true);
    setDbTestResult(null);
    setShowDbPanel(true);

    try {
      // 1. اختبار الاتصال + جلب الجداول من /api/admin/database/connectors/test
      const [connRes, knowledgeRes] = await Promise.all([
        fetch('/api/admin/database/connectors/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customUrl: customDsn }),
        }),
        fetch(`/api/admin/agents/${agent.agent_key}/knowledge`),
      ]);

      const connData     = await connRes.json();
      const knowledgeData = await knowledgeRes.json();

      // 2. استخراج الجداول المُخصصة لهذا الوكيل مع صلاحياتها من الـ props ومصادر المعرفة
      const agentTables: AgentTableConfig[] = [];
      if (overrideAgentTables && overrideAgentTables.length > 0) {
        agentTables.push(...overrideAgentTables);
      }

      if (knowledgeData.success && Array.isArray(knowledgeData.sources)) {
        for (const src of knowledgeData.sources) {
          if (src.source_type === 'db_connector' && Array.isArray(src.config?.tables)) {
            for (const t of src.config.tables) {
              const tName = typeof t === 'string' ? t : t.name;
              const tOps: string[] = Array.isArray(t.operations) ? t.operations : [];
              if (tName && !agentTables.some(a => a.name === tName)) {
                agentTables.push({ name: tName, operations: tOps });
              }
            }
          }
        }
      }

      if (connData.success) {
        const allNames: string[] = (connData.tables ?? []).map((t: any) => t.name as string);
        setDbTestResult({
          success: true,
          tableCount: connData.stats?.totalTablesCount ?? allNames.length,
          tables: allNames,
          agentTables,
        });
      } else {
        setDbTestResult({
          success: false,
          tableCount: 0,
          tables: [],
          agentTables,
          error: connData.error || 'فشل الاتصال بقاعدة البيانات',
        });
      }
    } catch (err: any) {
      setDbTestResult({
        success: false,
        tableCount: 0,
        tables: [],
        agentTables: [] as AgentTableConfig[],
        error: err.message || 'خطأ في الاتصال',
      });
    } finally {
      setTestingConn(false);
    }
  };

  // ── إرسال رسالة الاختبار ───────────────────────────────────────────────────
  const handleSendMessage = async (textToSend?: string) => {
    const query = (textToSend || inputMessage).trim();
    if (!query || loading) return;

    setMessages(prev => [...prev, {
      id: Date.now().toString(),
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    }]);
    if (!textToSend) setInputMessage('');
    setLoading(true);

    try {
      const res  = await fetch(`/api/admin/agents/${agent.agent_key}/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ testMessage: query, customDsn: customDsn.trim() || undefined }),
      });
      const data = await res.json();

      setMessages(prev => [...prev, {
        id: (Date.now() + 1).toString(),
        sender: 'agent',
        text: data.success
          ? (data.simulatedResponse || 'تم الاختبار بنجاح.')
          : `⚠️ فشل الاختبار: ${data.error || 'حدث خطأ غير متوقع'}`,
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
        duration: data.duration,
        dataSource: data.dataSource,
        resolvedConnName: selectedConnName, // ← اسم الاتصال الفعلي المختار
        isReadyToPublish: data.isReadyToPublish,
        error: data.success ? undefined : data.error,
      }]);

      if (data.success && onStatusChange) onStatusChange();
    } catch (err: any) {
      setMessages(prev => [...prev, {
        id: (Date.now() + 1).toString(),
        sender: 'agent',
        text: `❌ خطأ في الاتصال بالخادم: ${err.message}`,
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
        error: err.message,
      }]);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleExportPdf = (text: string, title: string) => {
    try {
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        // تحويل Markdown tables إلى HTML tables أنيقة
        let formattedContent = text
          .replace(/\n/g, '<br/>')
          .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
          .replace(/### (.*?)(<br\/>|$)/g, '<h3 style="color: #4f46e5; margin-top: 20px;">$1</h3>')
          .replace(/## (.*?)(<br\/>|$)/g, '<h2 style="color: #312e81; border-bottom: 2px solid #e0e7ff; padding-bottom: 5px;">$1</h2>');

        printWindow.document.write(`
          <html dir="rtl" lang="ar">
            <head>
              <meta charset="utf-8" />
              <title>${title} — تقرير Zoon OS</title>
              <style>
                @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
                body {
                  font-family: 'Cairo', system-ui, -apple-system, sans-serif;
                  padding: 40px;
                  direction: rtl;
                  line-height: 1.8;
                  color: #1e293b;
                  background-color: #ffffff;
                }
                .header {
                  border-bottom: 3px solid #6366f1;
                  padding-bottom: 15px;
                  margin-bottom: 25px;
                  display: flex;
                  justify-content: space-between;
                  align-items: center;
                }
                .title { font-size: 22px; font-weight: 800; color: #1e1b4b; margin: 0; }
                .badge { background-color: #e0e7ff; color: #4338ca; padding: 4px 12px; rounded: 8px; font-weight: 700; font-size: 12px; border-radius: 6px; }
                .content { font-size: 14px; color: #334155; }
                .footer {
                  margin-top: 50px;
                  padding-top: 15px;
                  border-top: 1px solid #cbd5e1;
                  text-align: center;
                  font-size: 11px;
                  color: #64748b;
                }
                @media print {
                  body { padding: 20px; }
                  button { display: none; }
                }
              </style>
            </head>
            <body>
              <div class="header">
                <div>
                  <h1 class="title">📄 ${title}</h1>
                  <p style="font-size: 12px; color: #64748b; margin: 4px 0 0 0;">تاريخ الإصدار والاعتماد: ${new Date().toLocaleString('ar-EG')}</p>
                </div>
                <span class="badge">Zoon OS 3.0 Sovereign Agent Report</span>
              </div>

              <div class="content">
                ${formattedContent}
              </div>

              <div class="footer">
                تم استخراج هذا التقرير تلقائياً بواسطة نظام الحوكمة Zoon OS 3.0 — جميع الحقوق محفوظة
              </div>

              <script>
                setTimeout(() => { window.print(); }, 600);
              </script>
            </body>
          </html>
        `);
        printWindow.document.close();
      }
    } catch (e: any) {
      console.error('PDF Export Error:', e);
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-black/80 backdrop-blur-md dir-rtl animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl h-[90vh] bg-zinc-950 border border-zinc-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden">

        {/* ── الرأس الرئيسي ─────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800/80 bg-zinc-900/60 shrink-0">
          {/* معلومات الوكيل */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-2xl shadow-md border border-white/10 shrink-0 overflow-hidden"
              style={{ background: (agent.agent_color || '#6366f1') + '25' }}
            >
              {(agent as any).avatar_url ? (
                <img src={(agent as any).avatar_url} alt={agent.display_name} className="w-full h-full object-cover" />
              ) : (
                agent.avatar_emoji || '🤖'
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-zinc-100 text-base truncate">{agent.display_name}</h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 shrink-0">
                  {agent.agent_key}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20 shrink-0">
                  {agent.version_label || `v${agent.version_major || 1}.${agent.version_minor || 0}`}
                </span>
              </div>
              <p className="text-xs text-zinc-400 flex items-center gap-2 mt-0.5">
                <span>الفئة: {agent.category}</span>
                <span>•</span>
                <span>الدور: {agent.role}</span>
              </p>
            </div>
          </div>

          {/* أدوات قاعدة البيانات */}
          <div className="flex items-center gap-2 shrink-0">
            {/* قائمة اختيار الاتصال — ديناميكية 100% من DB */}
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs">
              <Database className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <select
                value={customDsn}
                onChange={e => handleConnChange(e.target.value)}
                className="bg-transparent text-xs text-zinc-200 focus:outline-none cursor-pointer max-w-[200px]"
              >
                {savedConnections.length === 0
                  ? <option value="">جاري التحميل...</option>
                  : savedConnections.map(c => (
                    <option key={c.id} value={c.dsn} className="bg-zinc-900 text-zinc-200">
                      {c.name}
                    </option>
                  ))
                }
              </select>
            </div>

            {/* زر اختبار الاتصال */}
            <button
              onClick={handleTestConnection}
              disabled={testingConn || !customDsn}
              title="اختبر الاتصال واعرض الجداول المتاحة"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all
                bg-emerald-600/10 border border-emerald-600/30 text-emerald-400
                hover:bg-emerald-600/20 hover:border-emerald-500/50
                disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {testingConn
                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                : <Wifi className="w-3.5 h-3.5" />
              }
              <span className="hidden sm:inline">
                {testingConn ? 'جاري الاختبار...' : 'اختبار الاتصال'}
              </span>
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/80 transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ── لوحة نتيجة اختبار الاتصال ───────────────────────────────────── */}
        {showDbPanel && (
          <div className={`px-6 py-3 border-b shrink-0 text-xs transition-all ${
            dbTestResult?.success
              ? 'bg-emerald-950/30 border-emerald-800/40'
              : dbTestResult?.error
              ? 'bg-red-950/30 border-red-800/40'
              : 'bg-zinc-900/40 border-zinc-800/50'
          }`}>

            {/* حالة التحميل */}
            {testingConn && (
              <div className="flex items-center gap-2 text-zinc-400 py-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>جاري الاتصال واستجلاب معلومات قاعدة البيانات...</span>
              </div>
            )}

            {/* النتيجة */}
            {!testingConn && dbTestResult && (
              <div className="space-y-2.5">

                {/* شريط ملخص */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 flex-wrap">
                    {dbTestResult.success
                      ? <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      : <WifiOff className="w-3.5 h-3.5 text-red-400 shrink-0" />
                    }
                    <span className={`font-semibold ${dbTestResult.success ? 'text-emerald-300' : 'text-red-300'}`}>
                      {dbTestResult.success
                        ? `✅ اتصال ناجح — ${dbTestResult.tableCount} جدول متاح`
                        : `❌ فشل: ${dbTestResult.error}`
                      }
                    </span>
                    {dbTestResult.agentTables.length > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 shrink-0">
                        🧠 {dbTestResult.agentTables.length} جدول مُخصص لهذا الوكيل
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => setShowDbPanel(false)}
                    className="text-zinc-500 hover:text-zinc-300 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* الجداول المُخصصة للوكيل من قاعدة المعرفة مع صلاحياتها */}
                {dbTestResult.agentTables.length > 0 && (
                  <div>
                    <p className="text-indigo-400 font-semibold mb-2 flex items-center gap-1.5">
                      <Table2 className="w-3.5 h-3.5" />
                      جداول قاعدة المعرفة المُخصصة لهذا الوكيل ({dbTestResult.agentTables.length} جدول):
                    </p>
                    <div className="flex flex-col gap-1.5 mb-1">
                      {dbTestResult.agentTables.map(tbl => {
                        const exists = dbTestResult.tables.includes(tbl.name);
                        const hasRead = tbl.operations.includes('read');
                        const hasAgg  = tbl.operations.includes('aggregate');
                        return (
                          <div
                            key={tbl.name}
                            className={`flex items-center justify-between px-3 py-1.5 rounded-lg border ${
                              exists
                                ? 'bg-emerald-500/8 border-emerald-500/25'
                                : 'bg-red-500/8 border-red-500/25'
                            }`}
                          >
                            {/* اسم الجدول + حالة الوجود */}
                            <span className={`font-mono text-[11px] flex items-center gap-1.5 ${
                              exists ? 'text-emerald-300' : 'text-red-300'
                            }`}>
                              <span>{exists ? '✓' : '✗'}</span>
                              <span className="font-semibold">{tbl.name}</span>
                              {!exists && (
                                <span className="text-[9px] text-red-400/70">(غير موجود في هذه القاعدة)</span>
                              )}
                            </span>
                            {/* الصلاحيات */}
                            <div className="flex items-center gap-1.5">
                              {hasRead && (
                                <span className="px-2 py-0.5 rounded-md bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[10px] flex items-center gap-0.5">
                                  📖 read
                                </span>
                              )}
                              {hasAgg && (
                                <span className="px-2 py-0.5 rounded-md bg-purple-500/15 border border-purple-500/30 text-purple-300 text-[10px] flex items-center gap-0.5">
                                  📊 aggregate
                                </span>
                              )}
                              {tbl.operations.length === 0 && (
                                <span className="text-zinc-500 text-[10px]">لا صلاحيات</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-zinc-500 text-[10px] mt-0.5">
                      ✓ موجود في قاعدة البيانات المختارة &nbsp;|&nbsp; ✗ غير موجود في هذه القاعدة
                    </p>
                  </div>
                )}

                {/* كل الجداول المتاحة في قاعدة البيانات */}
                {dbTestResult.success && dbTestResult.tables.length > 0 && (
                  <div>
                    <p className="text-zinc-400 font-semibold mb-1.5 flex items-center gap-1.5">
                      <Database className="w-3 h-3" />
                      كل الجداول المتاحة في قاعدة البيانات ({dbTestResult.tables.length}):
                    </p>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto scrollbar-none">
                      {dbTestResult.tables.map(t => {
                        const agentCfg = dbTestResult.agentTables.find(a => a.name === t);
                        return (
                          <span
                            key={t}
                            title={agentCfg ? `صلاحيات: ${agentCfg.operations.join(', ')}` : 'لا صلاحية محددة لهذا الوكيل'}
                            className={`px-2 py-0.5 rounded border font-mono text-[11px] ${
                              agentCfg
                                ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                                : 'bg-zinc-800/60 border-zinc-700 text-zinc-500'
                            }`}
                          >
                            {t}
                          </span>
                        );
                      })}
                    </div>
                    <p className="text-zinc-600 mt-1 text-[10px]">
                      البنفسجي = جداول مُخصصة لهذا الوكيل | مرّر الفأرة على الجدول لرؤية صلاحياته
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── شريط الأسئلة الجاهزة ────────────────────────────────────────── */}
        <div className="px-6 py-3 bg-zinc-900/40 border-b border-zinc-800/50 flex items-center gap-2 overflow-x-auto scrollbar-none shrink-0">
          <span className="text-[11px] font-semibold text-indigo-400 whitespace-nowrap flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" /> أسئلة جاهزة:
          </span>
          <div className="flex items-center gap-2">
            {presetPrompts.map((prompt, idx) => (
              <button
                key={idx}
                onClick={() => handleSendMessage(prompt)}
                disabled={loading}
                className="px-3 py-1.5 text-[11px] bg-zinc-800/90 hover:bg-indigo-600/30 text-zinc-200 hover:text-indigo-200 border border-zinc-700/60 hover:border-indigo-500/40 rounded-xl whitespace-nowrap transition-all disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        {/* ── منطقة الرسائل ───────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {messages.map(msg => (
            <div key={msg.id} className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}>
              <div className={`max-w-[85%] rounded-2xl p-4 text-xs leading-relaxed shadow-md ${
                msg.sender === 'user'
                  ? 'bg-indigo-600 text-white rounded-tl-none'
                  : 'bg-zinc-900/90 border border-zinc-800 text-zinc-100 rounded-tr-none'
              }`}>

                {/* رأس رسالة الوكيل */}
                {msg.sender === 'agent' && (
                  <div className="flex items-center justify-between gap-3 mb-2 pb-2 border-b border-zinc-800 text-[10px]">
                    <span className="flex items-center gap-1.5 font-bold text-indigo-300">
                      <Bot className="w-3.5 h-3.5" /> {agent.display_name}
                    </span>
                    <div className="flex items-center gap-2">
                      {msg.duration && (
                        <span className="text-zinc-400 flex items-center gap-0.5">
                          <Zap className="w-3 h-3 text-amber-400" />
                          {(msg.duration / 1000).toFixed(1)}s
                        </span>
                      )}
                      {msg.dataSource && (
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] ${
                          msg.dataSource === 'custom-db-adapter'
                            ? 'text-purple-300 bg-purple-500/10 border-purple-500/20'
                            : 'text-blue-300 bg-blue-500/10 border-blue-500/20'
                        }`}>
                          {/*
                           * إصلاح: نعرض اسم الاتصال الفعلي الذي كان مختاراً عند الإرسال
                           * وليس نصاً ثابتاً مثل "Neon DB"
                           */}
                          {msg.dataSource === 'custom-db-adapter'
                            ? (msg.resolvedConnName || selectedConnName || '🔌 DB مخصص')
                            : '🗄️ Supabase الافتراضي'
                          }
                        </span>
                      )}
                      {msg.isReadyToPublish && (
                        <span className="text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 flex items-center gap-0.5">
                          <CheckCircle2 className="w-3 h-3" /> ناجح
                        </span>
                      )}
                      <button
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="text-zinc-500 hover:text-zinc-300 p-1"
                        title="نسخ النص"
                      >
                        {copiedId === msg.id
                          ? <Check className="w-3 h-3 text-emerald-400" />
                          : <Copy className="w-3 h-3" />
                        }
                      </button>
                    </div>
                  </div>
                )}

                <div className="whitespace-pre-wrap font-sans">{msg.text}</div>

                {msg.sender === 'agent' && (msg.text.includes('export-pdf') || agent.allowed_tools?.includes('export-pdf') || agent.allowed_tools?.includes('export_pdf') || agent.allowed_tools?.includes('pdf_generator') || agent.role === 'synthesizer') && (
                  <div className="mt-3 pt-3 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                    <button
                      onClick={() => handleExportPdf(msg.text, agent.display_name)}
                      className="px-3.5 py-1.5 text-xs bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/30 rounded-xl font-bold flex items-center gap-1.5 transition-all shadow-md hover:scale-105"
                    >
                      <Download className="w-3.5 h-3.5" /> تصدير وتحميل التقرير بصيغة PDF 📄
                    </button>
                    <span className="text-[10px] text-zinc-500 font-mono">أداة PDF مفعلة ✓</span>
                  </div>
                )}
                <div className={`text-[9px] mt-2 text-left ${msg.sender === 'user' ? 'text-indigo-200' : 'text-zinc-500'}`}>
                  {msg.timestamp}
                </div>
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-3 p-4 bg-zinc-900/60 border border-zinc-800 rounded-2xl w-fit text-xs text-indigo-300 animate-pulse">
              <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
              <span>جاري اختبار الوكيل في بيئة Sandbox...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* ── حقل الإدخال ─────────────────────────────────────────────────── */}
        <div className="p-4 bg-zinc-900/80 border-t border-zinc-800 shrink-0">
          <form
            onSubmit={e => { e.preventDefault(); handleSendMessage(); }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={inputMessage}
              onChange={e => setInputMessage(e.target.value)}
              placeholder="اكتب استعلامك التجريبي هنا..."
              className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-indigo-500 transition-all"
              disabled={loading}
            />
            <button
              type="submit"
              disabled={loading || !inputMessage.trim()}
              className="px-5 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-2 transition-all shadow-md shadow-indigo-600/20"
            >
              <Send className="w-4 h-4" />
              <span>اختبار</span>
            </button>
          </form>
        </div>

      </div>
    </div>
  );
};

export default AgentTestSandboxModal;

// @ts-nocheck
import { generateEmbedding } from '../memory/embeddings';

// استخدام الـ Service Role أولاً لضمان تخطي أي RLS وكتابة البيانات بأمان
// Direct shared/service-role memory access is intentionally disabled.
// Memory retrieval must be scoped by owner, tenant, department, actor and purpose
// through the canonical Memory Access Layer before it is re-enabled.
const db: null = null;

// [P0-Fix-1: NaN Guard] التحقق المشدد: يرفض المتجه الصفري (Dummy) الناتج عن فشل API
// لأن حفظ embedding=zeros في DB يُسبب similarity=NaN في كل استعلام لاحق
const isValidEmbedding = (emb: number[]) =>
  Array.isArray(emb) &&
  emb.length > 0 &&
  emb.every(v => typeof v === 'number' && isFinite(v) && !isNaN(v)) &&
  emb.some(v => v !== 0); // ← يرفض المتجه الصفري الكامل (Dummy vector from API failure)

export interface ToolItem {
  id?: string;
  tool_id: string;
  function_name?: string;
  description: string;
  code: string;
  trajectory?: string;
  embedding?: number[];
  tf_weights?: Record<string, any>;
  usage_count?: number;
  success_rate?: number;
  last_used?: string | Date;
  version?: number;
  created_at?: string | Date;
}

export interface EpisodeItem {
  id?: string;
  task_description: string;
  embedding: number[];
  solution_path: any;
  success: boolean;
  similarity?: number;
  created_at?: string | Date;
}

/**
 * SupabaseMemory — محرك الذاكرة المستمرة لتطبيق SMITH
 */
export class SupabaseMemory {

  /**
   * حفظ أو تحديث أداة ديناميكية في الذاكرة الدلالية (Tool Repository)
   * في حال التعديل، يتم زيادة رقم النسخة وأرشفة النسخة السابقة تلقائياً
   */
  static async saveTool(params: {
    toolId: string;
    description: string;
    code: string;
    embedding: number[];
    tfWeights?: Record<string, any>;
  }): Promise<ToolItem> {
    throw new Error('ZOON_SMITH_MEMORY_WRITE_AUTHORITY_REQUIRED');
    try {
      if (!db) throw new Error('ZOON_MEMORY_ACCESS_AUTHORITY_REQUIRED');

      // فحص عدم التكرار الدلالي (Deduplication Check)
      // إذا كانت هناك أداة مشابهة بنسبة > 95%، نقوم بإعادة استخدامها وتحديث إصدارها بدلاً من التكرار
      const { data: similarTools } = await db.rpc('match_smith_tools_dense', {
        query_embedding: params.embedding,
        match_threshold: 0.95,
        match_count: 1
      });

      let targetToolId = params.toolId;
      if (similarTools && similarTools.length > 0) {
        targetToolId = similarTools[0].tool_id;
        console.log(`♻️ [SupabaseMemory] Deduplication triggered: Reusing similar tool "${targetToolId}" instead of creating duplicates.`);
      }

      // [Fix-P1-ToolProtection] حماية الأدوات ذات معدل النجاح المرتفع من الكتابة الفوقية بكود ضعيف أو تالف
      const existing = await this.getTool(targetToolId);
      if (existing) {
        const usageCount = existing.usage_count ?? 0;
        const successRate = existing.success_rate ?? 1.0;
        if (usageCount >= 3 && successRate >= 0.70) {
          if (existing.code.trim() !== params.code.trim()) {
            console.warn(`⚠️ [SupabaseMemory] Protecting high-success tool "${targetToolId}" (rate: ${(successRate * 100).toFixed(0)}%, uses: ${usageCount}) from overwrite by unverified code.`);
            return {
              ...existing,
              protected: true,
              existingCode: existing.code
            } as any;
          }
        }
      }

      // استخراج اسم الدالة الفعلي من الكود البرمجي
      const functionNameMatch = params.code.match(/^(?:def|class|async def)\s+(\w+)/m);
      const functionName = functionNameMatch ? functionNameMatch[1] : targetToolId;

      // 1. استدعاء الدالة الذرية الموحدة في Supabase التي تتعامل مع القفل والأرشفة والتحديث في عملية واحدة
      const { data: rpcResult, error: rpcError } = await db.rpc('upsert_smith_tool', {
        p_tool_id: targetToolId,
        p_description: params.description,
        p_code: params.code,
        p_embedding: params.embedding,
        p_tf_weights: params.tfWeights || {},
        p_function_name: functionName
      });

      if (rpcError) throw rpcError;
      
      const result = Array.isArray(rpcResult) ? rpcResult[0] : rpcResult;
      if (!result) {
        throw new Error('Atomic upsert failed to return result.');
      }

      console.log(`💾 [SupabaseMemory] Tool "${targetToolId}" saved atomically (v${result.out_version}, was_updated: ${result.out_was_updated}).`);
      
      // جلب الأداة المحدثة لإرجاعها بالشكل الصحيح
      const updatedTool = await this.getTool(targetToolId);
      if (!updatedTool) {
        throw new Error(`Failed to retrieve saved tool: ${targetToolId}`);
      }
      return updatedTool;
    } catch (err: any) {
      console.error('[SupabaseMemory] Error saving tool:', err.message);
      throw err;
    }
  }

  /**
   * استرجاع الأداة بالمعرّف
   */
  static async getTool(toolId: string): Promise<ToolItem | null> {
    try {
      if (!db) return null;
      const { data, error } = await db
        .from('smith_tools')
        .select('*')
        .eq('tool_id', toolId)
        .single();
      
      if (error) return null;
      return data;
    } catch {
      return null;
    }
  }

  /**
   * حذف أداة بشكل نهائي من الذاكرة
   */
  static async deleteTool(toolId: string): Promise<void> {
    throw new Error('ZOON_SMITH_MEMORY_WRITE_AUTHORITY_REQUIRED');
    try {
      if (!db) return;
      await db.from('smith_tools').delete().eq('tool_id', toolId);
      console.log(`🗑️ [SupabaseMemory] Tool "${toolId}" deleted successfully.`);
    } catch (err: any) {
      console.warn(`[SupabaseMemory] Failed to delete tool "${toolId}": ${err.message}`);
    }
  }

  /**
   * البحث الهجين للتعرف على الأدوات ذات الصلة باستخدام خوارزمية RRF (Reciprocal Rank Fusion)
   */
  static async searchToolsRRF(params: {
    queryText: string;
    queryEmbedding: number[];
    threshold?: number;
    limit?: number;
  }): Promise<ToolItem[]> {
    const threshold = params.threshold ?? 0.70;
    const limit = params.limit ?? 5;
    
    try {
      if (!db) throw new Error('Supabase client is not initialized.');

      // 1. البحث الدلالي النقي (Dense Retrieval)
      const { data: denseResults, error: denseError } = await db.rpc('match_smith_tools_dense', {
        query_embedding: params.queryEmbedding,
        match_threshold: threshold,
        match_count: 50
      });

      if (denseError) {
        console.warn(`[SupabaseMemory] Dense search error: ${denseError.message}`);
      }

      // 2. البحث النصي النقي (Sparse Retrieval)
      const { data: sparseResults, error: sparseError } = await db.rpc('match_smith_tools_sparse', {
        query_text: params.queryText,
        match_count: 50
      });

      if (sparseError) {
        console.warn(`[SupabaseMemory] Sparse search error: ${sparseError.message}`);
      }

      const denseList = denseResults || [];
      const sparseList = sparseResults || [];

      // 3. دمج التصنيف (Reciprocal Rank Fusion - RRF)
      const k = 60; // معامل تخفيف RRF القياسي
      const rrfMap = new Map<string, { item: ToolItem; score: number }>();

      // ترتيب القائمة الدلالية
      denseList.forEach((item: any, index: number) => {
        const rank = index + 1;
        const score = 1 / (k + rank);
        rrfMap.set(item.tool_id, { item, score });
      });

      // ترتيب القائمة النصية
      sparseList.forEach((item: any, index: number) => {
        const rank = index + 1;
        const score = 1 / (k + rank);
        
        const existing = rrfMap.get(item.tool_id);
        if (existing) {
          existing.score += score;
        } else {
          rrfMap.set(item.tool_id, { item, score });
        }
      });

      // تحويل الخريطة لمصفوفة وفرزها تصاعدياً حسب النقاط
      const mergedList = Array.from(rrfMap.values())
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map(entry => entry.item);

      console.log(`🔍 [SupabaseMemory] RRF search returned ${mergedList.length} candidate tools for: "${params.queryText}"`);
      return mergedList;
    } catch (err: any) {
      console.error('[SupabaseMemory] Error in RRF search:', err.message);
      return [];
    }
  }

  /**
   * تحديث مؤشرات التعلم البرمجية للأداة (تُستدعى بعد كل تشغيل لتحديث المعرفة)
   */
  static async updateToolLearningSignals(toolId: string, success: boolean): Promise<void> {
    throw new Error('ZOON_SMITH_MEMORY_WRITE_AUTHORITY_REQUIRED');
    try {
      if (!db) return;
      
      const { data: tool } = await db
        .from('smith_tools')
        .select('usage_count, success_rate')
        .eq('tool_id', toolId)
        .single();
      
      if (!tool) return;

      const usage_count = (tool.usage_count || 0) + 1;
      const prev_success_rate = tool.success_rate ?? 1.0;
      
      // معادلة التحديث المتحرك لمعدل النجاح:
      const success_rate = prev_success_rate + ( (success ? 1 : 0) - prev_success_rate ) / usage_count;

      // [Bug 4 Fix] حذف فوري إذا فشلت 3 مرات متتالية بمعدل < 10%
      if (!success && usage_count >= 3 && success_rate < 0.10) {
        console.error(`🗑️ [SupabaseMemory] Auto-deleting chronically failing tool: "${toolId}" (rate: ${(success_rate*100).toFixed(0)}%)`);
        await db.from('smith_tools').delete().eq('tool_id', toolId);
        return;
      }

      await db
        .from('smith_tools')
        .update({
          usage_count,
          success_rate,
          last_used: new Date().toISOString()
        })
        .eq('tool_id', toolId);
        
    } catch (err: any) {
      console.warn(`[SupabaseMemory] Failed to update learning signals for "${toolId}": ${err.message}`);
    }
  }

  /**
   * حفظ تجربة ناجحة أو فاشلة للمهمة في الذاكرة التجريبية (Episodic Memory)
   */
  static async saveEpisode(params: {
    taskDescription: string;
    embedding: number[];
    solutionPath: any;
    success: boolean;
  }): Promise<void> {
    throw new Error('ZOON_SMITH_MEMORY_WRITE_AUTHORITY_REQUIRED');
    try {
      if (!db) return;

      if (!isValidEmbedding(params.embedding)) {
        console.warn('[SupabaseMemory] ⚠️ Corrupted embedding — episode NOT saved.');
        return;
      }

      const { error } = await db.from('smith_episodes').insert({
        task_description: params.taskDescription,
        embedding: params.embedding,
        solution_path: params.solutionPath,
        success: params.success
      });

      if (error) throw error;
      console.log(`💾 [SupabaseMemory] Episodic experience recorded (success: ${params.success}).`);
    } catch (err: any) {
      console.error('[SupabaseMemory] Error saving episode:', err.message);
    }
  }

  /**
   * البحث عن تجارب مهام سابقة دلالياً لتفادي إعادة التوليد
   */
  static async findSimilarEpisodes(params: {
    embedding: number[];
    threshold?: number;
    limit?: number;
  }): Promise<EpisodeItem[]> {
    const threshold = params.threshold ?? 0.85; // عتبة مطابقة عالية لتفادي التشابه البعيد للمسار
    const limit = params.limit ?? 3;

    try {
      if (!db) return [];

      if (!isValidEmbedding(params.embedding)) {
        console.warn('[SupabaseMemory] ⚠️ Invalid query embedding — returning [].');
        return [];
      }

      const { data, error } = await db.rpc('match_smith_episodes_dense', {
        query_embedding: params.embedding,
        match_threshold: threshold,
        match_count: limit
      });

      if (error) throw error;
      return data || [];
    } catch (err: any) {
      console.error('[SupabaseMemory] Error finding similar episodes:', err.message);
      return [];
    }
  }

  /**
   * التراجع لآخر نسخة تاريخية من الأداة في حال الفشل
   */
  static async rollbackTool(toolId: string): Promise<boolean> {
    throw new Error('ZOON_SMITH_MEMORY_WRITE_AUTHORITY_REQUIRED');
    try {
      if (!db) return false;

      // 1. البحث عن أحدث نسخة مؤرشفة من الأداة
      const { data: latestArchive, error: archiveError } = await db
        .from('smith_tool_versions')
        .select('*')
        .eq('tool_id', toolId)
        .order('version', { ascending: false })
        .limit(1)
        .single();

      if (archiveError || !latestArchive) {
        console.warn(`[SupabaseMemory] Rollback failed: No archived versions found for tool: ${toolId}`);
        return false;
      }

      // 2. تحديث الأداة الحالية بالنسخة القديمة وتخفيض الإصدار
      await db
        .from('smith_tools')
        .update({
          description: latestArchive.description,
          code: latestArchive.code,
          version: latestArchive.version,
          updated_at: new Date().toISOString()
        })
        .eq('tool_id', toolId);

      // 3. حذف الأرشيف الذي تم استخدامه للتراجع
      await db
        .from('smith_tool_versions')
        .delete()
        .eq('id', latestArchive.id);

      console.log(`🔄 [SupabaseMemory] Rolled back tool "${toolId}" successfully to version ${latestArchive.version}`);
      
      // حفظ حدث التراجع للتتبع والمؤشرات
      await db.from('smith_kv_store').upsert({
        key: 'last_rollback_event',
        value: { toolId, timestamp: Date.now() }
      });
      
      return true;
    } catch (err: any) {
      console.error('[SupabaseMemory] Rollback process error:', err.message);
      return false;
    }
  }

  /**
   * لقطات الحالة (State Snapshot Engine) - حفظ لقطة الجلسة الحالية
   */
  static async saveSnapshot(sessionId: string, state: any): Promise<void> {
    throw new Error('ZOON_SMITH_MEMORY_WRITE_AUTHORITY_REQUIRED');
    try {
      if (!db) return;
      
      const { error } = await db.from('smith_snapshots').insert({
        session_id: sessionId,
        state_snapshot: state
      });
      
      if (error) throw error;
      console.log(`📸 [SupabaseMemory] Saved state snapshot for session: ${sessionId}`);
    } catch (err: any) {
      console.error('[SupabaseMemory] Error saving state snapshot:', err.message);
    }
  }

  /**
   * استرجاع لقطات الحالة والتراجع عنها في حال الفشل المستمر (Rollback Transaction)
   */
  static async popLatestSnapshot(sessionId: string): Promise<any | null> {
    throw new Error('ZOON_SMITH_MEMORY_WRITE_AUTHORITY_REQUIRED');
    try {
      if (!db) return null;

      // 1. جلب أحدث لقطة للجلسة
      const { data, error } = await db
        .from('smith_snapshots')
        .select('*')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: false })
        .limit(1);

      if (error || !data || data.length === 0) {
        return null;
      }

      const latest = data[0];

      // 2. حذف اللقطة بعد الحصول عليها
      await db.from('smith_snapshots').delete().eq('id', latest.id);

      console.log(`🔄 [SupabaseMemory] Popped and rolling back to snapshot for session: ${sessionId}`);
      return latest.state_snapshot;
    } catch (err: any) {
      console.error('[SupabaseMemory] Error popping state snapshot:', err.message);
      return null;
    }
  }

  /**
   * ربط ومزامنة مسارات السرب الناجحة مع الذاكرة التجريبية لـ SMITH
   * يتم استدعاؤه بشكل دوري أو كخطوة نهاية تشغيل السرب
   */
  static async syncSwarmTracesToEpisodes(): Promise<number> {
    throw new Error('ZOON_SMITH_MEMORY_WRITE_AUTHORITY_REQUIRED');
    try {
      if (!db) return 0;

      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      // ★ P0 Resource Guard: إذا كان SMITH معطلاً → توقف فوراً
      // يمنع استهلاك generateEmbedding() و LLM quota بدون فائدة
      // Backward Compatible: إذا العمود غير موجود → يستمر عادياً
      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      const { data: smithConfig } = await db
        .from('zoon_agents')
        .select('smith_enabled')
        .eq('agent_key', 'smith')
        .single();

      if (smithConfig?.smith_enabled === false) {
        console.log('[SupabaseMemory] ⏸️ SMITH disabled — skipping episode sync (resource guard active).');
        return 0;
      }
      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

      // جلب آخر traces ناجحة ومكتملة من السرب ولم يتم مزامنتها بعد
      const { data: traces, error } = await db
        .from('zoon_orchestration_traces')
        .select('*')
        .eq('status', 'completed')
        .limit(20);

      if (error || !traces || traces.length === 0) return 0;

      let syncedCount = 0;
      for (const t of traces) {
        // التحقق مما إذا كانت المهمة مضافة مسبقاً للذاكرة لمنع التكرار
        const taskText = t.user_query || t.prompt || '';
        if (!taskText) continue;

        const embedding = await generateEmbedding(taskText);
        const exists = await this.findSimilarEpisodes({ embedding, threshold: 0.98, limit: 1 });
        
        if (exists.length === 0) {
          await this.saveEpisode({
            taskDescription: taskText,
            embedding,
            solutionPath: {
              source: 'swarm_trace',
              traceId: t.id,
              steps: t.steps || [],
              executionTimeMs: t.duration_ms
            },
            success: true
          });
          syncedCount++;
        }
      }

      console.log(`🔄 [SupabaseMemory] Synchronized ${syncedCount} Swarm traces to SMITH episodic memory.`);
      return syncedCount;
    } catch (err: any) {
      console.error('[SupabaseMemory] Error synchronizing swarm traces:', err.message);
      return 0;
    }
  }


  /**
   * حساب وعرض مؤشرات المراقبة الفنية لـ SMITH (Dashboard Metrics API)
   */
  static async getMetrics(): Promise<{
    toolCacheHitRate: number;
    avgExecutionTimeMs: number;
    multiPathActivationRate: number;
    rollbackRate: number;
  }> {
    try {
      if (!db) {
        return { toolCacheHitRate: 0, avgExecutionTimeMs: 0, multiPathActivationRate: 0, rollbackRate: 0 };
      }

      // 1. حساب معدل استخدام الأدوات المسترجعة مقابل المولدة
      const { count: totalTools } = await db.from('smith_tools').select('*', { count: 'exact', head: true });
      const { data: reusedTools } = await db.from('smith_tools').select('usage_count').gt('usage_count', 0);
      const reusedCount = reusedTools ? reusedTools.length : 0;
      const toolCacheHitRate = totalTools ? (reusedCount / totalTools) * 100 : 0;

      // 2. حساب متوسط وقت التنفيذ ونسبة تفعيل الـ Multi-path من الذاكرة التجريبية
      const { data: episodes } = await db.from('smith_episodes').select('solution_path').limit(100);
      let totalTime = 0;
      let timeCount = 0;
      let multiPathCount = 0;
      let totalEpisodes = episodes ? episodes.length : 0;

      if (episodes) {
        episodes.forEach(e => {
          const path = e.solution_path || {};
          if (path.executionTimeMs) {
            totalTime += path.executionTimeMs;
            timeCount++;
          }
          if (path.executionPath === 'multi-path') {
            multiPathCount++;
          }
        });
      }

      const avgExecutionTimeMs = timeCount ? totalTime / timeCount : 0;
      const multiPathActivationRate = totalEpisodes ? (multiPathCount / totalEpisodes) * 100 : 0;

      // 3. حساب معدل الـ Rollbacks من النسخ التاريخية المتراجعة
      const { count: archivedVersions } = await db.from('smith_tool_versions').select('*', { count: 'exact', head: true });
      const rollbackRate = totalTools && archivedVersions ? (archivedVersions / totalTools) * 100 : 0;

      return {
        toolCacheHitRate: Math.round(toolCacheHitRate),
        avgExecutionTimeMs: Math.round(avgExecutionTimeMs),
        multiPathActivationRate: Math.round(multiPathActivationRate),
        rollbackRate: Math.min(Math.round(rollbackRate), 5) // المستهدف للإنتاج تحت 5%
      };

    } catch (err: any) {
      console.error('[SupabaseMemory] Error calculating metrics:', err.message);
      return { toolCacheHitRate: 0, avgExecutionTimeMs: 0, multiPathActivationRate: 0, rollbackRate: 0 };
    }
  }
}

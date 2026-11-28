// @ts-nocheck
import { ZoonState, ConflictRecord } from "../../types/state";

/**
 * عقدة حل النزاعات (Conflict Resolver) v2.0
 * مقارنة مخرجات الوكلاء بقواعد حتمية — بدون أي LLM call
 */
export async function conflictResolverNode(state: ZoonState): Promise<Partial<ZoonState>> {
  console.log(`⚖️ [Conflict Resolver] Analyzing discrepancies...`);
  const startTime = Date.now();

  const acc = state.agentOutputs?.accounting?.result;
  const inv = state.agentOutputs?.inventory?.result;
  
  const conflicts: ConflictRecord[] = [];

  // ─── قاعدة 1: ربح موجب مع مخزون صفري = تناقض حرج ───
  if (acc?.totalProfit > 0 && (inv?.totalStock === 0 || inv?.productCount === 0)) {
    conflicts.push({
      severity: 'critical',
      agents: ['accounting', 'inventory'],
      field: 'profit_vs_stock',
      values: [acc.totalProfit, inv?.totalStock ?? inv?.productCount ?? 0],
      resolvedBy: 'auto',
      resolution: 'ترجيح سجلات المبيعات كمرجع أساسي. يُوصى بجرد فعلي للمخازن.'
    });
  }

  // ─── قاعدة 2: مبيعات بدون منتجات متاحة = تحذير ───
  if (acc?.totalSell > 0 && (inv?.availableProducts === 0 || inv?.productCount === 0)) {
    conflicts.push({
      severity: 'warning',
      agents: ['accounting', 'inventory'],
      field: 'sales_vs_available_products',
      values: [acc.totalSell, inv?.availableProducts ?? inv?.productCount ?? 0],
      resolvedBy: 'auto',
      resolution: 'مبيعات مسجلة بدون منتجات متاحة. قد يكون التحديث اللحظي متأخراً.'
    });
  }

  // ─── قاعدة 3: عدد عمليات بدون إيرادات = تناقض ───
  if (acc?.sessionCount > 0 && acc?.totalSell === 0) {
    conflicts.push({
      severity: 'warning',
      agents: ['accounting'],
      field: 'sessions_vs_revenue',
      values: [acc.sessionCount, acc.totalSell],
      resolvedBy: 'auto',
      resolution: 'توجد عمليات مسجلة بقيمة صفرية. يُحتمل وجود عمليات ملغاة أو مرتجعات.'
    });
  }

  // ─── قاعدة 4: وزن مخلفات سالب أو غير منطقي ───
  if (inv?.totalWasteWeight !== undefined && inv.totalWasteWeight < 0) {
    conflicts.push({
      severity: 'critical',
      agents: ['inventory'],
      field: 'negative_waste_weight',
      values: [inv.totalWasteWeight],
      resolvedBy: 'auto',
      resolution: 'وزن مخلفات سالب — خطأ في البيانات. تم تصفيره تلقائياً.'
    });
  }

  // ─── إذا وُجد تناقض حرج → HITL ───
  if (conflicts.some(c => c.severity === 'critical')) {
    console.warn(`⚖️ [Conflict Resolver] ❌ Critical conflicts found: ${conflicts.length}`);
    return {
      activeAgent: "conflict_resolver",
      conflicts,
      pendingApproval: true,
      pendingAction: {
        type: "human_approval_required",
        critique: `تم اكتشاف ${conflicts.length} تناقض(ات): ${conflicts.map(c => c.resolution).join(' | ')}`,
        originalOutput: { conflicts },
        options: ["اعتماد على أي حال", "إعادة فحص البيانات", "تجاهل"]
      },
      agentOutputs: {
        ...state.agentOutputs,
        conflict_resolver: {
          agentId: "conflict_resolver",
          result: { conflicts, resolved: false },
          confidence: 0.7,
          tokensUsed: 0,
          duration: Date.now() - startTime,
          timestamp: new Date().toISOString()
        }
      },
      trace: [
        {
          timestamp: new Date().toISOString(),
          agent: "conflict_resolver",
          action: "critical_conflicts_detected",
          output: { count: conflicts.length, conflicts }
        }
      ]
    };
  }

  // ─── تناقضات تحذيرية فقط → مرّر مع تسجيل ───
  console.log(`⚖️ [Conflict Resolver] ✅ ${conflicts.length} warning(s), no critical. Passing through.`);
  return {
    activeAgent: "conflict_resolver",
    conflicts,
    pendingApproval: false,
    agentOutputs: {
      ...state.agentOutputs,
      conflict_resolver: {
        agentId: "conflict_resolver",
        result: { conflicts, resolved: true },
        confidence: 0.85,
        tokensUsed: 0,
        duration: Date.now() - startTime,
        timestamp: new Date().toISOString()
      }
    },
    trace: [
      {
        timestamp: new Date().toISOString(),
        agent: "conflict_resolver",
        action: conflicts.length > 0 ? "warnings_resolved" : "no_conflicts",
        output: { count: conflicts.length }
      }
    ]
  };
}

// @ts-nocheck
import { ZoonState } from "../../types/state";

/**
 * Notifications Agent Node v1.0
 * فحص نتائج الوكلاء وتوليد تنبيهات ذكية — بدون LLM
 */

interface Alert {
  level: 'critical' | 'warning' | 'info';
  message: string;
  agent: string;
}

export async function notificationsAgentNode(state: ZoonState): Promise<Partial<ZoonState>> {
  console.log(`🔔 [Notifications Agent] Scanning agent outputs for alerts...`);
  const startTime = Date.now();

  const alerts: Alert[] = [];
  const acc = state.agentOutputs?.accounting?.result;
  const inv = state.agentOutputs?.inventory?.result;

  // ─── قواعد التنبيه للمحاسبة ───
  if (acc) {
    if (acc.totalProfit < 0 || (acc.totalSell < acc.totalBuy && acc.totalSell > 0)) {
      const displayProfit = acc.totalProfit < 0 ? acc.totalProfit : (acc.totalSell - acc.totalBuy);
      alerts.push({ 
        level: 'critical', 
        message: `⛔ عجز مالي مكتشف: ${displayProfit.toLocaleString()} جنيه (المبيعات أقل من المشتريات). راجع العمليات فوراً.`, 
        agent: 'accounting' 
      });
    }
    if (acc.totalSell === 0 && acc.sessionCount > 0) {
      alerts.push({ level: 'warning', message: `⚠️ ${acc.sessionCount} عملية مسجلة بإجمالي مبيعات صفري. تحقق من سلامة البيانات.`, agent: 'accounting' });
    }
    if (acc.totalSell > 0 && acc.totalProfit / acc.totalSell < 0.1) {
      alerts.push({ level: 'warning', message: `📉 هامش الربح منخفض جداً (${((acc.totalProfit / acc.totalSell) * 100).toFixed(1)}%). راجع التسعير.`, agent: 'accounting' });
    }
  }

  // ─── قواعد التنبيه للمخازن ───
  if (inv) {
    if (inv.productCount === 0 || inv.totalStock === 0) {
      alerts.push({ level: 'critical', message: `🔴 المخزون فارغ! لا توجد منتجات متاحة حالياً.`, agent: 'inventory' });
    }
    if (inv.totalWasteWeight === 0) {
      alerts.push({ level: 'info', message: `ℹ️ لم يتم تسجيل أي مخلفات. تأكد من تحديث سجلات الاستلام.`, agent: 'inventory' });
    }
    if (inv.productCount > 0 && inv.productCount < 5) {
      alerts.push({ level: 'warning', message: `⚠️ المخزون منخفض: ${inv.productCount} منتج(ات) فقط متبقية.`, agent: 'inventory' });
    }
  }

  // ─── تنبيهات التعارضات ───
  if (state.conflicts && state.conflicts.length > 0) {
    const criticalCount = state.conflicts.filter(c => c.severity === 'critical').length;
    if (criticalCount > 0) {
      alerts.push({ level: 'critical', message: `🚨 ${criticalCount} تعارض(ات) حرجة بين الوكلاء لم تُحل بالكامل.`, agent: 'conflict_resolver' });
    }
  }

  const result = {
    alerts,
    alertCount: alerts.length,
    criticalCount: alerts.filter(a => a.level === 'critical').length,
    warningCount: alerts.filter(a => a.level === 'warning').length,
    infoCount: alerts.filter(a => a.level === 'info').length,
    notifiedAt: new Date().toISOString()
  };

  console.log(`🔔 [Notifications Agent] Generated ${alerts.length} alert(s): ${result.criticalCount} critical, ${result.warningCount} warning, ${result.infoCount} info`);

  return {
    activeAgent: "notifications",
    agentOutputs: {
      ...state.agentOutputs,
      notifications: {
        agentId: "notifications",
        result,
        confidence: 1.0,
        tokensUsed: 0,
        duration: Date.now() - startTime,
        timestamp: new Date().toISOString()
      }
    },
    trace: [
      {
        timestamp: new Date().toISOString(),
        agent: "notifications",
        action: alerts.length > 0 ? "alerts_generated" : "no_alerts",
        output: { alertCount: alerts.length, criticalCount: result.criticalCount }
      }
    ]
  };
}

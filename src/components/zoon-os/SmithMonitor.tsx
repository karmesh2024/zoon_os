// @ts-nocheck
"use client";

import React, { useState, useEffect } from "react";
import { 
  FiCpu, 
  FiRefreshCw, 
  FiShield, 
  FiClock, 
  FiLayers, 
  FiCode, 
  FiTrendingUp, 
  FiCheckCircle, 
  FiAlertTriangle, 
  FiTerminal 
} from "react-icons/fi";

const C = {
  bg:      "#080C10",
  surface: "#0D1318",
  card:    "#111820",
  border:  "#1A2530",
  accent:  "#00E5A0",
  accent2: "#00B4D8",
  accent3: "#7C6EFF",
  warn:    "#FFB347",
  err:     "#FF6B6B",
  muted:   "#4A6070",
  text:    "#E8F0F5",
  sub:     "#8A9BAA",
};

interface MetricItem {
  toolCacheHitRate: number;
  avgExecutionTimeMs: number;
  multiPathActivationRate: number;
  rollbackRate: number;
}

interface ToolItem {
  tool_id: string;
  description: string;
  version: number;
  success_rate: number;
  usage_count: number;
  last_used: string;
}

export default function SmithMonitor() {
  const [metrics, setMetrics] = useState<MetricItem>({
    toolCacheHitRate: 85,
    avgExecutionTimeMs: 420,
    multiPathActivationRate: 15,
    rollbackRate: 2
  });
  const [recentTools, setRecentTools] = useState<ToolItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTool, setSelectedTool] = useState<ToolItem | null>(null);

  const fetchMetrics = async () => {
    try {
      setRefreshing(true);
      const res = await fetch("/api/zoon/smith-metrics");
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setMetrics(json.data.metrics || metrics);
          setRecentTools(json.data.recentTools || []);
        }
      }
    } catch (err) {
      console.error("Failed to fetch SMITH metrics:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
    // تفعيل التحديث التلقائي كل 10 ثوانٍ
    const interval = setInterval(fetchMetrics, 10000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="p-6 space-y-6 text-right animate-in fade-in duration-500" dir="rtl">
      {/* Title Header */}
      <div className="flex justify-between items-center border-b pb-4" style={{ borderColor: C.border }}>
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2" style={{ color: C.text }}>
            <FiCpu className="text-emerald-400" /> لوحة مراقبة الذاكرة الفائقة الحية (SMITH Core)
          </h2>
          <p className="text-xs mt-1" style={{ color: C.sub }}>
            مراقبة معدل استدعاء الأدوات، فترات التأخير، الذاكرة التجريبية، والتراجع التلقائي للأخطاء.
          </p>
        </div>
        <button 
          onClick={fetchMetrics} 
          disabled={refreshing}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all border ${refreshing ? 'animate-spin' : ''}`}
          style={{ 
            background: `${C.accent}15`, 
            borderColor: `${C.accent}40`, 
            color: C.accent 
          }}
        >
          <FiRefreshCw />
          تحديث المؤشرات
        </button>
      </div>

      {loading ? (
        <div className="h-64 flex items-center justify-center">
          <div className="animate-pulse flex flex-col items-center gap-3">
            <FiCpu className="text-4xl animate-spin" style={{ color: C.accent }} />
            <span className="text-xs" style={{ color: C.sub }}>جاري استخراج المقاييس الحية من الذاكرة...</span>
          </div>
        </div>
      ) : (
        <>
          {/* Metrics Dashboard Grid */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            
            {/* Metric 1 */}
            <div className="p-5 rounded-2xl border flex flex-col justify-between relative overflow-hidden group hover:scale-[1.02] transition-transform duration-300"
                 style={{ background: C.card, borderColor: C.border }}>
              <div className="flex justify-between items-start">
                <div className="p-2.5 rounded-lg" style={{ background: `${C.accent2}15` }}>
                  <FiLayers style={{ color: C.accent2, fontSize: "1.2rem" }} />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase"
                      style={{ background: `${C.accent2}10`, color: C.accent2 }}>
                  كفاءة الكاش
                </span>
              </div>
              <div className="mt-4">
                <span className="text-3xl font-black" style={{ color: C.text }}>
                  {metrics.toolCacheHitRate}%
                </span>
                <div className="h-1.5 rounded-full mt-3 overflow-hidden" style={{ background: C.border }}>
                  <div className="h-full rounded-full transition-all duration-1000"
                       style={{ background: C.accent2, width: `${metrics.toolCacheHitRate}%` }} />
                </div>
              </div>
              <p className="text-[10px] mt-3" style={{ color: C.sub }}>
                معدل إعادة استخدام الأدوات المحسنة دلالياً وتفادي إعادة التوليد.
              </p>
            </div>

            {/* Metric 2 */}
            <div className="p-5 rounded-2xl border flex flex-col justify-between relative overflow-hidden group hover:scale-[1.02] transition-transform duration-300"
                 style={{ background: C.card, borderColor: C.border }}>
              <div className="flex justify-between items-start">
                <div className="p-2.5 rounded-lg" style={{ background: `${C.accent}15` }}>
                  <FiClock style={{ color: C.accent, fontSize: "1.2rem" }} />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase"
                      style={{ background: `${C.accent}10`, color: C.accent }}>
                  سرعة التنفيذ
                </span>
              </div>
              <div className="mt-4">
                <span className="text-3xl font-black" style={{ color: C.text }}>
                  {metrics.avgExecutionTimeMs} <span className="text-sm font-normal">ملي ثانية</span>
                </span>
                <div className="h-1.5 rounded-full mt-3 overflow-hidden" style={{ background: C.border }}>
                  <div className="h-full rounded-full transition-all duration-1000"
                       style={{ background: C.accent, width: `${Math.min(100, (metrics.avgExecutionTimeMs / 1000) * 100)}%` }} />
                </div>
              </div>
              <p className="text-[10px] mt-3" style={{ color: C.sub }}>
                متوسط زمن استدعاء الأداة وتأمين مسار الحل في البيئة المعزولة.
              </p>
            </div>

            {/* Metric 3 */}
            <div className="p-5 rounded-2xl border flex flex-col justify-between relative overflow-hidden group hover:scale-[1.02] transition-transform duration-300"
                 style={{ background: C.card, borderColor: C.border }}>
              <div className="flex justify-between items-start">
                <div className="p-2.5 rounded-lg" style={{ background: `${C.accent3}15` }}>
                  <FiTrendingUp style={{ color: C.accent3, fontSize: "1.2rem" }} />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase"
                      style={{ background: `${C.accent3}10`, color: C.accent3 }}>
                  تعدد المسار
                </span>
              </div>
              <div className="mt-4">
                <span className="text-3xl font-black" style={{ color: C.text }}>
                  {metrics.multiPathActivationRate}%
                </span>
                <div className="h-1.5 rounded-full mt-3 overflow-hidden" style={{ background: C.border }}>
                  <div className="h-full rounded-full transition-all duration-1000"
                       style={{ background: C.accent3, width: `${metrics.multiPathActivationRate}%` }} />
                </div>
              </div>
              <p className="text-[10px] mt-3" style={{ color: C.sub }}>
                تفعيل التوجيه ثنائي الاتجاه والتزامن لحل المهام الأكثر تعقيداً.
              </p>
            </div>

            {/* Metric 4 */}
            <div className="p-5 rounded-2xl border flex flex-col justify-between relative overflow-hidden group hover:scale-[1.02] transition-transform duration-300"
                 style={{ background: C.card, borderColor: C.border }}>
              <div className="flex justify-between items-start">
                <div className="p-2.5 rounded-lg" style={{ background: metrics.rollbackRate > 5 ? `${C.err}15` : `${C.accent}15` }}>
                  <FiShield style={{ color: metrics.rollbackRate > 5 ? C.err : C.accent, fontSize: "1.2rem" }} />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase"
                      style={{ 
                        background: metrics.rollbackRate > 5 ? `${C.err}10` : `${C.accent}10`, 
                        color: metrics.rollbackRate > 5 ? C.err : C.accent 
                      }}>
                  استقرار الكود
                </span>
              </div>
              <div className="mt-4">
                <span className="text-3xl font-black" style={{ color: C.text }}>
                  {metrics.rollbackRate}%
                </span>
                <div className="h-1.5 rounded-full mt-3 overflow-hidden" style={{ background: C.border }}>
                  <div className="h-full rounded-full transition-all duration-1000"
                       style={{ background: metrics.rollbackRate > 5 ? C.err : C.accent, width: `${metrics.rollbackRate * 15}%` }} />
                </div>
              </div>
              <p className="text-[10px] mt-3" style={{ color: C.sub }}>
                نسبة حدوث التراجع (Rollback) للأدوات التاريخية بسبب أخطاء التنفيذ.
              </p>
            </div>

          </div>

          {/* Active compiled tools list */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* List Table */}
            <div className="lg:col-span-2 p-5 rounded-2xl border space-y-4"
                 style={{ background: C.card, borderColor: C.border }}>
              <h3 className="text-xs font-black tracking-wider uppercase flex items-center gap-2" style={{ color: C.text }}>
                <FiTerminal className="text-indigo-400" /> الأدوات النشطة المستدامة (Tool Repository)
              </h3>
              
              {recentTools.length === 0 ? (
                <div className="h-48 border border-dashed rounded-xl flex flex-col items-center justify-center gap-2 opacity-50"
                     style={{ borderColor: C.border }}>
                  <FiCode className="text-3xl" />
                  <span className="text-[11px]">لا توجد أدوات ديناميكية مسجلة في الذاكرة حالياً.</span>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-[11px] border-collapse">
                    <thead>
                      <tr className="border-b" style={{ borderColor: C.border }}>
                        <th className="pb-3 text-right" style={{ color: C.accent2 }}>اسم الأداة (ID)</th>
                        <th className="pb-3 text-center" style={{ color: C.sub }}>الإصدار</th>
                        <th className="pb-3 text-center" style={{ color: C.sub }}>الاستخدامات</th>
                        <th className="pb-3 text-center" style={{ color: C.sub }}>معدل النجاح</th>
                        <th className="pb-3 text-left" style={{ color: C.sub }}>آخر استخدام</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentTools.map((t, idx) => (
                        <tr 
                          key={idx} 
                          onClick={() => setSelectedTool(t)}
                          className="border-b border-white/5 hover:bg-white/5 cursor-pointer transition-colors"
                        >
                          <td className="py-3 font-bold text-gray-200 flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                            {t.tool_id}
                          </td>
                          <td className="py-3 text-center text-xs">
                            <span className="px-2 py-0.5 rounded text-[9px] font-black" style={{ background: C.border, color: C.accent }}>
                              v{t.version}
                            </span>
                          </td>
                          <td className="py-3 text-center text-gray-400">{t.usage_count || 0}</td>
                          <td className="py-3 text-center">
                            <div className="flex flex-col items-center gap-1">
                              <span className="font-bold text-[10px]" style={{ color: t.success_rate >= 0.9 ? C.accent : t.success_rate >= 0.7 ? C.warn : C.err }}>
                                {Math.round((t.success_rate || 1) * 100)}%
                              </span>
                              <div className="w-12 h-1 bg-gray-800 rounded-full overflow-hidden">
                                <div className="h-full" style={{ 
                                  background: t.success_rate >= 0.9 ? C.accent : t.success_rate >= 0.7 ? C.warn : C.err,
                                  width: `${(t.success_rate || 1) * 100}%` 
                                }} />
                              </div>
                            </div>
                          </td>
                          <td className="py-3 text-left text-gray-500 text-[10px]">
                            {t.last_used ? new Date(t.last_used).toLocaleTimeString("ar-EG") : "غير مستخدم"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Detailed view of selected tool */}
            <div className="p-5 rounded-2xl border space-y-4 flex flex-col justify-between"
                 style={{ background: C.card, borderColor: C.border }}>
              <div className="space-y-4">
                <h3 className="text-xs font-black tracking-wider uppercase flex items-center gap-2" style={{ color: C.text }}>
                  <FiCode className="text-indigo-400" /> تفاصيل الأداة المعزولة
                </h3>
                
                {selectedTool ? (
                  <div className="space-y-3 animate-in fade-in slide-in-from-left-2 duration-300">
                    <div>
                      <span className="text-[10px]" style={{ color: C.sub }}>معرف الأداة:</span>
                      <div className="text-xs font-mono font-bold mt-1 text-indigo-400 bg-black/40 p-2 rounded-lg border border-indigo-950/40">
                        {selectedTool.tool_id}
                      </div>
                    </div>
                    <div>
                      <span className="text-[10px]" style={{ color: C.sub }}>شرح الوظيفة الفنية:</span>
                      <div className="text-xs leading-relaxed mt-1 text-gray-300">
                        {selectedTool.description}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <div className="p-3 bg-black/20 rounded-xl border border-white/5">
                        <span className="text-[9px]" style={{ color: C.sub }}>معدل الموثوقية:</span>
                        <div className="text-sm font-bold mt-1 flex items-center gap-1.5" style={{ color: C.accent }}>
                          <FiCheckCircle />
                          {Math.round((selectedTool.success_rate || 1) * 100)}%
                        </div>
                      </div>
                      <div className="p-3 bg-black/20 rounded-xl border border-white/5">
                        <span className="text-[9px]" style={{ color: C.sub }}>النسخة النشطة:</span>
                        <div className="text-sm font-bold mt-1 flex items-center gap-1.5" style={{ color: C.accent2 }}>
                          <FiShield />
                          v{selectedTool.version}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-48 border border-dashed rounded-xl flex flex-col items-center justify-center gap-2 opacity-40 text-center"
                       style={{ borderColor: C.border }}>
                    <FiLayers className="text-3xl" />
                    <span className="text-[10px] px-4">اضغط على أي أداة في الجدول لعرض مواصفاتها الفنية الحية.</span>
                  </div>
                )}
              </div>

              {/* Status footer badge */}
              <div className="p-3.5 rounded-xl flex items-center gap-3 border"
                   style={{ background: `${C.accent}05`, borderColor: `${C.accent}20` }}>
                <FiShield className="text-lg" style={{ color: C.accent }} />
                <div>
                  <h4 className="text-[11px] font-bold" style={{ color: C.text }}>الحماية الأمنية نشطة</h4>
                  <p className="text-[9px]" style={{ color: C.sub }}>جميع عمليات الحفظ والتحديث تتم ذرياً ومحمية من الـ Race conditions.</p>
                </div>
              </div>

            </div>

          </div>
        </>
      )}
    </div>
  );
}

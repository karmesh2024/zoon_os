"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import { FiZap, FiSearch, FiPieChart, FiShield, FiFileText, FiPlay, FiCpu, FiMessageSquare, FiActivity, FiLayers, FiDatabase, FiSettings, FiPlus, FiRotateCcw, FiSave, FiClock, FiCommand } from 'react-icons/fi';
import { supabase } from '@/lib/supabase';
import { toast } from "react-hot-toast";
import LiveExecutionTrace from './LiveExecutionTrace';

const SmithMonitor = dynamic(() => import("./SmithMonitor"), { ssr: false });


// ── palette ──────────────────────────────────────────────────────────────────
const C = {
  bg: "#080C10",
  surface: "#0D1318",
  card: "#111820",
  border: "#1A2530",
  accent: "#00E5A0",
  accent2: "#00B4D8",
  accent3: "#7C6EFF",
  warn: "#FFB347",
  err: "#FF6B6B",
  muted: "#4A6070",
  text: "#E8F0F5",
  sub: "#8A9BAA",
};

// ── agent config ─────────────────────────────────────────────────────────────
const AGENTS = [
  { id: "orchestrator", label: "Orchestrator", icon: <FiZap />, color: C.accent, desc: "Rule-based router · 0ms" },
  { id: "researcher", label: "Researcher", icon: <FiSearch />, color: C.accent2, desc: "Tavily · Web search" },
  { id: "accounting", label: "Accounting", icon: <FiPieChart />, color: C.accent3, desc: "Database · Financials" },
  { id: "reflection", label: "Reflection Gate", icon: <FiShield />, color: C.warn, desc: "Quality check · QA" },
  { id: "reports", label: "Reports & Analysis", icon: <FiFileText />, color: "#FF6B9D", desc: "Causal Analysis · PDF · Recommendation" },
  { id: "smith", label: "SMITH", icon: <FiCpu />, color: "#7C6EFF", desc: "Dynamic Python Cloud · AST" },
];

const OUTPUT_TYPES = [
  { id: "text", label: "Text", icon: "💬" },
  { id: "chart", label: "Chart", icon: "📊" },
  { id: "doc", label: "Report", icon: "📄" },
  { id: "table", label: "Table", icon: "📋" },
  { id: "mixed", label: "Mixed", icon: "🎨" },
];

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const rand = (a: number, b: number) => Math.floor(Math.random() * (b - a + 1)) + a;

// ── helpers ───────────────────────────────────────────────────────────────────

function AgentBubble({ agent, status, message, delay = 0 }: any) {
  const [vis, setVis] = useState(false);
  useEffect(() => { const t = setTimeout(() => setVis(true), delay); return () => clearTimeout(t); }, [delay]);
  if (!vis) return null;

  return (
    <div className="flex gap-3 items-start mb-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className={`w-9 h-9 rounded-full flex-shrink-0 flex items-center justify-center text-lg relative transition-all`}
        style={{ background: `${agent.color}20`, border: `1.5px solid ${agent.color}50`, boxShadow: status === "active" ? `0 0 12px ${agent.color}60` : "none" }}>
        {agent.icon}
        {status === "thinking" && <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full animate-pulse" style={{ background: agent.color }} />}
        {status === "done" && <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 flex items-center justify-center text-[7px] text-black font-bold">✓</span>}
      </div>
      <div className="flex-1">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: agent.color }}>{agent.label}</span>
          <span className="text-[10px]" style={{ color: C.muted }}>{agent.desc}</span>
          {status === "done" && <span className="text-[9px] px-1.5 py-0.5 rounded-sm" style={{ background: `${C.accent}15`, color: C.accent }}>DONE</span>}
          {status === "thinking" && <span className="text-[9px] px-1.5 py-0.5 rounded-sm animate-pulse" style={{ background: `${C.warn}15`, color: C.warn }}>THINKING</span>}
        </div>
        {message && (
          <div className="p-3 rounded-tr-xl rounded-br-xl rounded-bl-xl text-xs leading-relaxed border-l-2"
            style={{ background: C.card, border: `1px solid ${C.border}`, borderLeftColor: agent.color, color: C.text }}>
            {message}
          </div>
        )}
      </div>
    </div>
  );
}

function ChartOutput({ data }: any) {
  if (!data || !data.items) return null;
  const max = Math.max(...data.items.map((d: any) => d.value));
  return (
    <div className="p-6">
      <div className="text-xs mb-4" style={{ color: C.sub }}>{data.title}</div>
      {data.items.map((item: any, i: number) => (
        <div key={i} className="mb-4">
          <div className="flex justify-between mb-1.5">
            <span className="text-[11px]" style={{ color: C.text }}>{item.label}</span>
            <span className="text-[11px] font-bold" style={{ color: item.color || C.accent }}>{item.value}</span>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: C.border }}>
            <div className="h-full rounded-full transition-all duration-1000 origin-left"
              style={{
                background: `linear-gradient(90deg, ${item.color || C.accent}, ${item.color || C.accent}90)`,
                width: `${(item.value / max) * 100}%`
              }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function TableOutput({ data }: any) {
  if (!data) return null;
  return (
    <div className="p-6 overflow-x-auto">
      <div className="text-xs mb-4" style={{ color: C.sub }}>{data.title}</div>
      <table className="w-full text-left text-[11px] border-collapse">
        <thead>
          <tr className="border-b" style={{ borderColor: C.border }}>
            {data.headers.map((h: string, i: number) => (
              <th key={i} className="pb-3 font-bold uppercase tracking-wider" style={{ color: C.accent }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row: any[], i: number) => (
            <tr key={i} className="border-b" style={{ borderColor: `${C.border}30` }}>
              {row.map((cell, j) => (
                <td key={j} className="py-2.5" style={{ color: j === 0 ? C.text : C.sub }}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DocOutput({ data }: any) {
  if (!data) return null;

  const handleExportPDF = async () => {
    try {
      // @ts-ignore
      const html2pdf = (await import('html2pdf.js')).default;
      const docId = `doc-content-${data.title.split('').reduce((acc: number, c: string) => acc + c.charCodeAt(0), 0)}`;
      const element = document.getElementById(docId);
      if (!element) return;

      toast.loading("جاري تجهيز ملف PDF...", { id: "pdf-export" });

      const opt: any = {
        margin: 0.5,
        filename: `${data.title}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' }
      };

      await html2pdf().set(opt).from(element).save();
      toast.success("تم تحميل التقرير بنجاح! 📄", { id: "pdf-export" });
    } catch (err) {
      console.error(err);
      toast.error("حدث خطأ أثناء تصدير PDF", { id: "pdf-export" });
    }
  };

  return (
    <div className="p-8">
      {/* هذا الـ div هو ما سيتم تصويره إلى PDF */}
      <div id={`doc-content-${data.title.split('').reduce((acc: number, c: string) => acc + c.charCodeAt(0), 0)}`} className="bg-[#080C10] p-4 text-[#E8F0F5]">
        <div className="border-b-2 pb-4 mb-6" style={{ borderColor: C.accent }}>
          <h2 className="text-xl font-bold leading-relaxed" style={{ color: C.text }}>{data.title}</h2>
          <div className="flex items-center gap-4 mt-2">
            <div className="text-[10px] uppercase tracking-widest" style={{ color: C.muted }}>{data.date} · {data.author}</div>
            <div className="text-[9px] px-2 py-0.5 rounded-full font-bold" style={{ background: `${C.accent}15`, color: C.accent }}>
              {data.sections?.length} أقسام
            </div>
          </div>
        </div>
        {data.sections.map((sec: any, i: number) => (
          <div key={i} className="mb-6 pb-4 border-b last:border-0" style={{ borderColor: `${C.border}50` }}>
            <h3 className="text-sm font-bold mb-2 flex items-center gap-2" style={{ color: C.accent2 }}>
              <span className="text-xs w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-black"
                style={{ background: `${C.accent2}20`, color: C.accent2 }}>
                {i + 1}
              </span>
              {sec.heading}
            </h3>
            <div className="text-[12px] leading-relaxed" style={{ color: C.sub }}
              dangerouslySetInnerHTML={{ __html: (() => {
                let t = sec.content || '';
                // تحويل ## Heading
                t = t.replace(/^###\s+(.+)$/gm, '<h4 style="font-weight:700;margin:10px 0 4px;color:#a8c7e8">$1</h4>');
                t = t.replace(/^##\s+(.+)$/gm, '<h3 style="font-weight:700;margin:12px 0 5px;color:#7fb3d0">$1</h3>');
                // تحويل **bold** و *italic*
                t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
                t = t.replace(/\*([^*]+)\*/g, '<em>$1</em>');
                // تحويل - bullet points
                t = t.replace(/^[-•]\s+(.+)$/gm, '<li style="margin:3px 0;padding-right:8px">$1</li>');
                t = t.replace(/(<li[^>]*>.*<\/li>\n?)+/g, '<ul style="list-style:disc;padding-right:16px;margin:6px 0">$&</ul>');
                // أسطر جديدة
                t = t.replace(/\n\n/g, '<br/><br/>').replace(/\n/g, '<br/>');
                return t;
              })() }}
            />
          </div>
        ))}
      </div>

      <div className="mt-8 p-4 rounded-xl flex items-center justify-between border border-dashed"
        style={{ background: `${C.accent}05`, borderColor: `${C.accent}30` }}>
        <span className="text-[10px] uppercase font-bold" style={{ color: C.accent }}>Export Assets Ready</span>
        <div className="flex gap-2">
          <button onClick={handleExportPDF} className="text-[9px] px-3 py-1.5 rounded font-bold transition-colors border flex items-center gap-1 active:scale-95"
            style={{ background: `${C.accent}20`, borderColor: `${C.accent}40`, color: C.accent }}>
            📥 تحميل PDF
          </button>
          {['DOCX', 'Notion'].map(ext => (
            <button key={ext} className="text-[9px] px-2 py-1 rounded bg-black/40 border opacity-40 cursor-not-allowed" style={{ borderColor: C.border }} title="قريباً">{ext}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

function TextOutput({ text }: { text: string }) {
  if (!text) return null;
  return (
    <div className="p-8 animate-in fade-in slide-in-from-top-4 duration-500">
      <div className="flex items-center gap-2 mb-6">
        <div className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]" />
        <span className="text-[10px] font-black uppercase tracking-widest text-blue-400">Response Summary</span>
      </div>
      <div className="text-sm leading-relaxed whitespace-pre-wrap font-medium" style={{ color: C.text }}>
        {text}
      </div>
      <div className="mt-12 pt-6 border-t border-dashed" style={{ borderColor: C.border }}>
        <div className="flex items-center gap-4 opacity-50">
          <div className="text-[9px] font-bold text-gray-400 uppercase">AI REASONING COMPLETE</div>
          <div className="flex-1 h-px bg-gray-800" />
          <div className="text-[9px] font-bold text-gray-400">SESSION ID: {Math.random().toString(36).substring(7).toUpperCase()}</div>
        </div>
      </div>
    </div>
  );
}

/** مكون عرض مخرجات البيئة المعزولة (Sandbox Console) */
function SandboxConsole({ toolResults }: { toolResults: any[] }) {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(0);
  if (!toolResults || toolResults.length === 0) return null;

  return (
    <div className="px-6 pb-6 space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center gap-2 mb-2">
        <div className="w-2 h-2 rounded-full shadow-[0_0_8px_rgba(124,110,255,0.6)]" style={{ background: C.accent3 }} />
        <span className="text-[10px] font-black uppercase tracking-widest" style={{ color: C.accent3 }}>
          SANDBOX EXECUTION CONSOLE
        </span>
        <span className="text-[9px] px-2 py-0.5 rounded-full font-bold" style={{ background: `${C.accent3}15`, color: C.accent3, border: `1px solid ${C.accent3}30` }}>
          {toolResults.length} tool{toolResults.length > 1 ? 's' : ''}
        </span>
      </div>

      {toolResults.map((tr, idx) => {
        const isExpanded = expandedIdx === idx;
        const toolOutput = tr.output || {};
        const isSuccess = toolOutput.success !== false;
        const stdout = toolOutput.testOutput || toolOutput.output || toolOutput.message || '';
        const code = tr.args?.code || tr.args?.codeArgs || '';
        const errorMsg = toolOutput.error || toolOutput.traceback || '';

        return (
          <div
            key={idx}
            className="rounded-2xl border overflow-hidden transition-all duration-300"
            style={{ background: C.card, borderColor: isSuccess ? `${C.accent3}30` : `${C.err}30` }}
          >
            {/* Header */}
            <button
              onClick={() => setExpandedIdx(isExpanded ? null : idx)}
              className="w-full flex items-center justify-between p-4 hover:bg-white/5 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center text-sm"
                  style={{ background: isSuccess ? `${C.accent}15` : `${C.err}15` }}>
                  {isSuccess ? '✅' : '❌'}
                </div>
                <div className="text-left">
                  <div className="text-xs font-bold" style={{ color: C.text }}>
                    {tr.toolName || 'أداة ديناميكية'}
                  </div>
                  <div className="text-[10px]" style={{ color: C.sub }}>
                    {isSuccess ? 'تم التنفيذ بنجاح في البيئة المعزولة' : 'فشل التنفيذ'}
                  </div>
                </div>
              </div>
              <span className="text-xs transition-transform duration-200" style={{ color: C.muted, transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                ▼
              </span>
            </button>

            {/* Expanded Content */}
            {isExpanded && (
              <div className="border-t px-4 pb-4 space-y-3" style={{ borderColor: C.border }}>
                {/* Code Block */}
                {code && (
                  <div className="mt-3">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: C.accent2 }}>الكود المنفذ (Python)</span>
                    </div>
                    <pre className="p-3 rounded-xl text-[11px] leading-relaxed overflow-x-auto font-mono border"
                      style={{ background: '#0a0e14', color: '#b3b1ad', borderColor: C.border, maxHeight: 200 }}>
                      {code}
                    </pre>
                  </div>
                )}

                {/* Output Block */}
                {stdout && (
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: C.accent }}>المخرجات (stdout)</span>
                    </div>
                    <pre className="p-3 rounded-xl text-[11px] leading-relaxed overflow-x-auto font-mono border"
                      style={{ background: `${C.accent}08`, color: C.accent, borderColor: `${C.accent}25`, maxHeight: 200 }}>
                      {typeof stdout === 'string' ? stdout : JSON.stringify(stdout, null, 2)}
                    </pre>
                  </div>
                )}

                {/* Images/Charts Block */}
                {toolOutput.images && toolOutput.images.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: C.accent3 }}>الرسومات والبيانات المرئية (Charts)</span>
                    </div>
                    <div className="grid grid-cols-1 gap-4">
                      {toolOutput.images.map((imgBase64: string, imgIdx: number) => {
                        const imgSrc = imgBase64.startsWith('data:image/') ? imgBase64 : `data:image/png;base64,${imgBase64}`;
                        return (
                          <div key={imgIdx} className="rounded-xl overflow-hidden border p-3 flex justify-center items-center bg-black/50 shadow-inner group relative" style={{ borderColor: C.border }}>
                            <img src={imgSrc} alt={`Matplotlib Chart ${imgIdx + 1}`} className="max-w-full h-auto rounded-lg shadow-xl max-h-[380px] object-contain transition-transform duration-300 group-hover:scale-[1.02]" />
                            <div className="absolute top-2 right-2 px-2 py-1 rounded bg-black/70 text-[8px] font-black text-gray-400 uppercase tracking-widest pointer-events-none border border-white/5">
                              Matplotlib Generated
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Error Block */}
                {errorMsg && (
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: C.err }}>خطأ التنفيذ</span>
                    </div>
                    <pre className="p-3 rounded-xl text-[11px] leading-relaxed overflow-x-auto font-mono border"
                      style={{ background: `${C.err}08`, color: C.err, borderColor: `${C.err}25`, maxHeight: 200 }}>
                      {typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function SearchGrid({ data }: any) {
  if (!data || !data.results) return null;
  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-bold" style={{ color: C.text }}>نتائج البحث المباشر</h2>
          <p className="text-[10px] text-blue-400 uppercase tracking-widest">مصدر البيانات: {data.engine} • {data.results.length} نتيجة</p>
        </div>
        <span className="px-3 py-1 rounded-full text-[9px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30">RETRIEVAL ACTIVE</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.results.map((r: any, i: number) => {
          const hostname = r.url?.startsWith('http') ? new URL(r.url).hostname.replace('www.', '') : 'مصدر';
          return (
            <a key={i} href={r.url} target="_blank" rel="noopener noreferrer"
              className="p-4 rounded-2xl border bg-white/5 hover:bg-white/10 transition-all group flex flex-col gap-2"
              style={{ borderColor: C.border }}>
              <div className="flex items-center gap-2">
                <img src={`https://www.google.com/s2/favicons?domain=${hostname}&sz=32`} alt="" className="w-4 h-4" onError={(e: any) => e.target.src = 'https://www.google.com/favicon.ico'} />
                <span className="text-[9px] font-bold text-gray-400 uppercase">{hostname}</span>
              </div>
              <h3 className="text-xs font-bold text-gray-100 group-hover:text-blue-400 transition-colors line-clamp-2">{r.title}</h3>
              <p className="text-[10px] text-gray-500 line-clamp-2 leading-relaxed">{r.snippet}</p>
            </a>
          );
        })}
      </div>
    </div>
  );
}

// ── MAIN COMPONENT ────────────────────────────────────────────────────────────
export default function ZoonArtifactStudio() {
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [pipeline, setPipeline] = useState<any[]>([]);
  const [output, setOutput] = useState<any>(null);
  const [outputType, setOutputType] = useState("text");
  const [activeTab, setActiveTab] = useState("studio");
  const [history, setHistory] = useState<any[]>([]);
  const [swarmLog, setSwarmLog] = useState<any[]>([]);
  const [studioSessionId, setStudioSessionId] = useState<string | null>(null); // معرف الجلسة المستمر
  const [sessionMessages, setSessionMessages] = useState<any[]>([]); // الرسائل المتراكمة في الجلسة الحالية
  const [searchEngine, setSearchEngine] = useState<"auto" | "tavily" | "searxng">("auto"); // محرك البحث المفضل
  const pipeRef = useRef<HTMLDivElement>(null);

  // استعادة معرف الجلسة وكل البيانات المتراكمة عند التحميل لمنع ضياعها عند التبديل
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedSessionId = localStorage.getItem("zoon_studio_session_id");
      if (savedSessionId) {
        setStudioSessionId(savedSessionId);

        // استعادة الرسائل
        const savedMsgs = localStorage.getItem(`zoon_studio_messages_${savedSessionId}`);
        if (savedMsgs) {
          try { setSessionMessages(JSON.parse(savedMsgs)); } catch (e) { console.error(e); }
        }

        // ... استعادة مسار التنفيذ (pipeline)
        const savedPipe = localStorage.getItem(`zoon_studio_pipeline_${savedSessionId}`);
        if (savedPipe) {
          try { setPipeline(JSON.parse(savedPipe)); } catch (e) { console.error(e); }
        }

        // استعادة المخرجات (output)
        const savedOutput = localStorage.getItem(`zoon_studio_output_${savedSessionId}`);
        if (savedOutput) {
          try { setOutput(JSON.parse(savedOutput)); } catch (e) { console.error(e); }
        }

        // استعادة سجلات التتبع (swarmLog)
        const savedLog = localStorage.getItem(`zoon_studio_swarm_log_${savedSessionId}`);
        if (savedLog) {
          try { setSwarmLog(JSON.parse(savedLog)); } catch (e) { console.error(e); }
        }
      }

      // استعادة التاريخ (history)
      const savedHistory = localStorage.getItem("zoon_studio_history");
      if (savedHistory) {
        try { setHistory(JSON.parse(savedHistory)); } catch (e) { console.error(e); }
      }
    }
  }, []);

  // حفظ الرسائل عند تغيرها
  useEffect(() => {
    if (typeof window !== 'undefined' && studioSessionId) {
      localStorage.setItem(`zoon_studio_messages_${studioSessionId}`, JSON.stringify(sessionMessages));
    }
  }, [sessionMessages, studioSessionId]);

  // حفظ مسار التنفيذ (pipeline) عند تغيره
  useEffect(() => {
    if (typeof window !== 'undefined' && studioSessionId) {
      localStorage.setItem(`zoon_studio_pipeline_${studioSessionId}`, JSON.stringify(pipeline));
    }
  }, [pipeline, studioSessionId]);

  // حفظ المخرجات (output) عند تغيرها
  useEffect(() => {
    if (typeof window !== 'undefined' && studioSessionId) {
      if (output) {
        localStorage.setItem(`zoon_studio_output_${studioSessionId}`, JSON.stringify(output));
      } else {
        localStorage.removeItem(`zoon_studio_output_${studioSessionId}`);
      }
    }
  }, [output, studioSessionId]);

  // حفظ سجلات التتبع (swarmLog) عند تغيرها
  useEffect(() => {
    if (typeof window !== 'undefined' && studioSessionId) {
      localStorage.setItem(`zoon_studio_swarm_log_${studioSessionId}`, JSON.stringify(swarmLog));
    }
  }, [swarmLog, studioSessionId]);

  // حفظ التاريخ العام (history) عند تغيره
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem("zoon_studio_history", JSON.stringify(history));
    }
  }, [history]);

  useEffect(() => {
    if (pipeRef.current) {
      pipeRef.current.scrollTop = pipeRef.current.scrollHeight;
    }
  }, [pipeline]);

  // ── بدء جلسة جديدة كلياً لتنظيف السياق ──────────────────────────────────────
  const handleNewSession = () => {
    if (typeof window !== 'undefined') {
      if (studioSessionId) {
        localStorage.removeItem(`zoon_studio_messages_${studioSessionId}`);
        localStorage.removeItem(`zoon_studio_pipeline_${studioSessionId}`);
        localStorage.removeItem(`zoon_studio_output_${studioSessionId}`);
        localStorage.removeItem(`zoon_studio_swarm_log_${studioSessionId}`);
      }
      localStorage.removeItem("zoon_studio_session_id");
    }
    setStudioSessionId(null);
    setPipeline([]);
    setOutput(null);
    setSwarmLog([]);
    setInput("");
    setSessionMessages([]); // تصفير المحادثة التراكمية
    toast.success("تم بدء جلسة جديدة كلياً وتفريغ السياق بنجاح! ✨");
  };


  // ── run swarm pipeline ──────────────────────────────────────────────────────
  const runPipeline = async () => {
    if (!input.trim() || running) return;

    setRunning(true);
    setPipeline([]);
    setOutput(null);
    setSwarmLog([]);

    // تحديد الـ sessionId المطلوب إرساله
    let currentSession = studioSessionId;
    if (!currentSession) {
      currentSession = 'studio-' + Date.now();
      setStudioSessionId(currentSession);
      if (typeof window !== 'undefined') {
        localStorage.setItem("zoon_studio_session_id", currentSession);
      }
    }

    // إضافة سؤال المستخدم الحالي إلى المحادثة التراكمية فوراً لكي يظهر في الشاشة أثناء المعالجة
    setSessionMessages(prev => [...prev, { role: 'user', content: input }]);

    const addMsg = (agentId: string, status: string, message: string, delay = 0) => {
      const agent = AGENTS.find(a => a.id === agentId);
      if (!agent) return;
      // [Fix-React-Child] نخزن agentId فقط (string) بدلاً من كائن agent الكامل
      // لأن icon: <JSX/> لا يمكن تسلسله في JSON ويُسبب خطأ React عند الاسترداد من localStorage
      setPipeline(p => [...p, { id: Date.now() + Math.random(), agentId, status, message, delay }]);
    };

    const logSwarm = (from: string, to: string, type: string, content: string) => {
      setSwarmLog(l => [...l, {
        id: Date.now() + Math.random(),
        from, to, type, content,
        time: new Date().toLocaleTimeString("ar-EG")
      }]);
    };

    try {
      // 1. استدعاء المحرك الحقيقي عبر API
      addMsg("orchestrator", "thinking", "جاري تشغيل المنسق واكتشاف المهارات المطلوبة...");

      const sessionResponse = await supabase?.auth.getSession();
      const token = sessionResponse?.data?.session?.access_token;
      let userId = sessionResponse?.data?.session?.user?.id;

      // ★ دعم مشروع الوكلاء المستقل (Standalone Zoon OS Mode)
      // إذا لم يكن هناك مستخدم مسجل دخول (كما في حالة تشغيل ZoonStudio لوحده)
      // نقوم بإنشاء معرّف محلي (UUID صالح) لتشغيل الذاكرة بشكل سليم وتجنب nil UUID
      if (!userId) {
        const LOCAL_USER_KEY = 'zoon_standalone_user_id';
        let localUserId = localStorage.getItem(LOCAL_USER_KEY);
        if (!localUserId) {
          localUserId = crypto.randomUUID();
          localStorage.setItem(LOCAL_USER_KEY, localUserId);
        }
        userId = localUserId;
        console.warn('[ZoonStudio] ⚠️ Working in standalone mode. Using local userId: ' + userId);
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream',
        'x-session-id': currentSession,
        'x-user-id': userId
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch('/api/zoon', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: input,
          sessionId: currentSession,
          userId: userId,
          mode: 'sse',
          searchEnginePreference: searchEngine
        })
      });

      if (!response.ok) throw new Error("فشل الاتصال بمحرك Zoon OS SSE");

      let state: any = null;

      // ⚡ قراءة بث الأحداث المباشرة (SSE Reader)
      if (response.headers.get('content-type')?.includes('text/event-stream') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || ''; // الاحتفاظ بأي جزء غبر مكتمل

          for (const lineBlock of lines) {
            if (!lineBlock.trim()) continue;
            const eventMatch = lineBlock.match(/event:\s*(\w+)/);
            const dataMatch = lineBlock.match(/data:\s*([\s\S]*)/);
            if (!dataMatch) continue;

            const eventType = eventMatch ? eventMatch[1] : 'message';
            let dataObj: any = null;
            try { dataObj = JSON.parse(dataMatch[1].trim()); } catch (e) { continue; }

            if (eventType === 'status') {
              addMsg("orchestrator", "thinking", dataObj.message || "جاري التفكير...");
            } else if (eventType === 'trace') {
              let agentId = 'reports';
              const aKey = String(dataObj.agent || dataObj.node || '').toLowerCase();
              if (aKey.includes('reflection') || aKey.includes('qa')) agentId = 'reflection';
              else if (aKey.includes('orchestrator')) agentId = 'orchestrator';
              else if (aKey.includes('accounting') || aKey.includes('financial')) agentId = 'accounting';
              else if (aKey.includes('reports') || aKey.includes('writer')) agentId = 'reports';
              else if (aKey.includes('researcher') || aKey.includes('search')) agentId = 'researcher';
              else if (aKey.includes('smith')) agentId = 'smith';

              addMsg(agentId, "done", `✓ ${dataObj.action || `تم تنفيذ ${agentId}`}`);
              logSwarm(dataObj.agent || agentId, "system", dataObj.action || 'trace', typeof dataObj.output === 'object' ? JSON.stringify(dataObj.output).substring(0, 100) : (dataObj.output || 'OK'));
            } else if (eventType === 'complete') {
              state = dataObj.finalState;
            }
          }
        }
      } else {
        // فولباك للوضع العادي إذا لم يُرجع السيرفر text/event-stream
        const result = await response.json();
        state = result.finalState;
      }

      if (!state) throw new Error("لم يتم استلام حالة ختامية صالحة من السرب");

      // عرض الخطة إذا وجدت
      if (state.plan) {
        addMsg("orchestrator", "done", `✓ تم وضع الخطة: ${state.plan.steps?.join(" ← ") || 'خطة السرب'}`);
        logSwarm("orchestrator", "swarm", "plan", `ZoonPlan generated: ${state.plan.complexity || 'standard'} complexity`);
      }


      // معالجة المخرجات النهائية
      let searchData: any = null;
      let financialData: any = null;
      let nativeChartData: any = null;
      let reportsAgentSummary: string | null = null; // ★ نص تقرير وكيل reports

      const wantsReport = /تقرير|تحليل|pdf|ملخص|swot/i.test(input);

      try {
        const allAgentOutputs = state.agentOutputs || {};

        // ★★★ استخراج تقرير وكيل reports مباشرة من result.summary ★★★
        const reportsOut = (allAgentOutputs as any)?.reports;
        // يجب أن يكون التقرير أكثر من 500 حرف ولا يحتوي على رسائل خطأ
        const rawSummary = reportsOut?.result?.summary;
        if (rawSummary && typeof rawSummary === 'string' && rawSummary.length > 500) {
          // رفض رسائل الخطأ والتفويض الذاتي
          const isErrorMsg = /exhausted|failed|self.delegation|blocked|تعذر|خطأ|error|تم توجيه|تم تفويض|تفويض المهمة|الوكيل reports|إلى الوكيل/i.test(rawSummary);
          if (!isErrorMsg) reportsAgentSummary = rawSummary;
        }

        // استخراج البيانات الأخرى من كل الوكلاء
        for (const [agentKey, out] of Object.entries(allAgentOutputs) as [string, any][]) {
          if (agentKey === 'notifications' || agentKey === 'task_decomposer' || agentKey === 'reports') continue;

          // فحص toolResults
          const trs = out?.toolResults || [];
          if (Array.isArray(trs)) {
            for (const tr of trs) {
              const output = tr.output || tr;
              if (output?.data?.results?.length > 0 || output?.results?.length > 0) {
                searchData = output?.data || output;
              }
              if (typeof output?.data?.content === 'string' && output.data.content.length > 50) {
                searchData = output.data;
              }
              if (typeof output?.content === 'string' && output.content.length > 50) {
                searchData = output;
              }
              if (output?.data?.market || output?.data?.sales || output?.data?.warehouse) financialData = output.data;
            }
          }

          // فحص result مباشرة
          const directData = out?.result?.data;
          if (directData?.market || directData?.sales || directData?.warehouse) financialData = directData;
          if (directData?.results?.length > 0 || typeof directData?.content === 'string') searchData = directData;
          if (directData?.type === 'native_chart' && directData?.chartConfig) nativeChartData = directData.chartConfig;

          // ★ [Fix] Fallback: إذا كان وكيل الباحث ولم يرجع toolResults، استخرج النص المباشر لكلمات الباحث
          if ((agentKey === 'researcher' || agentKey === 'general') && !searchData) {
            const resText = out?.text || out?.result?.summary || out?.output;
            if (resText && typeof resText === 'string' && resText.length > 30) {
              searchData = { content: resText, summary: resText, engine: 'Smart Agent Research' };
            }
          }
        }
      } catch (e) { console.error("[Studio Debug] Extraction error:", e); }

      console.log('[Studio Debug] reportsAgentSummary:', reportsAgentSummary ? `✅ (${reportsAgentSummary.length} chars)` : '❌ none');
      console.log('[Studio Debug] searchData:', searchData ? '✅' : '❌ none');
      console.log('[Studio Debug] financialData:', financialData ? '✅' : '❌ none');

      const accountingData = financialData;
      const inventoryData = financialData?.warehouse;

      // ━━━ دالة تنظيف النص من تسريبات Groq ━━━
      const cleanGroqLeak = (raw: string): string => {
        if (!raw) return '';
        let t = raw;
        // استخرج محتوى <text_report> الفعلي إذا كان موجوداً بمحتوى حقيقي
        const trMatch = t.match(/<text_report>([\s\S]*?)<\/text_report>/i);
        if (trMatch?.[1] && trMatch[1].length > 30) return trMatch[1].trim();
        // إزالة تسريبات XML كاملة (مغلقة وغير مغلقة)
        t = t.replace(/<(function|text_report|deep-research|query_builder|native_chart|get_real_data|smith|delegate_to_agent)[^>]*>[\s\S]*?(<\/\1>|(?=<|$))/gi, '');
        // إزالة أي علامات XML متبقية
        t = t.replace(/<[^>]+>/g, '');
        // إزالة JSON fragments  
        t = t.replace(/\{[^{}]{0,200}\}/g, '');
        // تنظيف علامات التنصيص والمسافات الزائدة
        t = t.replace(/["']/g, ' ').replace(/\s{2,}/g, ' ').trim();
        return t;
      };

      // 2. استخراج النص الملخص من مخرجات أي وكيل
      let aiSummary = '';

      // ★★★ الأولوية الفائقة (Swarm Mode): استخراج تقرير task_decomposer المجمّع الشامل أولاً ★★★
      const decomposerText = (state.agentOutputs as any)?.task_decomposer?.result?.text;
      if (decomposerText && typeof decomposerText === 'string' && decomposerText.length > 50) {
        aiSummary = decomposerText.trim();
      }
      
      // ★ الأولوية الأولى: ابحث في toolResults عن text_report.markdown (المحتوى الحقيقي)
      if (!aiSummary) {
        const reportsToolResults = (state.agentOutputs as any)?.reports?.toolResults || [];
        for (const tr of (Array.isArray(reportsToolResults) ? reportsToolResults : [])) {
          const out = tr?.output || {};
          // text_report يُخرج { markdown, type: 'native_report' }
          if (out?.type === 'native_report' && typeof out?.markdown === 'string' && out.markdown.length > 100) {
            // فلتر الحروف الصينية/اليابانية (هلوسة Groq)
            const hasCJK = /[\u4e00-\u9fff\u3040-\u309f\u30a0-\u30ff]/.test(out.markdown);
            if (!hasCJK) { aiSummary = out.markdown; break; }
          }
        }
      }
      
      // ★ إذا لم نجد من toolResults، حاول من result.summary
      if (!aiSummary) {
        const reportsResult = (state.agentOutputs as any)?.reports?.result;
        if (reportsResult?.summary && typeof reportsResult.summary === 'string') {
          const repText = reportsResult.summary.trim();
          const isDelgOrErr = /تم توجيه|تم تفويض|إلى الوكيل|self.delegation|exhausted|delegate_to_agent|تمت المعالجة بنجاح/i.test(repText);
          const hasCJK = /[\u4e00-\u9fff\u3040-\u309f\u30a0-\u30ff]/.test(repText);
          if (!isDelgOrErr && !hasCJK && repText.length > 100) {
            aiSummary = repText;
          }
        }
      }

      // ثالثاً: ابحث في بقية toolResults إذا لم يتم استخراج aiSummary بعد
      if (!aiSummary) {
        for (const [agentName, agentData] of Object.entries(state.agentOutputs || {}) as [string, any][]) {
          if (agentName === 'notifications' || agentName === 'task_decomposer') continue;
          const trs = agentData?.toolResults || [];
          for (const tr of (Array.isArray(trs) ? trs : [])) {
            const out = tr?.output || {};
            // تجاهل native_chart — رسالته "تم إنشاء رسم بياني" ليست محتوى تقرير
            if (out?.type === 'native_chart' || out?.chartConfig) continue;
            // تجاهل المحتوى الصيني/الياباني (هلوسة Groq)
            const hasCJK = /[\u4e00-\u9fff\u3040-\u309f]/.test(String(out?.markdown || out?.summary || out?.message || ''));
            if (hasCJK) continue;
            const candidate = out?.markdown || out?.summary || out?.report || out?.output || out?.text;
            if (typeof candidate === 'string' && cleanGroqLeak(candidate).length > 40) {
              aiSummary = cleanGroqLeak(candidate);
              break;
            }
            if (out?.results && Array.isArray(out.results) && out.results.length > 0) {
              const summaryFromSearch = out.results.slice(0, 5).map((r: any) => `• ${r.title}: ${r.snippet || r.content || ''}`).join('\n');
              if (summaryFromSearch.length > 40) { aiSummary = summaryFromSearch; break; }
            }
          }
          if (aiSummary) break;
        }
      }


      // ثانياً: إذا لم نجد في toolResults، ابحث في result النصي
      if (!aiSummary) {
        for (const [agentName, agentData] of Object.entries(state.agentOutputs || {}) as [string, any][]) {
          if (agentName === 'notifications') continue;
          const resObj = agentData?.result;
          const rawText = typeof resObj === 'string' ? resObj
            : typeof resObj?.summary === 'string' ? resObj.summary
              : typeof resObj?.text === 'string' ? resObj.text
                : null;
          if (rawText) {
            // لوكيل reports: قبول النص مباشرة بدون cleanGroqLeak إذا لم يحتوي على XML
            const hasXMLLeaks = /<(function|text_report|delegate_to_agent|deep-research)[^>]*>/i.test(rawText);
            const processedText = hasXMLLeaks ? cleanGroqLeak(rawText) : rawText.trim();
            if (processedText.length > 20) { aiSummary = processedText; break; }
          }
        }
      }

      // ثالثاً: صمام أمان - SMITH toolResults
      if (!aiSummary) {
        try {
          const smithOutput = (state.agentOutputs as any)?.smith;
          const trs = smithOutput?.toolResults || [];
          if (Array.isArray(trs) && trs.length > 0) {
            const lastTr = trs[trs.length - 1];
            const output = lastTr.output || lastTr;
            const fallbackText = typeof output === 'string'
              ? output
              : (output?.output || output?.report || output?.message || JSON.stringify(output));
            if (fallbackText?.trim()) {
              aiSummary = cleanGroqLeak(fallbackText);
            }
          }
        } catch (e) { /* non-blocking */ }
      }

      let finalMsgType = 'text';
      let finalMsgOutput: any = null;
      let smithToolResults: any[] = [];
      let smithImages: string[] = [];


      const hasSearchResults = searchData && (searchData.results?.length > 0 || typeof searchData.content === 'string');
      // aiSummary يُعتبر تقريراً كافياً إذا كان أطول من 300 حرف
      const hasFallbackReport = wantsReport && aiSummary && aiSummary.length > 300;

      if (reportsAgentSummary && wantsReport) {
        // ★ أعلى أولوية: وكيل التقارير أنجز تقريراً كاملاً → حوّله مباشرة إلى DocOutput
        const reportTitle = input.length > 60 ? input.substring(0, 60) + '...' : input;
        const reportSections = [{ heading: 'التقرير الشامل', content: reportsAgentSummary }];
        finalMsgType = 'doc';
        finalMsgOutput = {
          title: reportTitle,
          date: new Date().toLocaleDateString('ar-EG'),
          author: 'Zoon Strategic Reports Agent',
          sections: reportSections
        };
        setOutput({ type: 'doc', data: finalMsgOutput });
      } else if (hasFallbackReport && !hasSearchResults) {
        // ★★ fallback: استخدام aiSummary كمحتوى للتقرير إذا لم يكن هناك مصدر أفضل
        const reportTitle = input.length > 60 ? input.substring(0, 60) + '...' : input;
        finalMsgType = 'doc';
        finalMsgOutput = {
          title: reportTitle,
          date: new Date().toLocaleDateString('ar-EG'),
          author: 'Zoon AI Agent',
          sections: [{ heading: 'التقرير والتحليل', content: aiSummary }]
        };
        setOutput({ type: 'doc', data: finalMsgOutput });
      } else if (hasSearchResults && !wantsReport) {
        // ◀ عرض بطاقات البحث العادية فقط إذا لم يطلب تقريراً (فقط لو كان هناك مصفوفة results)
        finalMsgType = "search";
        finalMsgOutput = { engine: searchData.engine || 'SearXNG', results: searchData.results?.slice(0, 10) || [] };
        // fallback للنص العادي
        if (!searchData.results) {
          finalMsgType = "text";
          finalMsgOutput = searchData.content;
        }
        setOutput({
          type: finalMsgType as any,
          data: finalMsgOutput,
          text: aiSummary
        });
      } else if (hasSearchResults && wantsReport) {
        // ◀ طلب تقرير + عندنا نتائج بحث أو تقرير عميق → حوّل النتائج إلى DocOutput
        let reportSections = [];

        if (searchData.results?.length > 0) {
          reportSections = searchData.results.slice(0, 8).map((r: any, i: number) => ({
            heading: r.title || `نتيجة ${i + 1}`,
            content: r.snippet || r.content || r.url || 'لا يوجد ملخص.'
          }));
          reportSections.push({
            heading: 'المصادر والمراجع',
            content: searchData.results.slice(0, 8).map((r: any) => `• ${r.url || r.link || ''}`).join('\n')
          });
        } else if (searchData.content) {
          reportSections = [
            { heading: 'نتائج البحث والتحليل العميق', content: searchData.content }
          ];
          if (searchData.sources?.length > 0) {
            reportSections.push({
              heading: 'المصادر والمراجع',
              content: searchData.sources.map((url: string) => `• ${url}`).join('\n')
            });
          }
        }

        const reportTitle = input.length > 60 ? input.substring(0, 60) + '...' : input;
        finalMsgType = 'doc';
        finalMsgOutput = {
          title: reportTitle,
          date: new Date().toLocaleDateString('ar-EG'),
          author: 'Zoon AI Research Agent',
          sections: reportSections
        };
        setOutput({ type: 'doc', data: finalMsgOutput });
      } else if (nativeChartData) {
        // ★ تحويل chartConfig لصيغة ChartOutput
        const chartItems = Array.isArray(nativeChartData.data)
          ? nativeChartData.data.map((row: any, i: number) => ({
            label: String(row[nativeChartData.xKey] || row.label || row.name || `#${i + 1}`),
            value: Number(row[nativeChartData.yKey] || row.value || 0),
            color: (nativeChartData.colors || [])[i % (nativeChartData.colors?.length || 1)] || C.accent
          }))
          : [];
        finalMsgType = 'chart';
        finalMsgOutput = {
          title: nativeChartData.title || 'رسم بياني',
          items: chartItems
        };
        setOutput({
          type: 'chart',
          data: finalMsgOutput,
          text: aiSummary
        });
      } else if (accountingData || inventoryData) {
        const salesValue = accountingData?.sales?.totalAmount || accountingData?.totalSell || 0;
        const purchasesValue = accountingData?.warehouse?.totalInvoicesValue || accountingData?.totalBuy || 0;
        const productsCount = inventoryData?.count || inventoryData?.productCount || 0;

        if (input.includes("chart") || input.includes("رسم") || input.includes("مخطط") || input.includes("بيان")) {
          finalMsgType = "chart";
          finalMsgOutput = {
            title: "تحليل البيانات المستخرجة من قاعدة البيانات",
            items: [
              { label: "إجمالي المبيعات", value: salesValue, color: C.accent },
              { label: "المشتريات (مستودع)", value: purchasesValue, color: C.warn },
              { label: "المنتجات المسجلة", value: productsCount, color: C.accent2 }
            ]
          };
          setOutput({
            type: "chart",
            data: finalMsgOutput,
            text: aiSummary
          });
        } else {
          finalMsgType = "table";
          finalMsgOutput = {
            title: "النتائج المالية والمخزون الحقيقي",
            headers: ["المؤشر", "القيمة", "الحالة"],
            rows: [
              ["إجمالي المبيعات الحالية", `${salesValue.toLocaleString()} ر.س`, "✅"],
              ["إجمالي فواتير المستودع", `${purchasesValue.toLocaleString()} ر.س`, "📦"],
              ["عدد العمليات/المنتجات", `${productsCount || accountingData?.sales?.count || 0}`, "📊"]
            ]
          };
          setOutput({
            type: "table",
            data: finalMsgOutput,
            text: aiSummary
          });
        }
      } else {
        // ═══ استخراج نتائج أدوات SMITH الحقيقية إن وجدت ═══
        let smithFinalText = '';

        // استخراج الصور من حالة الوكيل الأساسي إذا كانت متوفرة
        if (state.images && Array.isArray(state.images)) {
          smithImages.push(...state.images);
        }

        try {
          const allOutputs = state.agentOutputs || {};
          let allToolResults: any[] = [];
          for (const agentId of Object.keys(allOutputs)) {
            const output = allOutputs[agentId];
            if (output?.toolResults && Array.isArray(output.toolResults)) {
              allToolResults.push(...output.toolResults);
            }
          }

          if (allToolResults.length > 0) {
            smithToolResults = allToolResults;
            console.log('[Studio] 🧠 Tool results found:', smithToolResults.length);

            // استخلاص الصور من كافة مخرجات الأدوات دون استثناء
            for (const tr of smithToolResults) {
              const out = tr.output || {};
              if (out.images && Array.isArray(out.images)) {
                smithImages.push(...out.images);
              }
              if (out.testOutput && typeof out.testOutput === 'object' && out.testOutput.images) {
                smithImages.push(...out.testOutput.images);
              }
            }

            // [Fix-RawJSON] استخراج النص من أداة تحليلية (استثناء get_real_data فقط والإبقاء على create_or_modify_tool)
            // للمنع من عرض JSON الخام من بيانات الجداول كنص في الواجهة
            const analysisTool = [...smithToolResults].reverse().find(tr => {
              const name = (tr.toolName || '').toLowerCase();
              if (name === 'get_real_data') return false;
              const out = tr.output;
              // نريد مخرجاً نصياً حقيقياً (string أو object يحتوي output/report/message)
              const text = typeof out === 'string' ? out
                : (out?.output || out?.report || out?.message || out?.result || '');
              return typeof text === 'string' && text.trim().length > 30;
            });

            if (analysisTool) {
              const out = analysisTool.output;
              smithFinalText = typeof out === 'string' ? out
                : (out?.output || out?.report || out?.message || out?.result || '');
            }
          }
        } catch (e) { /* non-blocking */ }

        // إعطاء الأولوية للنص من أداة التحليل على حساب aiSummary العام
        // استخدام cleanGroqLeak المركزية للتنظيف
        const finalText = cleanGroqLeak(smithFinalText || aiSummary || '') || 'تمت المعالجة بنجاح.';

        finalMsgType = 'text';
        finalMsgOutput = smithToolResults.length > 0 ? smithToolResults : undefined;

        setOutput({
          type: 'text',
          text: finalText,
          smithToolResults: smithToolResults.length > 0 ? smithToolResults : undefined,
          images: smithImages.length > 0 ? smithImages : undefined
        });

        // إذا كان الطلب يتطلب تقريراً → تحويل لـ doc بدلاً من text (حد أدنى 30 حرفاً)
        if (/تقرير|تحليل|swot|pdf/i.test(input) && finalText.length > 30) {
          // استخراج عنوان التقرير من input المستخدم
          const reportTitle = input.length > 60 ? input.substring(0, 60) + '...' : input;
          finalMsgType = 'doc';
          finalMsgOutput = {
            title: reportTitle,
            date: new Date().toLocaleDateString('ar-EG'),
            author: 'Zoon AI Agent',
            sections: [
              { heading: 'النتائج والتحليل', content: finalText }
            ]
          };
          setOutput({ type: 'doc', data: finalMsgOutput });
        }
      } // end else (no accountingData/inventoryData)

      // إضافة إجابة المساعد إلى المحادثة التراكمية
      setSessionMessages(prev => [...prev, {
        role: 'assistant',
        content: (typeof finalMsgOutput === 'string' ? finalMsgOutput : null) || aiSummary || 'تمت المعالجة بنجاح.',
        type: finalMsgType,
        output: finalMsgOutput,
        smithToolResults: finalMsgType === 'text' ? smithToolResults : undefined,
        images: smithImages
      }]);

      setHistory(h => [{ id: Date.now(), query: input, time: new Date().toLocaleTimeString("ar-EG") }, ...h]);

    } catch (error: any) {
      addMsg("orchestrator", "error", "فشل تنفيذ السرب: " + error.message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="flex flex-col h-[800px] rounded-3xl overflow-hidden border shadow-2xl transition-all duration-500"
      style={{ background: C.bg, borderColor: C.border }}>

      {/* HEADER */}
      <div className="flex items-center justify-between px-6 py-4 border-b backdrop-blur-md sticky top-0 z-50"
        style={{ background: `${C.surface}CC`, borderColor: C.border }}>
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-black shadow-lg"
            style={{ background: `linear-gradient(135deg, ${C.accent}, ${C.accent2})` }}>Z</div>
          <div>
            <h1 className="text-sm font-bold tracking-tight" style={{ color: C.text }}>Zoon Artifact Studio</h1>
            <p className="text-[9px] uppercase tracking-widest opacity-50" style={{ color: C.sub }}>Autonomous Intelligence Core</p>
          </div>
        </div>

        <div className="flex bg-black/30 p-1 rounded-lg border" style={{ borderColor: C.border }}>
          {['studio', 'observability', 'smith'].map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`px-4 py-1.5 rounded-md text-[10px] font-bold transition-all ${activeTab === tab ? 'bg-indigo-600 text-white shadow-lg' : 'text-gray-500 hover:text-gray-300'}`}>
              {tab === 'studio' ? '🎨 STUDIO' : tab === 'observability' ? '🔍 OBSERVABILITY' : '🧠 SMITH MONITOR'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          {/* زر جلسة جديدة فخم */}
          <button onClick={handleNewSession}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[10px] font-black transition-all border active:scale-95 hover:bg-emerald-500/10 hover:border-emerald-500 hover:text-emerald-400"
            style={{ borderColor: `${C.accent}30`, color: C.accent, background: `${C.accent}05` }}
            title="بدء جلسة جديدة كلياً وتفريغ السياق">
            <FiPlus className="text-xs" /> شات جديد
          </button>

          <div className={`px-3 py-1.5 rounded-full text-[9px] font-black border transition-all ${running ? 'animate-pulse' : ''}`}
            style={{ background: running ? `${C.warn}15` : `${C.accent}15`, color: running ? C.warn : C.accent, borderColor: running ? `${C.warn}40` : `${C.accent}40` }}>
            {running ? '● SYSTEM BUSY' : '● IDLE READY'}
          </div>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* SIDEBAR */}
        <div className="w-80 border-r flex flex-col bg-black/20" style={{ borderColor: C.border }}>
          <div className="p-4 border-b text-[10px] font-black tracking-widest opacity-40 uppercase" style={{ color: C.sub }}>Swarm Execution</div>
          <div ref={pipeRef} className="flex-1 overflow-y-auto p-4 custom-scrollbar">
            {/* ★ Live Execution Trace — يظهر عند بدء تنفيذ السرب تلقائياً */}
            {studioSessionId && (
              <LiveExecutionTrace
                sessionId={studioSessionId}
                collapsed={false}
              />
            )}

            {pipeline.length === 0 ? (
              <div className="space-y-4 opacity-30 grayscale mt-3">
                {AGENTS.map(a => (
                  <div key={a.id} className="p-3 border rounded-xl flex items-center gap-3" style={{ borderColor: C.border }}>
                    <div className="text-lg">{a.icon}</div>
                    <div className="text-[10px] font-bold">{a.label}</div>
                  </div>
                ))}
              </div>
            ) : (
              pipeline.map((item, index) => {
                // [Fix-React-Child] نسترد agent من AGENTS بالـ id لضمان أن icon دائماً عنصر JSX حقيقي
                const resolvedAgent = AGENTS.find(a => a.id === (item.agentId || item.agent?.id)) || AGENTS[0];
                return <AgentBubble key={`${item.id}-${index}`} agent={resolvedAgent} status={item.status} message={item.message} delay={item.delay} />;
              })
            )}
          </div>

          {history.length > 0 && (
            <div className="border-t max-h-48 overflow-y-auto p-2" style={{ borderColor: C.border }}>
              <div className="flex items-center justify-between px-2 py-1">
                <div className="text-[9px] font-bold opacity-40 uppercase" style={{ color: C.sub }}>Recent History</div>
                <button onClick={handleNewSession}
                  className="text-[9px] font-bold text-gray-500 hover:text-emerald-400 flex items-center gap-1 transition-colors active:scale-95"
                  title="شات جديد">
                  <FiPlus /> شات جديد
                </button>
              </div>
              {history.map(h => (
                <div key={h.id} onClick={() => setInput(h.query)} className="p-2 hover:bg-white/5 rounded-lg cursor-pointer flex justify-between items-center group">
                  <span className="text-[10px] truncate max-w-[150px]" style={{ color: C.sub }}>{h.query}</span>
                  <span className="text-[8px] opacity-0 group-hover:opacity-40">{h.time}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* MAIN CANVAS */}
        <div className="flex-1 flex flex-col relative overflow-hidden bg-black/40">
          <div className="flex-1 overflow-y-auto">
            {activeTab === 'studio' ? (
              sessionMessages.length > 0 ? (
                <div className="p-6 space-y-6 max-h-[620px] overflow-y-auto custom-scrollbar flex flex-col gap-6" dir="rtl">
                  {sessionMessages.map((msg, idx) => (
                    <div key={idx}
                      className={`flex flex-col gap-3 p-5 rounded-3xl border transition-all ${msg.role === 'user'
                        ? 'bg-white/5 border-white/10 mr-auto max-w-[80%]'
                        : 'bg-black/40 border-white/5 ml-auto w-full animate-in fade-in slide-in-from-bottom-2 duration-300'
                        }`}>

                      {/* رأس رسالة المستخدم / المساعد */}
                      <div className="flex items-center gap-2 border-b pb-2 border-white/5 text-[9px] font-black uppercase tracking-wider">
                        {msg.role === 'user' ? (
                          <span style={{ color: C.accent2 }}>👤 المستخدم</span>
                        ) : (
                          <span style={{ color: C.accent }}>🤖 وكيل Zoon Swarm</span>
                        )}
                      </div>

                      {/* محتوى الرسالة */}
                      {msg.role === 'user' ? (
                        <div className="text-sm font-bold leading-relaxed text-right block w-full" style={{ color: C.text }}>{msg.content}</div>
                      ) : (
                        <div className="space-y-4">
                          {/* عرض المخرج البرمجي/الهيكلي المناسب */}
                          {msg.type === 'doc' && <DocOutput data={msg.output} />}
                          {msg.type === 'chart' && <ChartOutput data={msg.output} />}
                          {msg.type === 'table' && <TableOutput data={msg.output} />}
                          {msg.type === 'search' && <SearchGrid data={msg.output} />}
                          {msg.type === 'text' && <TextOutput text={msg.content} />}

                          {/* عرض الساندبوكس لوكيل SMITH إن وجد */}
                          {msg.type === 'text' && msg.smithToolResults && (
                            <SandboxConsole toolResults={msg.smithToolResults} />
                          )}

                          {/* 📊 الرسوم البيانية المولدة */}
                          {msg.images && msg.images.length > 0 && (
                            <div className="mt-4 space-y-3 animate-in fade-in slide-in-from-bottom-4 duration-500">
                              <div className="flex items-center gap-2">
                                <span className="text-[9px] font-bold uppercase tracking-wider"
                                  style={{ color: C.accent3 }}>
                                  📊 الرسوم البيانية المولدة
                                </span>
                              </div>
                              <div className="grid grid-cols-1 gap-4">
                                {msg.images.map((imgSrc: string, i: number) => (
                                  <div key={i} className="rounded-xl overflow-hidden border p-3 bg-black/50"
                                    style={{ borderColor: C.border }}>
                                    <img
                                      src={imgSrc.startsWith('data:') ? imgSrc : `data:image/png;base64,${imgSrc}`}
                                      alt={`Chart ${i + 1}`}
                                      className="max-w-full h-auto rounded-lg max-h-[400px] object-contain mx-auto block transition-transform duration-300 hover:scale-[1.02]"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* عرض الخلاصة التحليلية النصية المرافقة للـ charts أو الجداول */}
                          {msg.type !== 'text' && msg.content && (
                            <div className="p-5 rounded-2xl border" style={{ background: `${C.accent}08`, borderColor: `${C.accent}25` }}>
                              <div className="flex items-center gap-2 mb-3">
                                <div className="w-1.5 h-1.5 rounded-full shadow-[0_0_8px_rgba(99,102,241,0.5)]" style={{ background: C.accent }} />
                                <span className="text-[10px] font-black uppercase tracking-widest" style={{ color: C.accent }}>AI Analysis Summary</span>
                              </div>
                              <div className="text-sm leading-relaxed whitespace-pre-wrap font-medium text-right" style={{ color: C.text }}>
                                {msg.content}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center opacity-20">
                  <FiCommand className="text-6xl mb-4" />
                  <p className="text-sm font-bold">READY FOR COMMAND</p>
                </div>
              )
            ) : activeTab === 'smith' ? (
              <SmithMonitor />
            ) : (
              <div className="p-6 space-y-3">
                <h3 className="text-xs font-black mb-4 flex items-center gap-2" style={{ color: C.sub }}>
                  <FiActivity className="text-indigo-500" /> LIVE AGENT-TO-AGENT TRACE
                </h3>
                {swarmLog.map(log => (
                  <div key={log.id} className="p-3 rounded-xl border flex flex-col gap-1 bg-white/5" style={{ borderColor: C.border }}>
                    <div className="flex items-center gap-2 text-[10px]">
                      <span className="font-bold text-indigo-400">{log.from}</span>
                      <span className="opacity-30">→</span>
                      <span className="font-bold text-emerald-400">{log.to}</span>
                      <span className="ml-auto opacity-40">{log.time}</span>
                    </div>
                    <div className="text-[11px] opacity-70 italic">[{log.type}] {log.content}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* INPUT AREA */}
          <div className="p-4 border-t bg-black/60 backdrop-blur-xl flex flex-col gap-3" style={{ borderColor: C.border }}>
            {/* Search Engine Mode Selector */}
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[10px] font-bold opacity-60 flex items-center gap-1" style={{ color: C.text }}>
                <FiSearch /> محرك البحث:
              </span>
              <button
                onClick={() => setSearchEngine('auto')}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all flex items-center gap-1 ${
                  searchEngine === 'auto'
                    ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/50 shadow-sm'
                    : 'bg-white/5 opacity-60 hover:opacity-100'
                }`} style={{ borderColor: searchEngine === 'auto' ? '#6366f1' : C.border }}>
                🌐 تلقائي (Tavily + SearXNG)
              </button>
              <button
                onClick={() => setSearchEngine('tavily')}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all flex items-center gap-1 ${
                  searchEngine === 'tavily'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-sm'
                    : 'bg-white/5 opacity-60 hover:opacity-100'
                }`} style={{ borderColor: searchEngine === 'tavily' ? '#10b981' : C.border }}>
                ⚡ Tavily AI Search (مستحسن)
              </button>
              <button
                onClick={() => setSearchEngine('searxng')}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all flex items-center gap-1 ${
                  searchEngine === 'searxng'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm'
                    : 'bg-white/5 opacity-60 hover:opacity-100'
                }`} style={{ borderColor: searchEngine === 'searxng' ? '#f59e0b' : C.border }}>
                🔍 SearXNG (محلي)
              </button>
            </div>

            <div className="relative group">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), runPipeline())}
                placeholder="Ask Zoon Swarm to build anything... (e.g., 'تقرير المخزون اليومي')"
                className="w-full bg-white/5 border-2 rounded-2xl p-4 pr-16 text-sm outline-none transition-all resize-none h-24"
                style={{ borderColor: C.border, color: C.text }}
              />
              <button
                onClick={runPipeline}
                disabled={running || !input.trim()}
                className="absolute right-3 bottom-3 w-12 h-12 rounded-xl flex items-center justify-center text-xl shadow-xl transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: running ? C.border : `linear-gradient(135deg, ${C.accent}, ${C.accent2})`, color: '#000' }}>
                {running ? <FiClock className="animate-spin" /> : <FiZap />}
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL - STATUS */}
        <div className="w-56 border-l p-4 flex flex-col gap-6 bg-black/20" style={{ borderColor: C.border }}>
          <div>
            <div className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-3">Capabilities</div>
            <div className="space-y-2">
              {OUTPUT_TYPES.map(t => (
                <div key={t.id} className="flex items-center gap-2 text-[10px] p-2 rounded-lg bg-white/5 border" style={{ borderColor: C.border }}>
                  <span>{t.icon}</span>
                  <span className="font-bold">{t.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-3">Swarm Status</div>
            <div className="space-y-3">
              {AGENTS.map((a, i) => (
                <div key={a.id} className="flex items-center gap-2">
                  <div className={`w-1.5 h-1.5 rounded-full ${running ? 'animate-pulse' : ''}`}
                    style={{ background: running ? a.color : C.muted, animationDelay: `${i * 0.2}s` }} />
                  <span className="text-[10px] font-bold opacity-70" style={{ color: C.text }}>{a.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-auto">
            <div className="p-3 rounded-xl border border-dashed flex flex-col gap-2" style={{ borderColor: `${C.accent}20` }}>
              <div className="flex items-center gap-2 text-[9px] font-bold" style={{ color: C.accent }}>
                <FiCpu /> LAYER 4 STATUS
              </div>
              <div className="text-[11px] font-black tracking-tighter" style={{ color: C.text }}>ACTIVE REASONING</div>
            </div>
          </div>
        </div>
      </div>

      <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar { width: 3px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #1A2530; border-radius: 10px; }
      `}</style>
    </div>
  );
}

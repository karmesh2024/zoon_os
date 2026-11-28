"use client";

import React, { useState, useMemo } from 'react';
import {
  Bot, Sparkles, CheckCircle2, AlertTriangle, Send, Loader2,
  ShieldCheck, Zap, Wrench, Tag, Sliders, Play, ArrowRight,
  ChevronRight, Lock, Info, Settings2
} from 'lucide-react';
import { toast } from 'sonner';
import type { AgentRole } from '@/core/swarm/universal-agent-roles';
import { ROLE_TOOL_MATRIX, getAllowedToolsForRole, getAllRolesForUI } from '@/core/swarm/role-tool-matrix';

// ── أنواع البيانات ──────────────────────────────────────────────
interface GeneratedAgent {
  agent_key: string;
  display_name: string;
  description: string;
  role: string;
  maturity_level: number;
  status: string;
  avatar_emoji: string;
  agent_color: string;
  category: string;
  routing_keywords: string[];
  routing_threshold: number;
  allowed_tools: string[];
  forbidden_tools: string[];
  default_model: string;
  max_steps: number;
  show_in_store: boolean;
  sop?: string;
  requires_approval?: boolean;
  enforcement_log?: {
    toolsRemovedByRole: string[];
    toolsRemovedByUser: string[];
    thresholdAdjusted: boolean;
    originalThreshold: number;
    enforcedThreshold: number;
  };
}

// ── الأنماط المسبقة ─────────────────────────────────────────────
const PRESET_PROMPTS: { role: AgentRole; text: string }[] = [
  { role: 'data_fetcher', text: 'وكيل متابعة الديون المتأخرة للعملاء وتصنيف المستحقات المالية' },
  { role: 'synthesizer',  text: 'وكيل تقارير الأرباح والخسائر وحسابات الفواتير الشهرية' },
  { role: 'researcher',   text: 'وكيل بحث أسعار السوق ومتابعة المنافسين وتحليل الاتجاهات' },
  { role: 'executor',     text: 'وكيل تصدير تقارير العمليات اليومية إلى ملفات Excel وPDF' },
];

// ── ألوان الأدوار ───────────────────────────────────────────────
const ROLE_COLORS: Record<string, string> = {
  data_fetcher: 'from-blue-600/20 to-blue-900/10 border-blue-500/30 text-blue-300',
  synthesizer:  'from-purple-600/20 to-purple-900/10 border-purple-500/30 text-purple-300',
  researcher:   'from-green-600/20 to-green-900/10 border-green-500/30 text-green-300',
  executor:     'from-orange-600/20 to-orange-900/10 border-orange-500/30 text-orange-300',
  guardian:     'from-red-600/20 to-red-900/10 border-red-500/30 text-red-300',
  system:       'from-slate-600/20 to-slate-900/10 border-slate-500/30 text-slate-300',
  general:      'from-indigo-600/20 to-indigo-900/10 border-indigo-500/30 text-indigo-300',
  restricted:   'from-rose-600/20 to-rose-900/10 border-rose-500/30 text-rose-300',
  smith:        'from-yellow-600/20 to-yellow-900/10 border-yellow-500/30 text-yellow-300',
};

// ── المكون الرئيسي ──────────────────────────────────────────────
import { AgentBuilderWizardModal } from './AgentBuilderWizardModal';

export function AgentBuilderChat() {
  // ── Modal Open State ─────────────────────────────────────────
  const [isWizardOpen, setIsWizardOpen] = useState(false);

  // ── Step State ─────────────────────────────────────────────
  const [step, setStep] = useState<1 | 2>(1);

  // ── Step 1: Form State ─────────────────────────────────────
  const [selectedRole, setSelectedRole] = useState<AgentRole | null>(null);
  const [selectedTools, setSelectedTools] = useState<string[]>([]);
  const [description, setDescription] = useState('');

  // ── Step 2: Generation State ───────────────────────────────
  const [loading, setLoading] = useState(false);
  const [agent, setAgent] = useState<GeneratedAgent | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [testResponse, setTestResponse] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  // ── Computed ───────────────────────────────────────────────
  const allRoles = useMemo(() => getAllRolesForUI(), []);
  const availableTools = useMemo(
    () => selectedRole ? getAllowedToolsForRole(selectedRole) : [],
    [selectedRole]
  );
  const boundary = useMemo(
    () => selectedRole ? ROLE_TOOL_MATRIX[selectedRole] : null,
    [selectedRole]
  );

  // ── Handlers ───────────────────────────────────────────────
  const handleRoleSelect = (role: AgentRole) => {
    setSelectedRole(role);
    setSelectedTools([]);  // إعادة تعيين الأدوات عند تغيير الدور
  };

  const toggleTool = (toolId: string) => {
    setSelectedTools(prev =>
      prev.includes(toolId) ? prev.filter(t => t !== toolId) : [...prev, toolId]
    );
  };

  const applyPreset = (preset: typeof PRESET_PROMPTS[0]) => {
    setSelectedRole(preset.role);
    setSelectedTools([]);
    setDescription(preset.text);
    setStep(1);
  };

  const handleGenerate = async () => {
    if (!selectedRole) { toast.error('اختر الدور الوظيفي أولاً'); return; }
    if (!description.trim() || description.trim().length < 10) {
      toast.error('يرجى كتابة وصف أوضح للوكيل (10 أحرف على الأقل)');
      return;
    }

    setLoading(true);
    setAgent(null);
    setWarnings([]);
    setTestResponse(null);
    setStep(2);

    try {
      const res = await fetch('/api/admin/agent-builder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: description.trim(),
          mode: 'create',
          // ★ الإضافة الجديدة: نمرر قيود الفورم للـ API
          form: {
            role: selectedRole,
            requestedTools: selectedTools,
            description: description.trim(),
          },
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'فشل توليد الوكيل');

      setAgent(data.agent);
      setWarnings(data.warnings || []);
      toast.success(`تم إنشاء وكيل (${data.agent.display_name}) وتطبيق حدود الـ Role!`);
    } catch (err: any) {
      toast.error(err.message || 'حدث خطأ أثناء الاتصال بالـ Builder');
      setStep(1);
    } finally {
      setLoading(false);
    }
  };

  const handleTestAgent = async () => {
    if (!agent) return;
    setTesting(true);
    setTestResponse(null);
    try {
      const res = await fetch(`/api/admin/agents/${agent.agent_key}/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          testMessage: `اختبار تشغيلي لوكيل ${agent.display_name}: هل البيانات متاحة للعمل؟`,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'فشل اختبار الوكيل');
      setTestResponse(data.simulatedResponse || 'تم الاختبار بنجاح.');
      toast.success('اكتمل اختبار الوكيل بنجاح!');
    } catch (err: any) {
      toast.error(err.message || 'فشل إجراء الاختبار');
      setTestResponse(`⚠️ ${err.message}`);
    } finally {
      setTesting(false);
    }
  };

  // ── Render ─────────────────────────────────────────────────
  return (
    <div className="w-full max-w-6xl mx-auto p-4 space-y-6 dir-rtl font-sans text-slate-100">

      {/* ── Header ─────────────────────────────────────────── */}
      <div className="flex items-center justify-between bg-slate-900/90 border border-slate-800 p-5 rounded-2xl backdrop-blur-md shadow-xl">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-pink-600/20 border border-pink-500/30 flex items-center justify-center text-pink-400 shadow-inner">
            <Sparkles className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              مولّد الوكلاء الذكي (AI Agent Builder)
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-pink-500/20 text-pink-300 border border-pink-500/40">Zoon 3.0</span>
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              حدّد الدور والأدوات أولاً — ثم يبني الـ AI الوكيل داخل حدود آمنة مضمونة
            </p>
          </div>
        </div>

        {/* ── Step Indicator & Modal Trigger ───────────────────── */}
        <div className="flex items-center gap-3 text-xs">
          <button
            onClick={() => setIsWizardOpen(true)}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white font-bold flex items-center gap-2 shadow-lg shadow-pink-600/30 transition-all hover:scale-105"
          >
            <Sparkles className="w-4 h-4" />
            <span>✨ فتح معالج البناء التفاعلي بـ 6 خطوات (Wizard Modal)</span>
          </button>

          <div className="flex items-center gap-2 border-r border-slate-800 pr-3">
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-all ${step === 1 ? 'bg-pink-600/20 border-pink-500/40 text-pink-300' : 'bg-slate-800 border-slate-700 text-slate-400'}`}>
              <Settings2 className="w-3.5 h-3.5" />
              <span>1. تحديد الحدود</span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-all ${step === 2 ? 'bg-pink-600/20 border-pink-500/40 text-pink-300' : 'bg-slate-800 border-slate-700 text-slate-400'}`}>
              <Bot className="w-3.5 h-3.5" />
              <span>2. التوليد</span>
            </div>
          </div>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════
          STEP 1: الفورم المهيكل
      ════════════════════════════════════════════════════════ */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-in fade-in duration-300">

          {/* ── Right: Role Selector + Tool Selector ────── */}
          <div className="lg:col-span-5 space-y-5">

            {/* اختيار الدور */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
              <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                <Zap className="w-4 h-4 text-pink-400" />
                الخطوة 1: حدّد الدور الوظيفي
              </h2>
              <div className="grid grid-cols-1 gap-2">
                {allRoles.map(({ role, label, icon }) => {
                  const colorClass = ROLE_COLORS[role] || ROLE_COLORS.general;
                  const isSelected = selectedRole === role;
                  const boundary = ROLE_TOOL_MATRIX[role];
                  return (
                    <button
                      key={role}
                      onClick={() => handleRoleSelect(role)}
                      className={`text-right flex items-center justify-between gap-3 p-3 rounded-xl border transition-all ${
                        isSelected
                          ? `bg-gradient-to-r ${colorClass} ring-1 ring-white/10`
                          : 'bg-slate-950/60 border-slate-800/60 hover:border-slate-700 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-lg">{icon}</span>
                        <div className="text-xs">
                          <p className={`font-semibold ${isSelected ? '' : 'text-slate-300'}`}>{label}</p>
                          <p className="text-slate-500 mt-0.5">
                            {boundary.toolAllowlist.length === 0 ? 'بدون أدوات' : `${boundary.toolAllowlist.length} أداة متاحة`}
                            {boundary.requiresApproval && <span className="text-orange-400 mr-2">• يحتاج موافقة</span>}
                          </p>
                        </div>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-white shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* اختيار الأدوات */}
            {selectedRole && availableTools.length > 0 && (
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4 animate-in fade-in">
                <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-pink-400" />
                  الخطوة 2: اختر الأدوات المطلوبة
                  <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full border border-slate-700">
                    من {availableTools.length} أداة متاحة للدور
                  </span>
                </h2>
                <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-orange-400" />
                  أدوات خارج هذه القائمة محظورة تلقائياً لدور <strong className="text-slate-300">{selectedRole}</strong>
                </p>
                <div className="flex flex-wrap gap-2">
                  {availableTools.map(toolId => {
                    const isSelected = selectedTools.includes(toolId);
                    return (
                      <button
                        key={toolId}
                        onClick={() => toggleTool(toolId)}
                        className={`text-xs px-3 py-1.5 rounded-lg border font-mono transition-all ${
                          isSelected
                            ? 'bg-pink-600/20 border-pink-500/50 text-pink-300'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-600'
                        }`}
                      >
                        {isSelected ? '✓ ' : '+ '}{toolId}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* role محظور من الأدوات */}
            {selectedRole && availableTools.length === 0 && (
              <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 text-xs text-rose-300 flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">وكيل محظور الأدوات (Fail-Closed)</p>
                  <p className="text-rose-400/80 mt-1">هذا الدور لا يملك أدوات ابتداءً وفق سياسة الأمان. يُطبّق موافقة إجبارية على كل إخراج.</p>
                </div>
              </div>
            )}
          </div>

          {/* ── Left: Description + Presets + Generate ── */}
          <div className="lg:col-span-7 space-y-5">

            {/* وصف الوكيل */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
              <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                <Bot className="w-4 h-4 text-pink-400" />
                الخطوة 3: صف الوكيل بلغتك
              </h2>

              {/* ملاحظة Approval */}
              {boundary?.requiresApproval && (
                <div className="bg-orange-500/10 border border-orange-500/30 rounded-xl p-3 text-[11px] text-orange-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>هذا الدور يستلزم <strong>موافقة بشرية</strong> على كل إخراج — سيُطبَّق تلقائياً.</span>
                </div>
              )}

              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  selectedRole
                    ? `صف مهمة الوكيل بوضوح — سيتقيد الـ AI بدور ${selectedRole} والأدوات التي اخترتها فقط...`
                    : 'اختر الدور أولاً ثم صف مهمة الوكيل...'
                }
                rows={6}
                disabled={!selectedRole}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-pink-500 focus:ring-1 focus:ring-pink-500 transition-all resize-none disabled:opacity-50 disabled:cursor-not-allowed"
              />

              {/* ملخص ما سيُمرَّر للـ AI */}
              {selectedRole && (
                <div className="bg-slate-950/80 border border-slate-800/60 rounded-xl p-3.5 text-[11px] space-y-1.5">
                  <p className="text-slate-400 font-semibold mb-2 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-pink-400" />
                    ملخص الحدود المفروضة على الـ AI:
                  </p>
                  <div className="flex items-center gap-2 text-slate-500">
                    <span className="w-2 h-2 rounded-full bg-pink-500 shrink-0" />
                    <span>الدور:</span>
                    <span className="text-slate-300 font-semibold">{ROLE_TOOL_MATRIX[selectedRole].label}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-500">
                    <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                    <span>الأدوات المطلوبة:</span>
                    <span className="text-slate-300">
                      {selectedTools.length > 0 ? selectedTools.join(', ') : 'لا شيء (نصي فقط)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-500">
                    <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                    <span>Threshold الأدنى:</span>
                    <span className="text-slate-300">{ROLE_TOOL_MATRIX[selectedRole].minRoutingThreshold}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-500">
                    <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                    <span>موافقة إجبارية:</span>
                    <span className={ROLE_TOOL_MATRIX[selectedRole].requiresApproval ? 'text-orange-300 font-semibold' : 'text-green-400'}>
                      {ROLE_TOOL_MATRIX[selectedRole].requiresApproval ? 'نعم ✓' : 'لا'}
                    </span>
                  </div>
                </div>
              )}

              <button
                onClick={handleGenerate}
                disabled={!selectedRole || !description.trim() || loading}
                className="w-full h-11 bg-pink-600 hover:bg-pink-500 text-white font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-pink-600/25 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
                توليد الوكيل داخل الحدود المحددة
              </button>
            </div>

            {/* Preset Prompts */}
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 space-y-2">
              <span className="text-xs text-slate-400 font-semibold">أمثلة سريعة (تحدد الدور والوصف تلقائياً):</span>
              <div className="flex flex-col gap-1.5">
                {PRESET_PROMPTS.map((preset, idx) => (
                  <button
                    key={idx}
                    onClick={() => applyPreset(preset)}
                    className="text-right text-xs bg-slate-950/70 hover:bg-slate-800 text-slate-300 hover:text-white p-2.5 rounded-lg border border-slate-800/60 transition-all flex items-center justify-between group"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-base">{ROLE_TOOL_MATRIX[preset.role].icon}</span>
                      <span className="truncate">{preset.text}</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-pink-400 transition-colors shrink-0 mr-2" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════
          STEP 2: نتيجة التوليد
      ════════════════════════════════════════════════════════ */}
      {step === 2 && (
        <div className="space-y-5 animate-in fade-in duration-300">

          {/* زر الرجوع */}
          <button
            onClick={() => { setStep(1); setAgent(null); setWarnings([]); }}
            className="text-xs text-slate-400 hover:text-pink-400 flex items-center gap-1.5 transition-colors"
          >
            ← العودة للفورم وتعديل الحدود
          </button>

          {/* حالة Loading */}
          {loading && (
            <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-12 text-center flex flex-col items-center justify-center min-h-[400px] text-slate-400 space-y-4">
              <Loader2 className="w-10 h-10 text-pink-400 animate-spin" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-200">الـ AI يبني الوكيل داخل الحدود التي حددتها...</p>
                <p className="text-xs text-slate-500">يتم تطبيق Role Guardrails وEnforcement Layer تلقائياً</p>
              </div>
            </div>
          )}

          {/* بطاقة الوكيل الناتجة */}
          {agent && !loading && (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-3 duration-300">

              {/* Enforcement Log */}
              {agent.enforcement_log && (
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 text-xs space-y-2">
                  <p className="font-semibold text-emerald-300 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4" />
                    تقرير الـ Enforcement — ما تم تطبيقه إجبارياً:
                  </p>
                  {agent.enforcement_log.toolsRemovedByRole.length > 0 && (
                    <p className="text-slate-400">
                      🛡️ أدوات حذفها الـ Matrix لمخالفتها الدور:
                      <span className="text-rose-300 font-mono mr-1">{agent.enforcement_log.toolsRemovedByRole.join(', ')}</span>
                    </p>
                  )}
                  {agent.enforcement_log.thresholdAdjusted && (
                    <p className="text-slate-400">
                      📏 threshold رُفع من
                      <span className="text-orange-300 font-mono mx-1">{agent.enforcement_log.originalThreshold}</span>
                      إلى
                      <span className="text-emerald-300 font-mono mx-1">{agent.enforcement_log.enforcedThreshold}</span>
                    </p>
                  )}
                  {agent.enforcement_log.toolsRemovedByRole.length === 0 && !agent.enforcement_log.thresholdAdjusted && (
                    <p className="text-emerald-400">✅ لا انتهاكات — الـ AI التزم بالحدود المحددة مسبقاً</p>
                  )}
                </div>
              )}

              {/* تحذيرات Guardrails */}
              {warnings.length > 0 && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 text-xs text-amber-300 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 shrink-0 text-amber-400" />
                  <div className="space-y-1">
                    <p className="font-semibold text-amber-200">تنبيهات إضافية (Guardrails Warnings):</p>
                    {warnings.map((w, idx) => <p key={idx}>• {w}</p>)}
                  </div>
                </div>
              )}

              {/* بطاقة الوكيل */}
              <div
                className="bg-slate-900 border rounded-2xl p-6 shadow-2xl relative overflow-hidden space-y-5"
                style={{ borderColor: `${agent.agent_color}40` }}
              >
                <div className="absolute top-0 right-0 left-0 h-1.5" style={{ backgroundColor: agent.agent_color }} />

                <div className="flex items-start justify-between gap-4 pt-1">
                  <div className="flex items-center gap-3.5">
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl border shadow-inner"
                      style={{ backgroundColor: `${agent.agent_color}20`, borderColor: `${agent.agent_color}50` }}
                    >
                      {agent.avatar_emoji}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg font-bold text-white">{agent.display_name}</h3>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                          {agent.agent_key}
                        </span>
                        {agent.requires_approval && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30 flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5" />يحتاج موافقة
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">{agent.description || 'لا يوجد وصف'}</p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0">
                    ● Draft (مستوى {agent.maturity_level})
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs bg-slate-950/60 p-4 rounded-xl border border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-pink-400" />
                    <span className="text-slate-400">الدور:</span>
                    <span className="font-semibold text-slate-200">{agent.role}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-emerald-400" />
                    <span className="text-slate-400">النموذج:</span>
                    <span className="font-mono text-slate-200">{agent.default_model}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-sky-400" />
                    <span className="text-slate-400">الفئة:</span>
                    <span className="font-semibold text-slate-200">{agent.category}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-purple-400" />
                    <span className="text-slate-400">Threshold:</span>
                    <span className="font-semibold text-slate-200">{agent.routing_threshold}</span>
                  </div>
                </div>

                {/* Keywords */}
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-pink-400" />كلمات التوجيه:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {agent.routing_keywords.map((kw, idx) => (
                      <span key={idx} className="text-xs px-2.5 py-1 rounded-lg bg-pink-500/10 text-pink-300 border border-pink-500/20 font-medium">{kw}</span>
                    ))}
                  </div>
                </div>

                {/* Allowed Tools */}
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-emerald-400" />الأدوات المعتمدة (بعد الـ Enforcement):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {agent.allowed_tools.length > 0 ? (
                      agent.allowed_tools.map((t, idx) => (
                        <span key={idx} className="text-xs px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-mono">✓ {t}</span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500">لا توجد أدوات — نصي فقط (وفق حدود الدور)</span>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="pt-2 flex items-center gap-3">
                  <button
                    onClick={handleTestAgent}
                    disabled={testing}
                    className="flex-1 h-10 bg-slate-800 hover:bg-slate-700 text-white font-medium text-xs rounded-xl border border-slate-700 transition-all flex items-center justify-center gap-2"
                  >
                    {testing ? (
                      <><Loader2 className="w-3.5 h-3.5 animate-spin" />جاري الاختبار...</>
                    ) : (
                      <><Play className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />اختبار في الـ Simulation</>
                    )}
                  </button>
                </div>

                {/* Test Output */}
                {testResponse && (
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs space-y-2 animate-in fade-in">
                    <div className="flex items-center justify-between text-slate-400 font-semibold border-b border-slate-800 pb-2">
                      <span className="flex items-center gap-1.5 text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />نتيجة الاختبار:
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">Mode: Sandbox</span>
                    </div>
                    <p className="text-slate-300 leading-relaxed font-mono whitespace-pre-wrap">{testResponse}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── 6-Step Agent Builder Wizard Modal ──────────────── */}
      <AgentBuilderWizardModal
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
      />
    </div>
  );
}

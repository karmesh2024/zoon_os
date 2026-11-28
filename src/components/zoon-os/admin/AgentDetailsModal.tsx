"use client";

import React, { useState } from 'react';
import {
  Bot, X, Cpu, ShieldCheck, CheckCircle2, Play, Settings, Trash2,
  Sparkles, Layers, FileText, Code2, AlertTriangle, ArrowRight, Check, RefreshCw
} from 'lucide-react';
import { toast } from 'sonner';
import type { StoreAgent } from '../AgentStoreView';

interface AgentDetailsModalProps {
  agent: StoreAgent | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit: (agent: StoreAgent) => void;
  onTest: (agent: StoreAgent) => void;
  onDeleted: () => void;
}

const ROLE_LABELS: Record<string, { label: string; icon: string }> = {
  data_fetcher: { label: 'مُجلب البيانات (Data Fetcher)', icon: '🗄️' },
  synthesizer: { label: 'محلل التقارير (Synthesizer)', icon: '📊' },
  researcher: { label: 'باحث الإنترنت (Researcher)', icon: '🔍' },
  executor: { label: 'المنفذ التشغيلي (Executor)', icon: '⚡' },
  orchestrator: { label: 'منسق السرب (Orchestrator)', icon: '🎯' },
  guardian: { label: 'الحارس والمراقب (Guardian)', icon: '🛡️' },
  system: { label: 'وكيل النظام (System)', icon: '⚙️' },
};

export function AgentDetailsModal({
  agent,
  isOpen,
  onClose,
  onEdit,
  onTest,
  onDeleted,
}: AgentDetailsModalProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!isOpen || !agent) return null;

  const roleInfo = ROLE_LABELS[agent.role] || { label: agent.role, icon: '🤖' };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/agent-store?agentKey=${encodeURIComponent(agent.agent_key)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'فشل حذف الوكيل');

      toast.success(data.message || `تم حذف الوكيل (${agent.display_name}) بنجاح! 🗑️`);
      onDeleted();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'حدث خطأ أثناء تنفيذ الحذف');
    } finally {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200 dir-rtl font-sans text-slate-100">
      <div className="w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] relative">
        
        {/* Header Color Accent Bar */}
        <div
          className="h-2 w-full"
          style={{ background: agent.agent_color || '#6366f1' }}
        />

        {/* Modal Top Header */}
        <div className="p-6 bg-slate-950/60 border-b border-slate-800 flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl shadow-xl border border-white/10 overflow-hidden shrink-0"
              style={{ background: (agent.agent_color || '#6366f1') + '25' }}
            >
              {agent.avatar_url ? (
                <img src={agent.avatar_url} alt={agent.display_name} className="w-full h-full object-cover" />
              ) : (
                agent.avatar_emoji || '🤖'
              )}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-white">{agent.display_name}</h2>
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 font-mono font-bold">
                  {agent.category || 'عام'}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-mono">
                  {agent.status.toUpperCase()}
                </span>
              </div>
              <p className="text-xs font-mono text-slate-400 mt-1 flex items-center gap-2">
                <span>Key: <strong className="text-pink-300">{agent.agent_key}</strong></span>
                <span>•</span>
                <span>{agent.version_label || `v${agent.version_major || 1}.${agent.version_minor || 0}`}</span>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body / Tabs Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">

          {/* Grid 1: Visual Persona & Model info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Box 1: البرسونا والنموذج */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
              <h4 className="font-bold text-xs text-purple-300 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-400" />
                النموذج وأسلوب الاستجابة:
              </h4>

              <div className="space-y-2 text-slate-300">
                <div className="flex justify-between items-center bg-slate-900/60 p-2 rounded-xl border border-slate-800 font-mono">
                  <span className="text-slate-400">نموذج الذكاء:</span>
                  <span className="text-emerald-300 font-bold">{agent.default_model || 'gemini-2.5-flash'}</span>
                </div>
                <div className="flex justify-between items-center bg-slate-900/60 p-2 rounded-xl border border-slate-800 font-mono">
                  <span className="text-slate-400">مستوى النضج:</span>
                  <span className="text-amber-300 font-bold">مستوى {agent.maturity_level || 2} / 5</span>
                </div>
                <div className="flex justify-between items-center bg-slate-900/60 p-2 rounded-xl border border-slate-800 font-mono">
                  <span className="text-slate-400">المصدر:</span>
                  <span className="text-pink-300 font-bold">{agent.source === 'ai_generated' ? 'مولّد بـ AI' : 'يدوي / قالب'}</span>
                </div>
              </div>
            </div>

            {/* Box 2: الدور الوظيفي والحوكمة */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
              <h4 className="font-bold text-xs text-emerald-300 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-emerald-400" />
                الدور الوظيفي والحوكمة:
              </h4>

              <div className="space-y-2 text-slate-300">
                <div className="flex justify-between items-center bg-slate-900/60 p-2 rounded-xl border border-slate-800">
                  <span className="text-slate-400">الدور المعتمد:</span>
                  <span className="text-white font-bold flex items-center gap-1">
                    <span>{roleInfo.icon}</span>
                    <span>{roleInfo.label}</span>
                  </span>
                </div>
                <div className="flex justify-between items-center bg-slate-900/60 p-2 rounded-xl border border-slate-800 font-mono">
                  <span className="text-slate-400">حالة النشر:</span>
                  <span className="text-emerald-400 font-bold">جاهز ومفعل بالمنظومة</span>
                </div>
                <div className="flex justify-between items-center bg-slate-900/60 p-2 rounded-xl border border-slate-800 font-mono">
                  <span className="text-slate-400">عدد التكرارات القصوى:</span>
                  <span className="text-purple-300">5 خطوات متتالية</span>
                </div>
              </div>
            </div>
          </div>

          {/* Tools Allowed Section */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-xs text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                الأدوات المعتمدة للوكيل ({agent.allowed_tools?.length || 0}):
              </h4>
            </div>

            {agent.allowed_tools?.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {agent.allowed_tools.map(tool => (
                  <span
                    key={tool}
                    className="px-3 py-1.5 rounded-xl bg-pink-500/10 border border-pink-500/30 text-pink-300 font-mono text-xs flex items-center gap-1 font-semibold"
                  >
                    ✓ {tool}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-slate-500 italic">لا توجد أدوات مخصصة</p>
            )}
          </div>

          {/* Routing Keywords Section */}
          {agent.routing_keywords?.length > 0 && (
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
              <h4 className="font-bold text-xs text-slate-300 flex items-center gap-2">
                <Code2 className="w-4 h-4 text-purple-400" />
                الكلمات المفتاحية للتوجيه الآلي (Routing Keywords):
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {agent.routing_keywords.map(kw => (
                  <span key={kw} className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 text-xs">
                    #{kw}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* SOP Description Section */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-2">
            <h4 className="font-bold text-xs text-slate-300 flex items-center gap-2">
              <FileText className="w-4 h-4 text-pink-400" />
              وصف المهمة وتعليمات التشغيل القياسية (SOP):
            </h4>
            <p className="text-slate-300 leading-relaxed bg-slate-900/80 p-3.5 rounded-xl border border-slate-800 text-xs whitespace-pre-wrap font-sans">
              {agent.description || 'وكيل ذكي مخصص لمعالجة وحوكمة البيانات واستخراج النتائج المعتمدة.'}
            </p>
          </div>

          {/* Delete Confirmation Warning Box */}
          {confirmingDelete && (
            <div className="bg-red-950/50 border border-red-500/40 p-4 rounded-2xl space-y-3 animate-in fade-in">
              <div className="flex items-center gap-2 text-red-300 font-bold text-xs">
                <AlertTriangle className="w-5 h-5 text-red-400" />
                <span>تحذير: أنت على وشك حذف الوكيل ({agent.display_name}) بشكل نهائي!</span>
              </div>
              <p className="text-[11px] text-slate-300">
                سيؤدي هذا الإجراء لإزالة كافة إعدادات وسجلات الوكيل وسجل اختباراته بالكامل من قاعدة بيانات Supabase DB ولا يمكن التراجع عنه.
              </p>

              <div className="flex items-center gap-2 justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-red-600/30 transition-all disabled:opacity-50"
                >
                  {deleting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  <span>تأكيد الحذف النهائي الآن 🗑️</span>
                </button>
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer Actions */}
        <div className="p-4 bg-slate-950/90 border-t border-slate-800 flex items-center justify-between gap-3">
          {!confirmingDelete ? (
            <button
              onClick={() => setConfirmingDelete(true)}
              className="px-4 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 font-semibold text-xs flex items-center gap-1.5 transition-all"
            >
              <Trash2 className="w-4 h-4" />
              <span>حذف الوكيل من المتجر والقاعدة</span>
            </button>
          ) : (
            <span className="text-xs text-red-400 font-bold">يرجى التأكيد بالأعلى...</span>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={() => { onClose(); onEdit(agent); }}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 border border-slate-700 transition-all"
            >
              <Settings className="w-4 h-4 text-purple-400" />
              <span>تعديل الإعدادات والبرسونا</span>
            </button>

            <button
              onClick={() => { onClose(); onTest(agent); }}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-purple-600/30 transition-all"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>اختبار الوكيل في الـ Sandbox</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

export default AgentDetailsModal;

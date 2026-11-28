// @ts-nocheck
'use client';

import React, { useState, useEffect } from 'react';
import { 
  Plus, Save, Trash2, Wrench, Zap, Code, Database, 
  Settings, Globe, UserCheck, Terminal, Layers,
  Library, GitBranch, CheckCircle2
} from 'lucide-react';
import { SOVEREIGN_HANDLER_LIBRARY, getSovereignHandlersList } from './functions/library';
import { toast } from 'react-hot-toast';

interface ZoonFunction {
  id: string;
  name: string;
  label: string;
  description: string;
  skill_id: string;
  is_active: boolean;
  type: string;
  parameters: any;
  code_content?: string;
  url?: string;
  handler_id?: string;
  pipeline_id?: string;
  created_at?: string;
}

export const FunctionManager: React.FC = () => {
  const [functions, setFunctions] = useState<ZoonFunction[]>([]);
  const [skills, setSkills] = useState<any[]>([]);
  const [pipelines, setPipelines] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingFunction, setEditingFunction] = useState<ZoonFunction | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [jsonError, setJsonError] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [fnRes, skillRes, pipeRes] = await Promise.all([
        fetch('/api/zoon/functions').then(res => res.json()),
        fetch('/api/zoon/skills').then(res => res.json()),
        fetch('/api/zoon/pipelines').then(res => res.json())
      ]);
      
      if (fnRes && Array.isArray(fnRes)) {
        const mappedFn = fnRes.map((f: any) => ({ 
           ...f, 
           type: f.handler_id ? 'handler' : f.type,
           parameters: f.input_schema || { type: 'object', properties: {} },
           code_content: f.endpoint || ''
        }));
        setFunctions(mappedFn);
      }
      if (skillRes && Array.isArray(skillRes)) setSkills(skillRes);
      if (pipeRes && Array.isArray(pipeRes)) setPipelines(pipeRes);
    } catch (error) {
      toast.error('فشل في تحميل الوظائف');
    }
    setLoading(false);
  };

  const handleSave = async () => {
    if (!editingFunction) return;

    // ١. التحقق من الحقول الأساسية
    if (!editingFunction.name || !editingFunction.label) {
      toast.error('يرجى إدخال الاسم البرمجي والملصق العرضي');
      return;
    }

    // ٢. التحقق من صحة الـ JSON Schema
    try {
      if (typeof editingFunction.parameters === 'string') {
        JSON.parse(editingFunction.parameters);
      }
    } catch (e) {
      toast.error('صيغة الـ JSON Schema غير صحيحة - يرجى كتابة JSON صالح');
      return;
    }

    // ٣. التحقق من وجود الـ URL في حالة الـ Webhook
    if (editingFunction.type === 'webhook' && !editingFunction.url) {
      toast.error('وظائف Webhook تتطلب إدخال عنوان URL للاتصال');
      return;
    }

    setIsSaving(true);
    
    try {
      // Map parameters to input_schema and code_content to endpoint for the database
      const payload: any = { 
         ...editingFunction, 
         type: editingFunction.type === 'handler' ? 'internal' : editingFunction.type,
         input_schema: typeof editingFunction.parameters === 'string' ? JSON.parse(editingFunction.parameters) : editingFunction.parameters,
         endpoint: editingFunction.code_content || editingFunction.url || ''
      };
      delete payload.parameters;
      delete payload.code_content;
      delete payload.url;

      if (!payload.pipeline_id) payload.pipeline_id = null;
      if (!payload.handler_id) payload.handler_id = null;

      const res = await fetch('/api/zoon/functions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      if (!res.ok) throw new Error('Failed to save function');
      
      toast.success('تم حفظ الوظيفة السيادية بنجاح ✅');
      setEditingFunction(null);
      await loadData();
    } catch (error: any) {
      toast.error('فشل الحفظ: ' + error.message);
    }
    setIsSaving(false);
  };

  const createNewFunction = () => {
    const newFn: ZoonFunction = {
      id: crypto.randomUUID(),
      name: 'new_function',
      label: 'وظيفة سيادية جديدة',
      description: 'وصف عمل هذه الوظيفة...',
      skill_id: skills[0]?.id || '',
      is_active: true,
      type: 'internal',
      parameters: { type: "object", properties: {}, required: [] }
    };
    setEditingFunction(newFn);
  };

  const deleteFunction = async (id: string) => {
    if (!confirm('هل أنت متأكد من حذف هذه الوظيفة؟')) return;
    try {
      const res = await fetch(`/api/zoon/functions/${id}`, { method: 'DELETE' });
      if (res.ok) {
        toast.success('تم الحذف من البنك');
        loadData();
        setEditingFunction(null);
      } else {
        toast.error('فشل في الحذف');
      }
    } catch(err) {
      toast.error('حدث خطأ');
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-700 pb-20">
      <div className="flex items-center justify-between bg-white p-6 rounded-[2rem] border-2 border-slate-50 shadow-sm">
        <div>
          <h2 className="text-3xl font-black text-slate-900 flex items-center gap-3">
            <Wrench className="text-emerald-500 w-10 h-10 p-2 bg-emerald-50 rounded-2xl" />
            بنك الوظائف السيادية (Sovereign Functions)
          </h2>
          <p className="text-slate-500 mt-1 font-medium">الترسانة التقنية لسرب Zoon OS - صمم الأدوات التي يحتاجها وكلاؤك.</p>
        </div>
        <button 
          onClick={createNewFunction}
          className="bg-emerald-600 hover:bg-emerald-500 text-white px-8 py-4 rounded-[1.5rem] flex items-center gap-2 transition-all shadow-xl shadow-emerald-900/20 font-black text-lg group"
        >
          <Plus size={24} className="group-hover:rotate-90 transition-transform" />
          إنشاء وظيفة
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* قائمة الوظائف الجانبية */}
        <div className="lg:col-span-4 space-y-4 max-h-[800px] overflow-y-auto pr-2 custom-scrollbar">
          {loading ? (
             <div className="space-y-4">
                {[1,2,3].map(i => <div key={i} className="h-32 bg-slate-100 animate-pulse rounded-3xl" />)}
             </div>
          ) : (
            functions.map((fn) => (
              <div 
                key={fn.id}
                onClick={() => setEditingFunction(fn)}
                className={`p-6 rounded-[2rem] border-2 cursor-pointer transition-all relative overflow-hidden group ${
                  editingFunction?.id === fn.id 
                  ? 'bg-slate-900 border-slate-900 shadow-2xl scale-[1.02]' 
                  : 'bg-white border-slate-100 hover:border-emerald-200 hover:shadow-lg'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                     {fn.type === 'webhook' && <Globe size={14} className="text-blue-400" />}
                     {fn.type === 'hitl' && <UserCheck size={14} className="text-orange-400" />}
                     {fn.type === 'internal' && <Terminal size={14} className="text-emerald-400" />}
                     <span className={`text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full ${editingFunction?.id === fn.id ? 'bg-white/10 text-emerald-400' : 'bg-slate-100 text-slate-500'}`}>
                        {fn.type}
                     </span>
                  </div>
                  <div className={`w-2.5 h-2.5 rounded-full ${fn.is_active ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]' : 'bg-slate-300'}`} />
                </div>
                <h3 className={`font-black text-xl mb-1 ${editingFunction?.id === fn.id ? 'text-white' : 'text-slate-800'}`}>{fn.label}</h3>
                <p className={`text-xs line-clamp-1 mb-4 ${editingFunction?.id === fn.id ? 'text-slate-400' : 'text-slate-500'}`}>{fn.description}</p>
                
                <div className="flex items-center justify-between pt-4 border-t border-dashed border-slate-700/30">
                  <div className={`flex items-center gap-2 text-[10px] font-bold ${editingFunction?.id === fn.id ? 'text-emerald-400/60' : 'text-slate-400'}`}>
                    <Layers size={12} />
                    {skills.find(s => s.id === fn.skill_id)?.name || 'عامة'}
                  </div>
                  <span className="text-[10px] font-mono opacity-40">{fn.name}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* محرر الوظيفة المتقدم */}
        <div className="lg:col-span-8">
          {editingFunction ? (
            <div className="bg-white border-2 border-slate-100 rounded-[3rem] shadow-2xl overflow-hidden flex flex-col min-h-[800px]">
              {/* Header */}
              <div className="p-8 border-b border-slate-50 bg-slate-50/50 flex justify-between items-center">
                 <div className="flex items-center gap-4">
                    <div className="p-3 bg-white rounded-2xl shadow-sm border border-slate-100">
                       <Settings className="text-emerald-500 animate-spin-slow" />
                    </div>
                    <div>
                       <h3 className="text-xl font-black text-slate-800">تعديل القدرة التشغيلية</h3>
                       <p className="text-xs text-slate-400 font-bold">ID: {editingFunction.id}</p>
                    </div>
                 </div>
                 <div className="flex gap-3">
                    <button onClick={() => setEditingFunction(null)} className="px-6 py-2 rounded-xl text-slate-400 font-bold hover:bg-slate-100 transition-all">إغلاق</button>
                    <button 
                       onClick={handleSave} 
                       disabled={isSaving}
                       className="bg-emerald-600 text-white px-8 py-2 rounded-xl font-black shadow-lg shadow-emerald-200 hover:bg-emerald-500 transition-all flex items-center gap-2"
                    >
                       <Save size={18} />
                       {isSaving ? 'جاري الحفظ...' : 'تحديث الوظيفة'}
                    </button>
                 </div>
              </div>

              {/* Body Content */}
              <div className="p-8 space-y-8 overflow-y-auto flex-1">
                 {/* Basic Info */}
                 <div className="grid grid-cols-2 gap-8">
                    <div className="space-y-2">
                       <label className="text-xs font-black text-slate-400 uppercase tracking-tighter">الاسم المعروض (Label)</label>
                       <input 
                          value={editingFunction.label}
                          onChange={(e) => setEditingFunction({...editingFunction, label: e.target.value})}
                          className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-5 py-4 text-slate-800 font-black focus:border-emerald-500 transition-all outline-none"
                          placeholder="مثلاً: جلب أرباح اليوم"
                       />
                    </div>
                    <div className="space-y-2">
                       <label className="text-xs font-black text-slate-400 uppercase tracking-tighter">المعرف البرمجي (Function Name)</label>
                       <input 
                          value={editingFunction.name}
                          onChange={(e) => setEditingFunction({...editingFunction, name: e.target.value})}
                          className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-5 py-4 text-slate-800 font-mono focus:border-emerald-500 transition-all outline-none"
                          placeholder="get_daily_profits"
                       />
                    </div>
                 </div>

                 {/* Type & Skill Selection */}
                 <div className="grid grid-cols-2 gap-8">
                    <div className="space-y-2">
                       <label className="text-xs font-black text-slate-400 uppercase tracking-tighter">نوع الأداة (Tool Type)</label>
                       <select 
                          value={editingFunction.type}
                          onChange={(e) => setEditingFunction({...editingFunction, type: e.target.value})}
                          className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-5 py-4 text-slate-800 font-black focus:border-emerald-500 transition-all outline-none appearance-none"
                       >
                          <option value="internal">Internal (دالة داخلية)</option>
                          <option value="handler">Library Handler (مكتبة جاهزة)</option>
                          <option value="pipeline">Pipeline (مسار بَصري)</option>
                          <option value="webhook">Webhook (رابط خارجي)</option>
                          <option value="hitl">HITL (موافقة بشرية)</option>
                          <option value="python">Python Cloud (كود سحابي)</option>
                       </select>
                    </div>
                    <div className="space-y-2">
                       <label className="text-xs font-black text-slate-400 uppercase tracking-tighter">المهارة الأم (Parent Skill)</label>
                       <select 
                          value={editingFunction.skill_id}
                          onChange={(e) => setEditingFunction({...editingFunction, skill_id: e.target.value})}
                          className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-5 py-4 text-slate-800 font-black focus:border-emerald-500 transition-all outline-none appearance-none"
                       >
                          {skills.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                       </select>
                    </div>
                 </div>

                 {/* Library Selection (Only for Handlers) */}
                 {editingFunction.type === 'handler' && (
                    <div className="space-y-2 animate-in slide-in-from-top-2 p-6 bg-emerald-50 rounded-[2rem] border-2 border-emerald-100 shadow-inner">
                       <label className="text-xs font-black text-emerald-600 uppercase flex items-center gap-2 mb-2">
                          <Library size={14} />
                          اختر المحرك الجاهز من المكتبة السيادية
                       </label>
                       <select 
                          value={editingFunction.handler_id || ''}
                          onChange={(e) => {
                             const selected = getSovereignHandlersList().find(h => h.id === e.target.value);
                             if (selected) {
                                setEditingFunction({
                                   ...editingFunction, 
                                   handler_id: selected.id,
                                   label: selected.label,
                                   description: selected.description,
                                   parameters: selected.defaultSchema
                                });
                             }
                          }}
                          className="w-full bg-white border-2 border-emerald-200 rounded-2xl px-5 py-4 text-emerald-900 font-black focus:border-emerald-500 transition-all outline-none shadow-sm"
                       >
                          <option value="">-- اختر محرك تشغيل جاهز --</option>
                          {getSovereignHandlersList().map(h => (
                             <option key={h.id} value={h.id}>{h.label}</option>
                          ))}
                       </select>
                       <p className="text-[10px] text-emerald-600 font-bold mt-2 px-2 flex items-center gap-1">
                          <CheckCircle2 size={10} /> سيتم تعبئة المخطط والوصف تلقائياً من مكتبة Zoon OS.
                       </p>
                    </div>
                 )}

                 {/* Pipeline Selection (Only for Pipelines) */}
                 {editingFunction.type === 'pipeline' && (
                    <div className="space-y-2 animate-in slide-in-from-top-2 p-6 bg-fuchsia-50 rounded-[2rem] border-2 border-fuchsia-100 shadow-inner">
                       <label className="text-xs font-black text-fuchsia-600 uppercase flex items-center gap-2 mb-2">
                          <GitBranch size={14} />
                          اربط هذه الوظيفة بمسار بَصري مصمم مسبقاً
                       </label>
                       <select 
                          value={editingFunction.pipeline_id || ''}
                          onChange={(e) => setEditingFunction({...editingFunction, pipeline_id: e.target.value})}
                          className="w-full bg-white border-2 border-fuchsia-200 rounded-2xl px-5 py-4 text-fuchsia-900 font-black focus:border-fuchsia-500 transition-all outline-none shadow-sm"
                       >
                          <option value="">-- اختر مساراً من مصمم السرب --</option>
                          {pipelines.map(p => (
                             <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                       </select>
                    </div>
                 )}

                 {/* URL Field (Only for Webhooks) */}
                 {editingFunction.type === 'webhook' && (
                    <div className="space-y-2 animate-in slide-in-from-top-2">
                       <label className="text-xs font-black text-slate-400 uppercase">رابط الـ Webhook المستهدف</label>
                       <div className="relative">
                          <Globe className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                          <input 
                             value={editingFunction.url || ''}
                             onChange={(e) => setEditingFunction({...editingFunction, url: e.target.value})}
                             className="w-full bg-blue-50/30 border-2 border-blue-100 rounded-2xl px-12 py-4 text-blue-700 font-mono focus:border-blue-500 transition-all outline-none"
                             placeholder="https://api.external-service.com/endpoint"
                          />
                       </div>
                    </div>
                 )}

                 {/* Parameters Schema (JSON Editor) */}
                 <div className="space-y-2">
                    <label className="text-xs font-black text-slate-400 uppercase flex justify-between">
                       مخطط المدخلات (Parameters JSON Schema)
                       <span className="bg-emerald-100 text-emerald-600 px-2 py-0.5 rounded text-[8px]">Standard Tool Definition</span>
                    </label>
                    <textarea 
                       value={typeof editingFunction.parameters === 'string' ? editingFunction.parameters : JSON.stringify(editingFunction.parameters, null, 2)}
                       onChange={(e) => {
                          const val = e.target.value;
                          try {
                             const parsed = JSON.parse(val);
                             setEditingFunction({...editingFunction, parameters: parsed});
                             setJsonError(null);
                          } catch (err: any) {
                             setJsonError(err.message);
                             setEditingFunction({...editingFunction, parameters: val});
                          }
                       }}
                       rows={6}
                       className={`w-full bg-slate-900 border-2 rounded-3xl px-6 py-6 text-emerald-400 font-mono text-sm leading-relaxed transition-all outline-none shadow-inner ${jsonError ? 'border-red-500' : 'border-slate-800 focus:border-emerald-500'}`}
                       placeholder='{ "type": "object", "properties": { ... } }'
                    />
                    {jsonError && <p className="text-[10px] text-red-400 font-bold mt-1 px-4">⚠️ خطأ في الـ JSON: {jsonError}</p>}
                 </div>

                 {/* Code Editor (For Scripts) */}
                 <div className="space-y-2">
                    <label className="text-xs font-black text-slate-400 uppercase flex items-center gap-2">
                       <Code size={14} />
                       دستور التشغيل البرمجي (Handler Logic / SOP)
                    </label>
                    <textarea 
                       value={editingFunction.code_content || ''}
                       onChange={(e) => setEditingFunction({...editingFunction, code_content: e.target.value})}
                       rows={10}
                       className="w-full bg-slate-50 border-2 border-slate-100 rounded-[2rem] px-6 py-6 text-slate-700 font-mono text-sm leading-relaxed focus:border-emerald-500 transition-all outline-none border-dashed"
                       placeholder="-- اكتب منطق التشغيل هنا أو تعليمات الوكيل لهذه الأداة..."
                    />
                 </div>

                 {/* Footer Actions */}
                 <div className="pt-8 flex items-center justify-between border-t border-slate-50">
                    <div className="flex items-center gap-4">
                       <button 
                          onClick={() => setEditingFunction({...editingFunction, is_active: !editingFunction.is_active})}
                          className={`flex items-center gap-3 px-4 py-2 rounded-xl transition-all font-bold text-sm ${editingFunction.is_active ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}
                       >
                          <div className={`w-3 h-3 rounded-full ${editingFunction.is_active ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                          {editingFunction.is_active ? 'الوظيفة نشطة' : 'الوظيفة معطلة'}
                       </button>
                    </div>
                    <button 
                       onClick={() => deleteFunction(editingFunction.id)}
                       className="flex items-center gap-2 px-6 py-2 text-red-400 hover:text-red-600 font-black transition-all hover:bg-red-50 rounded-xl"
                    >
                       <Trash2 size={18} />
                       حذف من البنك نهائياً
                    </button>
                 </div>
              </div>
            </div>
          ) : (
            <div className="h-full min-h-[600px] flex flex-col items-center justify-center text-center p-20 border-4 border-dashed border-slate-100 rounded-[4rem] bg-slate-50/20 relative overflow-hidden">
               <div className="absolute top-0 left-0 w-full h-full opacity-5 pointer-events-none">
                  <div className="grid grid-cols-10 gap-4 p-4">
                     {[...Array(50)].map((_, i) => <div key={i} className="h-8 w-8 bg-emerald-500 rounded-lg" />)}
                  </div>
               </div>
               <div className="bg-emerald-100 p-10 rounded-full mb-8 shadow-inner relative z-10">
                  <Zap className="w-20 h-20 text-emerald-500" />
               </div>
               <h3 className="text-3xl font-black text-slate-400 relative z-10">بنك الوظائف المتقدم</h3>
               <p className="text-slate-400 font-medium mt-4 max-w-sm leading-relaxed relative z-10">
                  هنا تصمم "عقل" الأداة. حدد المدخلات، اكتب الكود، واربطها بالسيرفرات الخارجية لتمنح سربك قدرات خارقة.
               </p>
               <button onClick={createNewFunction} className="mt-10 bg-white border-2 border-slate-200 text-slate-600 px-8 py-3 rounded-2xl font-black hover:bg-emerald-600 hover:text-white hover:border-emerald-600 transition-all shadow-sm">ابدأ الآن</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

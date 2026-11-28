// @ts-nocheck
'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { 
  Settings2, 
  Compass, 
  Activity, 
  ShieldAlert, 
  Save,
  Zap,
  Layers
} from 'lucide-react';
import { toast } from 'react-hot-toast';

interface SwarmConfig {
  id: string;
  routing_strategy: 'keyword' | 'llm_semantic' | 'hybrid';
  max_iterations: number;
  global_sop: string;
  default_model_tier: 'fast' | 'smart' | 'local';
  is_audit_enabled: boolean;
  security_level: 'standard' | 'strict';
}

export const SwarmMasterControl: React.FC = () => {
  const [config, setConfig] = useState<SwarmConfig>({
    id: 'default',
    routing_strategy: 'hybrid',
    max_iterations: 5,
    global_sop: 'أنت المستشار الاستراتيجي لنظام Zoon OS. مهمتك هي تقديم الدعم التحليلي العالي، بينما يتولى المحرك الداخلي إدارة السرب.',
    default_model_tier: 'smart',
    is_audit_enabled: true,
    security_level: 'standard'
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    setLoading(true);
    const { data } = await (supabase as any)
      .from('zoon_swarm_config')
      .select('*')
      .single();
    
    if (data) setConfig(data);
    setLoading(false);
  };

  const handleSave = async () => {
    setSaving(true);
    const { error } = await (supabase as any)
      .from('zoon_swarm_config')
      .upsert(config);
    
    if (error) {
      toast.error('فشل حفظ الإعدادات العليا: ' + error.message);
    } else {
      await fetch('/api/v1/admin/invalidate-config-cache', { method: 'POST' }).catch(() => {});
      toast.success('تم تحديث بروتوكولات السرب وإبطال الكاش بنجاح 🚀');
    }
    setSaving(false);
  };

  if (loading) return <div className="p-20 text-center text-zinc-500">جاري تحميل بروتوكولات القيادة...</div>;

  return (
    <div className="p-6 space-y-8 animate-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Settings2 className="text-indigo-400 w-8 h-8" />
            مركز القيادة العليا (Swarm Master Control)
          </h2>
          <p className="text-zinc-400 mt-1">تحديد القوانين الحاكمة، استراتيجيات التوجيه، وحدود أداء السرب بالكامل.</p>
        </div>
        <button 
          onClick={handleSave}
          disabled={saving}
          className="bg-white text-black font-black px-8 py-3 rounded-2xl hover:bg-indigo-400 transition-all flex items-center gap-2 shadow-xl"
        >
          {saving ? 'جاري المزامنة...' : (
            <>
              <Save size={20} />
              حفظ البروتوكولات
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* استراتيجية التوجيه */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-zinc-900/40 border border-zinc-800 rounded-3xl p-8 backdrop-blur-xl">
            <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
              <Compass className="text-blue-400" />
              محرك التوجيه (Routing Engine)
            </h3>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { id: 'keyword', name: 'الكلمات المفتاحية', desc: 'توجيه سريع وبسيط بناءً على الكلمات', icon: Zap },
                { id: 'llm_semantic', name: 'ذكاء LLM', desc: 'توجيه عميق بناءً على فهم المعنى', icon: BrainCircuit },
                { id: 'hybrid', name: 'هجين (Hybrid)', desc: 'يجمع بين السرعة والذكاء العميق', icon: Layers },
              ].map((strategy) => (
                <div 
                  key={strategy.id}
                  onClick={() => setConfig({...config, routing_strategy: strategy.id as any})}
                  className={`p-6 rounded-2xl border-2 cursor-pointer transition-all ${
                    config.routing_strategy === strategy.id 
                    ? 'border-indigo-500 bg-indigo-500/10 shadow-glow' 
                    : 'border-zinc-800 bg-black/20 hover:border-zinc-700'
                  }`}
                >
                  <strategy.icon className={`mb-3 ${config.routing_strategy === strategy.id ? 'text-indigo-400' : 'text-zinc-500'}`} />
                  <h4 className="text-white font-bold">{strategy.name}</h4>
                  <p className="text-xs text-zinc-500 mt-1 leading-relaxed">{strategy.desc}</p>
                </div>
              ))}
            </div>

            <div className="mt-8 space-y-4">
              <label className="text-sm text-zinc-400 block font-bold">الدستور العالمي للسرب (Global SOP)</label>
              <textarea 
                value={config.global_sop}
                onChange={(e) => setConfig({...config, global_sop: e.target.value})}
                rows={5}
                className="w-full bg-black/50 border border-zinc-700 rounded-2xl px-4 py-4 text-white focus:outline-none focus:border-indigo-500 transition-colors leading-relaxed"
                placeholder="أدخل القواعد التي يجب أن يلتزم بها جميع الوكلاء..."
              />
            </div>
          </div>
        </div>

        {/* إعدادات الأداء والأمان */}
        <div className="space-y-6">
          <div className="bg-zinc-900/40 border border-zinc-800 rounded-3xl p-8 backdrop-blur-xl">
            <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
              <Activity className="text-emerald-400" />
              حدود الأداء (Performance)
            </h3>
            
            <div className="space-y-6">
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-zinc-400 font-bold">أقصى عدد للتكرارات (Iterations)</span>
                  <span className="text-indigo-400 font-mono">{config.max_iterations}</span>
                </div>
                <input 
                  type="range" min="1" max="10" 
                  value={config.max_iterations}
                  onChange={(e) => setConfig({...config, max_iterations: parseInt(e.target.value)})}
                  className="w-full accent-indigo-500 bg-zinc-800 h-1.5 rounded-full"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm text-zinc-400 block font-bold">الموديل الافتراضي للطوارئ</label>
                <select 
                  value={config.default_model_tier}
                  onChange={(e) => setConfig({...config, default_model_tier: e.target.value as any})}
                  className="w-full bg-black/50 border border-zinc-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="smart">Smart Tier (Pro)</option>
                  <option value="fast">Fast Tier (Flash)</option>
                  <option value="local">Local Tier (Offline)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="bg-zinc-900/40 border border-zinc-800 rounded-3xl p-8 backdrop-blur-xl">
            <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
              <ShieldAlert className="text-red-400" />
              الأمان والرقابة (Security)
            </h3>
            
            <div className="space-y-4">
              <label className="flex items-center justify-between p-4 bg-black/30 rounded-2xl cursor-pointer group">
                <span className="text-sm text-zinc-300 group-hover:text-white transition-colors">تفعيل سجلات التدقيق (Audit)</span>
                <input 
                  type="checkbox" checked={config.is_audit_enabled} 
                  onChange={(e) => setConfig({...config, is_audit_enabled: e.target.checked})}
                  className="w-5 h-5 accent-indigo-500"
                />
              </label>

              <div className="space-y-2 pt-2">
                <label className="text-xs text-zinc-500 uppercase tracking-widest font-bold">مستوى الحماية السيادية</label>
                <div className="flex gap-2">
                  {['standard', 'strict'].map((level) => (
                    <button 
                      key={level}
                      onClick={() => setConfig({...config, security_level: level as any})}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
                        config.security_level === level 
                        ? 'bg-red-500/20 text-red-400 border border-red-500/30' 
                        : 'bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      {level === 'standard' ? 'قياسي' : 'صارم (Strict)'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const BrainCircuit = (props: any) => (
  <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5V3a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v1"/><path d="M12 11V9a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v1"/><path d="M12 17v-2a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v1"/><path d="M12 21v-1"/><path d="M5 22h14"/><path d="M5 10a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v1"/><path d="M5 16a2 2 0 0 1-2-2v-1a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v1"/><path d="M8 10h1"/><path d="M8 16h1"/></svg>
);

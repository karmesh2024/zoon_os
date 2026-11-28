// @ts-nocheck
'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { 
  Users, 
  Plus, 
  Save, 
  Trash2, 
  ShieldCheck, 
  Cpu, 
  Database,
  BrainCircuit,
  AlertCircle,
  Store,
  Bot,
  Sparkles,
  Wrench
} from 'lucide-react';
import { AgentStoreView } from './AgentStoreView';
import { AgentBuilderChat } from './admin/AgentBuilderChat';
import { AgentSystemConfig } from './admin/AgentSystemConfig';
import { Sliders } from 'lucide-react';

interface ZoonAgent {
  id: string;
  agent_key: string;
  display_name: string;
  skill_category: string;
  role: string;
  sop: string;
  keywords: string;
  tier: 'fast' | 'smart' | 'cheap' | 'local';
  max_steps: number;
  allowed_tools?: string[];
  forbidden_tools?: string[];
  tool_routing_rules: string;
  output_format_rules: string;
  is_active: boolean;
}

export const AgentManager: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'manager' | 'store' | 'builder' | 'config'>('manager');
  const [agents, setAgents] = useState<ZoonAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingAgent, setEditingAgent] = useState<ZoonAgent | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    fetchAgents();
  }, []);

  const fetchAgents = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/admin/agents');
      if (response.ok) {
        const data = await response.json();
        setAgents(data.agents || []);
      }
    } catch (error) {
      console.error(error);
    }
    setLoading(false);
  };

  const handleSave = async () => {
    if (!editingAgent) return;
    setIsSaving(true);
    setSaveError(null);

    try {
      const response = await fetch('/api/admin/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingAgent)
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        setSaveError(data.error || 'فشل حفظ الوكيل');
      } else {
        await fetchAgents();
        setEditingAgent(null);
      }
    } catch (error: any) {
      setSaveError(error.message || 'حدث خطأ شبكة أثناء الحفظ');
    }
    setIsSaving(false);
  };

  const createNewAgent = () => {
    const newAgent: ZoonAgent = {
      id: crypto.randomUUID(),
      agent_key: 'new_agent',
      display_name: 'وكيل جديد',
      skill_category: 'general',
      sop: 'أنت مساعد ذكي متخصص في...',
      keywords: 'مساعدة, عام, سؤال',
      tier: 'smart',
      max_steps: 5,
      tool_routing_rules: '',
      output_format_rules: '',
      is_active: true
    };
    setEditingAgent(newAgent);
  };

  return (
    <div className="p-6 space-y-6 animate-in fade-in duration-500">
      {/* ── Sub-Tabs Navigation (3 Tabs) ───────────────────────────── */}
      <div className="flex items-center gap-3 border-b border-zinc-800/80 pb-4 flex-wrap">
        <button
          onClick={() => setActiveSubTab('manager')}
          className={`px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition-all ${
            activeSubTab === 'manager'
              ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/40 ring-1 ring-purple-400/30'
              : 'bg-zinc-900/80 text-zinc-400 hover:text-white hover:bg-zinc-800 border border-zinc-800'
          }`}
        >
          <BrainCircuit className="w-4.5 h-4.5 text-purple-200" />
          إدارة سرب الوكلاء (Swarm Manager)
        </button>

        <button
          onClick={() => setActiveSubTab('store')}
          className={`px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition-all ${
            activeSubTab === 'store'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/40 ring-1 ring-indigo-400/30'
              : 'bg-zinc-900/80 text-zinc-400 hover:text-white hover:bg-zinc-800 border border-zinc-800'
          }`}
        >
          <Store className="w-4.5 h-4.5 text-indigo-200" />
          متجر الوكلاء (Agent Store)
        </button>

        <button
          onClick={() => setActiveSubTab('builder')}
          className={`px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition-all ${
            activeSubTab === 'builder'
              ? 'bg-pink-600 text-white shadow-lg shadow-pink-900/40 ring-1 ring-pink-400/30'
              : 'bg-zinc-900/80 text-zinc-400 hover:text-white hover:bg-zinc-800 border border-zinc-800'
          }`}
        >
          <Sparkles className="w-4.5 h-4.5 text-pink-200" />
          مولّد الوكلاء الذكي (AI Agent Builder)
        </button>

        <button
          onClick={() => setActiveSubTab('config')}
          className={`px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition-all ${
            activeSubTab === 'config'
              ? 'bg-amber-600 text-white shadow-lg shadow-amber-900/40 ring-1 ring-amber-400/30'
              : 'bg-zinc-900/80 text-zinc-400 hover:text-white hover:bg-zinc-800 border border-zinc-800'
          }`}
        >
          <Sliders className="w-4.5 h-4.5 text-amber-200" />
          إعدادات الأدوار والسلوكيات (System Config)
        </button>
      </div>

      {/* ── Tab 1: Swarm Manager ────────────────────────────────────── */}
      {activeSubTab === 'manager' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                <BrainCircuit className="text-purple-400 w-8 h-8" />
                إدارة سرب الوكلاء (Zoon Swarm Manager)
              </h2>
              <p className="text-zinc-400 mt-1">تحكم في شخصيات، مهام، ومستويات ذكاء فريقك الاصطناعي.</p>
            </div>
            <button 
              onClick={createNewAgent}
              className="bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 rounded-xl flex items-center gap-2 transition-all shadow-lg shadow-purple-900/20 font-semibold"
            >
              <Plus size={20} />
              إنشاء وكيل جديد
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* قائمة الوكلاء */}
            <div className="md:col-span-1 space-y-4">
              {agents.map((agent) => (
                <div 
                  key={agent.id}
                  onClick={() => setEditingAgent(agent)}
                  className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                    editingAgent?.id === agent.id 
                    ? 'bg-purple-900/30 border-purple-500 shadow-glow' 
                    : 'bg-zinc-900/50 border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-mono text-purple-400 uppercase tracking-widest">{agent.agent_key}</span>
                    <div className={`w-2 h-2 rounded-full ${agent.is_active ? 'bg-green-500 animate-pulse' : 'bg-zinc-600'}`} />
                  </div>
                  <h3 className="text-white font-semibold text-lg">{agent.display_name}</h3>
                  <div className="flex items-center gap-2 mt-2 text-xs text-zinc-500">
                    <Database size={12} />
                    {agent.skill_category}
                    <span className="mx-1">•</span>
                    <Cpu size={12} />
                    {agent.tier}
                  </div>
                </div>
              ))}
            </div>

            {/* محرر الوكيل */}
            <div className="md:col-span-2">
              {editingAgent ? (
                <div className="bg-zinc-900/40 border border-zinc-800 rounded-3xl p-8 space-y-6 backdrop-blur-xl">
                  <div className="grid grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-sm text-zinc-400">الاسم المعروض</label>
                      <input 
                        value={editingAgent.display_name}
                        onChange={(e) => setEditingAgent({...editingAgent, display_name: e.target.value})}
                        className="w-full bg-black/50 border border-zinc-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-purple-500 transition-colors"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm text-zinc-400">معرف الوكيل (Agent Key)</label>
                      <input 
                        value={editingAgent.agent_key}
                        onChange={(e) => setEditingAgent({...editingAgent, agent_key: e.target.value})}
                        className="w-full bg-black/50 border border-zinc-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-purple-500 transition-colors font-mono"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm text-zinc-400">فئة المهارات المرتبطة</label>
                      <input 
                        value={editingAgent.skill_category}
                        onChange={(e) => setEditingAgent({...editingAgent, skill_category: e.target.value})}
                        className="w-full bg-black/50 border border-zinc-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-purple-500 transition-colors"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm text-zinc-400">مستوى الذكاء (AI Tier)</label>
                      <select
                        value={editingAgent.tier}
                        onChange={(e) => setEditingAgent({...editingAgent, tier: e.target.value as any})}
                        className="w-full bg-black/50 border border-zinc-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-purple-500 transition-colors"
                      >
                        <option value="smart">Smart (رجوع لـ Ultra/Smart)</option>
                        <option value="fast">Fast (سريع / Flash)</option>
                        <option value="cheap">Cheap (اقتصادي)</option>
                        <option value="local">Local (محلي)</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm text-zinc-400 flex items-center justify-between">
                      الكلمات المفتاحية للاستدعاء (Keywords)
                      <span className="text-[10px] text-zinc-500">افصل بين الكلمات بفاصلة (،)</span>
                    </label>
                    <input 
                      value={editingAgent.keywords || ''}
                      onChange={(e) => setEditingAgent({...editingAgent, keywords: e.target.value})}
                      className="w-full bg-black/50 border border-zinc-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-purple-500 transition-colors"
                      placeholder="مثال: محاسبة، فواتير، أرباح، مالية"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm text-zinc-400 flex items-center justify-between">
                      تعليمات السلوك الصارمة (SOP / System Prompt)
                      <span className="text-[10px] bg-purple-500/20 text-purple-400 px-2 py-0.5 rounded-full border border-purple-500/30">تحكم سيادي كامل</span>
                    </label>
                    <textarea 
                      value={editingAgent.sop}
                      onChange={(e) => setEditingAgent({...editingAgent, sop: e.target.value})}
                      rows={8}
                      className="w-full bg-black/50 border border-zinc-700 rounded-2xl px-4 py-4 text-white focus:outline-none focus:border-purple-500 transition-colors leading-relaxed"
                      placeholder="أدخل تعليمات السلوك هنا..."
                    />
                  </div>

                  {/* ★ قواعد اختيار الأدوات */}
                  <div className="space-y-2">
                    <label className="text-sm text-zinc-400 flex items-center justify-between">
                      <span className="flex items-center gap-2">🛠️ قواعد اختيار الأدوات (Tool Routing Rules)</span>
                      <span className="text-[10px] bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded-full border border-blue-500/30">توجيه ذكي</span>
                    </label>
                    <textarea 
                      value={editingAgent.tool_routing_rules || ''}
                      onChange={(e) => setEditingAgent({...editingAgent, tool_routing_rules: e.target.value})}
                      rows={5}
                      className="w-full bg-black/50 border border-zinc-700 rounded-2xl px-4 py-4 text-white focus:outline-none focus:border-blue-500 transition-colors leading-relaxed text-sm"
                      placeholder="مثال: عند سؤال عن أسعار حالية → استخدم web-search أولاً..."
                    />
                  </div>

                  {/* ★ قواعد تنسيق المخرجات */}
                  <div className="space-y-2">
                    <label className="text-sm text-zinc-400 flex items-center justify-between">
                      <span className="flex items-center gap-2">📋 قواعد تنسيق المخرجات (Output Format Rules)</span>
                      <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/30">جودة الرد</span>
                    </label>
                    <textarea 
                      value={editingAgent.output_format_rules || ''}
                      onChange={(e) => setEditingAgent({...editingAgent, output_format_rules: e.target.value})}
                      rows={5}
                      className="w-full bg-black/50 border border-zinc-700 rounded-2xl px-4 py-4 text-white focus:outline-none focus:border-emerald-500 transition-colors leading-relaxed text-sm"
                      placeholder="مثال: استخرج البيانات الفعلية من نتائج البحث وقدمها في جدول منسق..."
                    />
                  </div>

                  <div className="flex items-center justify-between pt-4">
                    <label className="flex items-center gap-3 cursor-pointer group">
                      <div 
                        onClick={() => setEditingAgent({...editingAgent, is_active: !editingAgent.is_active})}
                        className={`w-12 h-6 rounded-full transition-all flex items-center px-1 ${editingAgent.is_active ? 'bg-purple-600' : 'bg-zinc-700'}`}
                      >
                        <div className={`w-4 h-4 bg-white rounded-full transition-all ${editingAgent.is_active ? 'translate-x-6' : 'translate-x-0'}`} />
                      </div>
                      <span className="text-white text-sm group-hover:text-purple-400 transition-colors">حالة الوكيل (نشط)</span>
                    </label>

                    <div className="flex gap-4">
                      <button 
                        onClick={() => setEditingAgent(null)}
                        className="px-6 py-2 rounded-xl text-zinc-400 hover:text-white transition-colors"
                      >
                        إلغاء
                      </button>
                      <button 
                        onClick={handleSave}
                        disabled={isSaving}
                        className="bg-white text-black font-bold px-8 py-2 rounded-xl hover:bg-purple-400 transition-all flex items-center gap-2"
                      >
                        {isSaving ? 'جاري الحفظ...' : (
                          <>
                            <Save size={18} />
                            حفظ التغييرات
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center p-12 border-2 border-dashed border-zinc-800 rounded-3xl bg-zinc-900/20 min-h-[400px]">
                  <div className="bg-zinc-800/50 p-6 rounded-full mb-4">
                    <Users className="w-12 h-12 text-zinc-600" />
                  </div>
                  <h3 className="text-xl font-medium text-zinc-400">اختر وكيلاً لتعديله أو أنشئ وكيلاً جديداً</h3>
                  <p className="text-zinc-600 max-w-sm mt-2">يمكنك التحكم في كل شيء بدءاً من الاسم وحتى التعليمات البرمجية الصارمة للسلوك.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Tab 2: Agent Store ──────────────────────────────────────── */}
      {activeSubTab === 'store' && (
        <AgentStoreView />
      )}

      {/* ── Tab 3: Agent Builder ────────────────────────────────────── */}
      {activeSubTab === 'builder' && (
        <div className="animate-in fade-in duration-300">
          <AgentBuilderChat />
        </div>
      )}

      {/* ── Tab 4: Agent System Config ──────────────────────────────── */}
      {activeSubTab === 'config' && (
        <div className="animate-in fade-in duration-300">
          <AgentSystemConfig />
        </div>
      )}
    </div>
  );
};

'use client';

import React, { useState, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import {
  FiUsers, FiCodesandbox, FiZap, FiPackage,
  FiShield, FiMessageSquare, FiList, FiShare2,
  FiBox, FiCpu, FiActivity, FiClock
} from 'react-icons/fi';
import dynamic from 'next/dynamic';

// Lazy load heavy components
const ZoonChat            = dynamic(() => import('@/components/zoon-os/ZoonChat'), { ssr: false, loading: () => <Spinner label="تحميل المحادثة..." /> });
const AgentManager        = dynamic(() => import('@/components/zoon-os/AgentManager').then(m => ({ default: m.AgentManager })), { ssr: false, loading: () => <Spinner label="تحميل الوكلاء..." /> });
const SwarmMasterControl  = dynamic(() => import('@/components/zoon-os/SwarmMasterControl').then(m => ({ default: m.SwarmMasterControl })), { ssr: false, loading: () => <Spinner label="تحميل القيادة..." /> });
const SkillBuilder        = dynamic(() => import('@/components/zoon-os/SkillBuilder'), { ssr: false, loading: () => <Spinner label="تحميل المهارات..." /> });
const FunctionManager     = dynamic(() => import('@/components/zoon-os/FunctionManager').then(m => ({ default: m.FunctionManager })), { ssr: false, loading: () => <Spinner label="تحميل الوظائف..." /> });
const PluginManager       = dynamic(() => import('@/components/zoon-os/PluginManager').then(m => ({ default: m.PluginManager })), { ssr: false, loading: () => <Spinner label="تحميل الإضافات..." /> });
const ZoonPromptManager   = dynamic(() => import('@/components/zoon-os/ZoonPromptManager'), { ssr: false, loading: () => <Spinner label="تحميل الشخصية..." /> });
const WorkflowBuilder     = dynamic(() => import('@/components/zoon-os/WorkflowBuilder'), { ssr: false, loading: () => <Spinner label="تحميل المسارات..." /> });
const ZoonLogViewer       = dynamic(() => import('@/components/zoon-os/ZoonLogViewer'), { ssr: false, loading: () => <Spinner label="تحميل السجلات..." /> });
const ZoonKnowledgeGraph  = dynamic(() => import('@/components/zoon-os/ZoonKnowledgeGraph'), { ssr: false, loading: () => <Spinner label="تحميل قصر الذاكرة..." /> });
const SwarmTraceViewer    = dynamic(() => import('@/components/zoon-os/SwarmTraceViewer'), { ssr: false, loading: () => <Spinner label="تحميل السجلات..." /> });
const ZoonArtifactStudio  = dynamic(() => import('@/components/zoon-os/ZoonArtifactStudio'), { ssr: false, loading: () => <Spinner label="تحميل الاستوديو..." /> });
const MarketplaceStorefront = dynamic(() => import('@/components/marketplace/MarketplaceStorefront').then(m => ({ default: m.MarketplaceStorefront })), { ssr: false, loading: () => <Spinner label="تحميل متجر الإضافات..." /> });
const DeveloperPortalDashboard = dynamic(() => import('@/components/marketplace/DeveloperPortalDashboard').then(m => ({ default: m.DeveloperPortalDashboard })), { ssr: false, loading: () => <Spinner label="تحميل بوابة المطورين..." /> });
const BusinessDomainStudio = dynamic(() => import('@/components/business/BusinessDomainStudio').then(m => ({ default: m.BusinessDomainStudio })), { ssr: false, loading: () => <Spinner label="تحميل بيئة الأعمال..." /> });
const MotherCoreConsole = dynamic(() => import('@/domains/mother-core/MotherCoreConsole').then(m => ({ default: m.MotherCoreConsole })), { ssr: false, loading: () => <Spinner label="تحميل القيادة العليا Zoon Mother Core..." /> });

// ────────────────────────────────────────────────────────────
//  Shared Spinner
// ────────────────────────────────────────────────────────────
function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
      <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
      {label && <p className="text-sm font-medium">{label}</p>}
    </div>
  );
}

// ────────────────────────────────────────────────────────────
//  Stats Card
// ────────────────────────────────────────────────────────────
function StatCard({ label, value, icon }: { label: string; value: string | number; icon: React.ReactNode }) {
  return (
    <div className="text-center">
      <p className="text-[10px] uppercase font-black opacity-60">{label}</p>
      <p className="text-2xl font-black mt-1">{value}</p>
    </div>
  );
}

// ────────────────────────────────────────────────────────────
//  Main Page
// ────────────────────────────────────────────────────────────
export default function ZoonOSPage() {
  const [agentCount, setAgentCount] = useState(0);
  const [skillCount, setSkillCount]  = useState(0);
  const [status, setStatus]          = useState('ACTIVE');

  useEffect(() => {
    // جلب إحصائيات سريعة
    fetch('/api/zoon/agents').then(r => r.json()).then(d => setAgentCount(Array.isArray(d) ? d.length : 0)).catch(() => {});
    fetch('/api/zoon/skills').then(r => r.json()).then(d => setSkillCount(Array.isArray(d) ? d.length : 0)).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans" dir="rtl">
      <div className="w-full px-4 space-y-6">

        {/* ── Hero ─────────────────────────────────────────── */}
        <div className="max-w-7xl mx-auto">
        <div className="bg-gradient-to-r from-indigo-600 to-purple-700 rounded-3xl p-8 text-white shadow-xl relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-6">
            <div>
              <h1 className="text-3xl font-black mb-2 flex items-center gap-3">
                <FiCpu className="animate-pulse" />
                نظام إدارة المنشآت الذكية — Zoon OS
              </h1>
              <p className="text-indigo-100 font-medium max-w-lg">
                تحكم كامل في شخصية الوكيل، مهاراته، المشغلات التلقائية، ومراجعة المحتوى المولد في مكان واحد.
              </p>
            </div>

            <div className="bg-white/10 backdrop-blur-md p-6 rounded-2xl border border-white/20 grid grid-cols-3 gap-8">
              <StatCard label="الوكلاء"  value={agentCount}  icon={<FiUsers />} />
              <StatCard label="المهارات" value={skillCount}  icon={<FiZap />} />
              <div className="text-center">
                <p className="text-[10px] uppercase font-black opacity-60">الحالة</p>
                <Badge className="bg-emerald-400 text-emerald-950 font-black mt-1">ACTIVE</Badge>
              </div>
            </div>
          </div>
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full blur-3xl -mr-32 -mt-32" />
        </div>
        </div>{/* end max-w-7xl hero */}

        {/* ── Tabs ─────────────────────────────────────────── */}
        <Tabs defaultValue="copilot" className="w-full" dir="rtl">
          <TabsList className="bg-slate-100/80 p-1 mb-8 w-full justify-start overflow-x-auto h-auto min-h-[50px] flex-wrap gap-1 max-w-7xl mx-auto">
            <TabsTrigger value="copilot"   className="data-[state=active]:bg-white data-[state=active]:text-green-600  font-black px-5 py-2.5"><span className="ml-2">🤖</span> المساعد الذكي</TabsTrigger>
            <TabsTrigger value="mother_core" className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-900 data-[state=active]:to-purple-950 data-[state=active]:text-amber-300 font-black px-5 py-2.5 bg-gradient-to-r from-slate-900 to-indigo-950 text-amber-300 border border-indigo-500/30 rounded-xl"><span className="ml-2">👑</span> القيادة العليا (Mother Core)</TabsTrigger>
            <TabsTrigger value="master"    className="data-[state=active]:bg-white data-[state=active]:text-red-600    font-black px-5 py-2.5"><FiShield       className="ml-2 inline" /> تحكم السوارم (Master)</TabsTrigger>
            <TabsTrigger value="agents"    className="data-[state=active]:bg-white data-[state=active]:text-purple-600 font-black px-5 py-2.5"><FiUsers        className="ml-2 inline" /> إدارة الوكلاء</TabsTrigger>
            <TabsTrigger value="skills"    className="data-[state=active]:bg-white data-[state=active]:text-purple-600 font-black px-5 py-2.5"><FiCodesandbox  className="ml-2 inline" /> إدارة المهارات</TabsTrigger>
            <TabsTrigger value="functions" className="data-[state=active]:bg-white data-[state=active]:text-emerald-600 font-black px-5 py-2.5"><FiZap         className="ml-2 inline" /> الوظائف (Functions)</TabsTrigger>
            <TabsTrigger value="plugins"   className="data-[state=active]:bg-white data-[state=active]:text-indigo-600 font-black px-5 py-2.5"><FiPackage     className="ml-2 inline" /> الإضافات (Plugins)</TabsTrigger>
            <TabsTrigger value="prompts"   className="data-[state=active]:bg-white data-[state=active]:text-blue-600   font-black px-5 py-2.5"><FiMessageSquare className="ml-2 inline" /> إدارة الشخصية</TabsTrigger>
            <TabsTrigger value="workflow"  className="data-[state=active]:bg-white data-[state=active]:text-fuchsia-600 font-black px-5 py-2.5"><FiShare2      className="ml-2 inline" /> مصمم المسارات</TabsTrigger>
            <TabsTrigger value="studio"    className="data-[state=active]:bg-white data-[state=active]:text-indigo-600 font-black px-5 py-2.5"><FiBox         className="ml-2 inline" /> استوديو المخرجات</TabsTrigger>
            <TabsTrigger value="palace"    className="data-[state=active]:bg-white data-[state=active]:text-emerald-600 font-black px-5 py-2.5"><span className="ml-2">🏰</span> قصر الذاكرة</TabsTrigger>
            <TabsTrigger value="logs"      className="data-[state=active]:bg-white data-[state=active]:text-slate-700  font-black px-5 py-2.5"><FiList        className="ml-2 inline" /> سجلات التنفيذ</TabsTrigger>
            <TabsTrigger value="business"  className="data-[state=active]:bg-white data-[state=active]:text-indigo-600 font-black px-5 py-2.5"><span className="ml-2">🏢</span> بيئة الأعمال (Business OS)</TabsTrigger>
            <TabsTrigger value="marketplace" className="data-[state=active]:bg-white data-[state=active]:text-indigo-600 font-black px-5 py-2.5"><span className="ml-2">🛒</span> متجر الإضافات (Marketplace)</TabsTrigger>
            <TabsTrigger value="developer" className="data-[state=active]:bg-white data-[state=active]:text-purple-600 font-black px-5 py-2.5"><span className="ml-2">💻</span> بوابة المطورين (Developer)</TabsTrigger>
            <TabsTrigger value="trace"     className="data-[state=active]:bg-white data-[state=active]:text-indigo-600 font-black px-5 py-2.5"><span className="ml-2">📊</span> سجلات التتبع</TabsTrigger>
          </TabsList>

          {/* 👑 Mother Core Sovereign Console */}
          <TabsContent value="mother_core" className="max-w-7xl mx-auto">
            <MotherCoreConsole />
          </TabsContent>

          {/* 🤖 Copilot */}
          <TabsContent value="copilot" className="max-w-7xl mx-auto">
            <div className="h-[650px] border rounded-3xl overflow-hidden shadow-2xl bg-white">
              <ZoonChat />
            </div>
          </TabsContent>

          {/* 🏢 Business Domain OS */}
          <TabsContent value="business" className="max-w-7xl mx-auto">
            <BusinessDomainStudio />
          </TabsContent>

          {/* 🛒 Marketplace */}
          <TabsContent value="marketplace" className="max-w-7xl mx-auto">
            <MarketplaceStorefront />
          </TabsContent>

          {/* 💻 Developer Portal */}
          <TabsContent value="developer" className="max-w-7xl mx-auto">
            <DeveloperPortalDashboard />
          </TabsContent>

          {/* 👑 Master Control */}
          <TabsContent value="master" className="max-w-7xl mx-auto">
            <SwarmMasterControl />
          </TabsContent>

          {/* 👥 Agents */}
          <TabsContent value="agents" className="max-w-7xl mx-auto">
            <AgentManager />
          </TabsContent>

          {/* 🛠 Skills */}
          <TabsContent value="skills" className="max-w-7xl mx-auto">
            <SkillBuilder />
          </TabsContent>

          {/* ⚡ Functions */}
          <TabsContent value="functions" className="max-w-7xl mx-auto">
            <FunctionManager />
          </TabsContent>

          {/* 📦 Plugins */}
          <TabsContent value="plugins" className="max-w-7xl mx-auto">
            <PluginManager />
          </TabsContent>

          {/* 🎭 Prompts */}
          <TabsContent value="prompts" className="max-w-7xl mx-auto">
            <ZoonPromptManager />
          </TabsContent>

          {/* 🔗 Workflow */}
          <TabsContent value="workflow" className="mt-0">
            <WorkflowBuilder />
          </TabsContent>

          {/* 🎬 Studio */}
          <TabsContent value="studio" className="max-w-7xl mx-auto">
            <div className="mt-4">
              <ZoonArtifactStudio />
            </div>
          </TabsContent>

          {/* 🏰 Memory Palace */}
          <TabsContent value="palace" className="max-w-7xl mx-auto">
            <div className="mt-4">
              <ZoonKnowledgeGraph />
            </div>
          </TabsContent>

          {/* 📋 Logs */}
          <TabsContent value="logs" className="max-w-7xl mx-auto">
            <ZoonLogViewer />
          </TabsContent>

          {/* 📊 Trace */}
          <TabsContent value="trace" className="max-w-7xl mx-auto">
            <div className="mt-4">
              <SwarmTraceViewer />
            </div>
          </TabsContent>
        </Tabs>

      </div>
    </div>
  );
}

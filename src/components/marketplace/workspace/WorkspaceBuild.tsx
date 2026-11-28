'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { AgentBuilderWizardModal } from '@/components/zoon-os/admin/AgentBuilderWizardModal';
import { AgentSystemConfig } from '@/components/zoon-os/admin/AgentSystemConfig';
import { AgentTestSandboxModal } from '@/components/zoon-os/admin/AgentTestSandboxModal';
import { WorkspaceWorkflowStudio } from './WorkspaceWorkflowStudio';
import { WorkspaceSwarmStudio } from './WorkspaceSwarmStudio';
import { EntitlementStatusBadge } from './EntitlementStatusBadge';


/* ── Types ────────────────────────────────────────────────────── */
export type BuildSection = 'AGENTS' | 'SKILLS' | 'TOOLS' | 'HANDLERS' | 'WORKFLOWS' | 'SWARMS';

export interface AgentItem {
  id: string;
  agent_key: string;
  display_name: string;
  name?: string;
  version?: string;
  version_label?: string;
  role?: string;
  category?: string;
  default_model?: string;
  model?: string;
  description?: string;
  sop?: string;
  mission?: string;
  skills?: string[];
  tools?: string[];
  allowed_tools?: string[];
  status?: string;
  avatar_emoji?: string;
  avatar_url?: string;
  agent_color?: string;
}

interface Skill { id: string; name: string; version: string; certified: boolean; steps: string[]; usedBy: string[]; }
interface Tool { id: string; name: string; version: string; handler: string; permissions: string[]; status: string; }
interface Handler { id: string; name: string; runtime: string; timeout: string; memory: string; tested: boolean; }
interface WorkflowNode { id: string; label: string; type: string; }
interface SwarmMember { agentId: string; role: string; mode: 'SEQUENTIAL' | 'PARALLEL'; }

const mockSkills: Skill[] = [
  { id: 'skill-001', name: 'Supplier Risk Analysis', version: 'v3.2', certified: true, steps: ['Retrieve suppliers', 'Validate data', 'Calculate risk', 'Apply business rules', 'Generate result', 'Produce evidence'], usedBy: ['Procurement Assistant', 'Supplier Monitor'] },
  { id: 'skill-002', name: 'PO Monitoring', version: 'v1.8', certified: false, steps: ['Fetch POs', 'Check status', 'Flag overdue', 'Notify coordinator'], usedBy: ['Procurement Assistant'] },
  { id: 'skill-003', name: 'Audit Reconciliation', version: 'v2.0', certified: true, steps: ['Pull ledger', 'Compare entries', 'Detect anomalies', 'Generate report'], usedBy: ['Finance Analyzer'] },
];

const mockTools: Tool[] = [
  { id: 'tool-001', name: 'Search Purchase Orders', version: 'v2.0', handler: 'searchPurchaseOrders', permissions: ['READ'], status: 'TESTED' },
  { id: 'tool-002', name: 'Supplier Lookup', version: 'v1.5', handler: 'supplierLookup', permissions: ['READ'], status: 'TESTED' },
  { id: 'tool-003', name: 'Ledger Reader', version: 'v1.2', handler: 'ledgerReader', permissions: ['READ'], status: 'DRAFT' },
  { id: 'tool-004', name: 'Report Generator', version: 'v3.1', handler: 'reportGenerator', permissions: ['READ', 'WRITE'], status: 'TESTED' },
];

const mockHandlers: Handler[] = [
  { id: 'h-001', name: 'searchPurchaseOrders', runtime: 'Node.js', timeout: '5s', memory: '256MB', tested: true },
  { id: 'h-002', name: 'supplierLookup', runtime: 'Node.js', timeout: '3s', memory: '128MB', tested: true },
  { id: 'h-003', name: 'ledgerReader', runtime: 'Python', timeout: '8s', memory: '512MB', tested: false },
  { id: 'h-004', name: 'reportGenerator', runtime: 'Node.js', timeout: '10s', memory: '256MB', tested: true },
];

const mockWorkflowNodes: WorkflowNode[] = [
  { id: 'n-start', label: 'Start', type: 'START' },
  { id: 'n-get-po', label: 'Get PO', type: 'TOOL' },
  { id: 'n-check-value', label: 'Check Value', type: 'CONDITION' },
  { id: 'n-auto', label: 'Auto Approve', type: 'ACTION' },
  { id: 'n-human', label: 'Human Approval', type: 'HUMAN' },
  { id: 'n-complete', label: 'Complete', type: 'END' },
];

const mockSwarmMembers: SwarmMember[] = [
  { agentId: 'coordinator', role: 'Coordinator', mode: 'SEQUENTIAL' },
  { agentId: 'data-fetcher', role: 'Data Fetcher', mode: 'PARALLEL' },
  { agentId: 'researcher', role: 'Researcher', mode: 'PARALLEL' },
  { agentId: 'synthesizer', role: 'Synthesizer', mode: 'SEQUENTIAL' },
];

const nodeTypeStyles: Record<string, string> = {
  START: 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300',
  END: 'bg-rose-950/40 border-rose-500/40 text-rose-300',
  TOOL: 'bg-sky-950/40 border-sky-500/40 text-sky-300',
  CONDITION: 'bg-amber-950/40 border-amber-500/40 text-amber-300',
  ACTION: 'bg-violet-950/40 border-violet-500/40 text-violet-300',
  HUMAN: 'bg-orange-950/40 border-orange-500/40 text-orange-300',
};

/* ── Sub-Sections Navigation ──────────────────────────────────── */
const buildSections: { id: BuildSection; label: string; icon: string; color: string; tooltip: string }[] = [
  { id: 'AGENTS', label: 'الوكلاء (Agents)', icon: '🤖', color: 'bg-violet-600', tooltip: 'الوكلاء الأذكياء: خبراء افتراضيون يتم تزويدهم بمهارات وأدوات محددة للقيام بوظائف مخصصة.' },
  { id: 'SKILLS', label: 'المهارات (Skills)', icon: '🧩', color: 'bg-amber-600', tooltip: 'المهارات: خبرات عمل خطوة بخطوة يمكن إعادة استخدامها بين أكثر من وكيل ذكي.' },
  { id: 'TOOLS', label: 'الأدوات (Tools)', icon: '🔧', color: 'bg-emerald-600', tooltip: 'الأدوات التنفيذية: برامج واستعلامات تمكّن الوكيل من القراءة أو الكتابة في الأنظمة والـ ERP.' },
  { id: 'HANDLERS', label: 'المشغلات (Handlers)', icon: '⚙️', color: 'bg-slate-600', tooltip: 'المشغلات البرمجية: الأكواد الفنية المباشرة التي تنفذ عمل الأدوات في البيئة المعزولة.' },
  { id: 'WORKFLOWS', label: 'مسارات العمل (Workflows)', icon: '🔀', color: 'bg-orange-600', tooltip: 'مسارات العمل الرقمية: مسارات العمل المنطقية والموافقات المشروطة بين عدة خطوات.' },
  { id: 'SWARMS', label: 'الأسراب التشغيلية (Swarms)', icon: '🕸', color: 'bg-rose-600', tooltip: 'الأسراب التشغيلية: فريق عمل تعاوني متكامل من وكلاء أذكياء ينفذون أهدافاً استراتيجية معقدة.' },
];

/* ── Main Component ───────────────────────────────────────────── */
export interface WorkspaceBuildProps {
  initialSection?: BuildSection;
  projectId?: string;
  organizationId?: string;
  hideSectionTabs?: boolean;
}

export const WorkspaceBuild: React.FC<WorkspaceBuildProps> = ({
  initialSection,
  projectId,
  organizationId,
  hideSectionTabs = false,
}) => {
  const [activeSection, setActiveSection] = useState<BuildSection>(initialSection ?? 'AGENTS');

  // Synchronize activeSection with initialSection prop updates
  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
    }
  }, [initialSection]);

  // Agents State & Modals
  const [agentsList, setAgentsList] = useState<AgentItem[]>([]);
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Wizard Modal
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [wizardAgent, setWizardAgent] = useState<AgentItem | null>(null);

  // Governance Modal / Overlay
  const [isGovernanceOpen, setIsGovernanceOpen] = useState(false);

  // Sandbox Test Modal
  const [isSandboxOpen, setIsSandboxOpen] = useState(false);
  const [sandboxAgent, setSandboxAgent] = useState<any | null>(null);

  // Fetch Live Agents from Supabase API (محكومة بسياق المشروع)
  const fetchLiveAgents = async () => {
    setLoadingAgents(true);
    setFetchError(null);
    try {
      const params = new URLSearchParams();
      if (projectId) params.set('projectId', projectId);
      if (organizationId) params.set('organizationId', organizationId);
      const queryString = params.toString();
      const url = queryString ? `/api/admin/agents?${queryString}` : '/api/admin/agents';

      // ترميز الترويسات لتفادي خطأ المتصفح non-ISO-8859-1 عند وجود نصوص عربية
      const headers: Record<string, string> = {};
      if (projectId) {
        headers['x-project-id'] = encodeURIComponent(projectId);
      }
      if (organizationId) {
        headers['x-organization-id'] = encodeURIComponent(organizationId);
      }

      const res = await fetch(url, { headers });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.agents)) {
        const formatted: AgentItem[] = data.agents.map((a: any) => ({
          id: a.agent_id || a.id || a.agent_key,
          agent_key: a.agent_key,
          display_name: a.display_name || a.agent_key,
          name: a.display_name || a.agent_key,
          version: a.version_label || `v${a.version_major || 1}.${a.version_minor || 0}`,
          version_label: a.version_label || `v${a.version_major || 1}.${a.version_minor || 0}`,
          role: a.role,
          category: a.category,
          default_model: a.default_model || 'gemini-2.5-flash',
          model: a.default_model || 'gemini-2.5-flash',
          description: a.description || a.sop,
          mission: a.description || a.sop || 'وكيل ذكي مخصص لمعالجة وحوكمة العمليات',
          sop: a.sop,
          skills: a.skills || (a.role ? [a.role] : ['Business Capability']),
          tools: a.allowed_tools || [],
          allowed_tools: a.allowed_tools || [],
          status: 'TESTED',
          avatar_emoji: a.avatar_emoji || '🤖',
          avatar_url: a.avatar_url,
          agent_color: a.agent_color || '#6366f1',
        }));
        setAgentsList(formatted);
      } else {
        setAgentsList([]);
        setFetchError(data.error || 'تعذر تحميل قائمة الوكلاء الحقيقية من Zoon Core');
      }
    } catch (err: any) {
      console.warn('[WorkspaceBuild] Failed to fetch live agents from API:', err);
      setAgentsList([]);
      setFetchError(err.message || 'فشل الاتصال بالخادم لجلب الوكلاء');
    } finally {
      setLoadingAgents(false);
    }
  };

  // Skills & Tools Live State
  const [skillsList, setSkillsList] = useState<any[]>([]);
  const [toolsList, setToolsList] = useState<any[]>([]);
  const [loadingSkills, setLoadingSkills] = useState(false);
  const [loadingTools, setLoadingTools] = useState(false);

  const fetchLiveSkills = async () => {
    setLoadingSkills(true);
    try {
      const params = new URLSearchParams();
      if (projectId) params.set('projectId', projectId);
      const res = await fetch(`/api/zoon/skills?${params.toString()}`);
      const data = await res.json();
      if (Array.isArray(data)) setSkillsList(data);
    } catch (err) {
      console.warn('[WorkspaceBuild] Failed to fetch live skills:', err);
    } finally {
      setLoadingSkills(false);
    }
  };

  const fetchLiveTools = async () => {
    setLoadingTools(true);
    try {
      const params = new URLSearchParams();
      if (projectId) params.set('projectId', projectId);
      const res = await fetch(`/api/zoon/functions?${params.toString()}`);
      const data = await res.json();
      if (Array.isArray(data)) setToolsList(data);
    } catch (err) {
      console.warn('[WorkspaceBuild] Failed to fetch live tools:', err);
    } finally {
      setLoadingTools(false);
    }
  };

  useEffect(() => {
    fetchLiveAgents();
    fetchLiveSkills();
    fetchLiveTools();
  }, [projectId]);

  useEffect(() => {
    if (activeSection === 'SKILLS') fetchLiveSkills();
    if (activeSection === 'TOOLS') fetchLiveTools();
    if (activeSection === 'AGENTS') fetchLiveAgents();
  }, [activeSection]);

  const handleOpenNewWizard = () => {
    setWizardAgent(null);
    setIsWizardOpen(true);
  };

  const handleEditWizard = (agent: AgentItem) => {
    setWizardAgent(agent);
    setIsWizardOpen(true);
  };

  const handleOpenSandbox = (agent: AgentItem) => {
    setSandboxAgent({
      ...agent,
      display_name: agent.display_name || agent.name,
      agent_key: agent.agent_key || agent.id,
      avatar_emoji: agent.avatar_emoji || '🤖',
      allowed_tools: agent.allowed_tools || agent.tools || [],
    });
    setIsSandboxOpen(true);
  };

  return (
    <TooltipProvider delayDuration={150}>
      <div className="space-y-5" dir="rtl">
        {/* ── Sub-Section Tabs Bar ───────────────────────────────── */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/60 p-2 rounded-2xl border border-slate-800">
          {!hideSectionTabs ? (
            <div className="flex flex-wrap gap-2">
              {buildSections.map(s => (
                <Tooltip key={s.id}>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => setActiveSection(s.id)}
                      className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-all ${activeSection === s.id
                        ? `${s.color} text-white border-transparent shadow-lg`
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                        }`}
                    >
                      <span>{s.icon}</span>
                      <span>{s.label}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-xs bg-slate-900 border border-slate-700 text-slate-200 text-xs p-3 shadow-xl leading-relaxed text-right dir-rtl">
                    <p className="font-bold text-white mb-1">{s.icon} {s.label}</p>
                    <p className="text-[11px] text-slate-300">{s.tooltip}</p>
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2.5 px-3 py-1">
              <span className="text-xl">
                {buildSections.find(s => s.id === activeSection)?.icon || '⚙️'}
              </span>
              <div>
                <span className="text-xs font-black text-white block">
                  {buildSections.find(s => s.id === activeSection)?.label || activeSection}
                </span>
                <span className="text-[10px] text-slate-400">
                  الاستوديو المتقدم المتخصص · تحرير واختبار المكون
                </span>
              </div>
              <Badge variant="outline" className="text-[9px] bg-purple-500/15 text-purple-300 border-purple-500/30 font-mono mr-2">
                Focused Studio
              </Badge>
            </div>
          )}

          {/* Global Quick Action Buttons & Sovereign Badge */}
          <div className="flex items-center gap-2">
            <EntitlementStatusBadge />

            <Button
              size="sm"
              onClick={() => setIsGovernanceOpen(prev => !prev)}
              className={`text-xs font-bold rounded-xl gap-1.5 transition-all ${isGovernanceOpen
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/40'
                : 'bg-slate-800 hover:bg-slate-700 text-purple-300 border border-purple-500/30'
                }`}
            >
              <span>⚖️ {isGovernanceOpen ? 'إغلاق منصة الحوكمة' : 'منصة الحوكمة والسياسات'}</span>
            </Button>

            <Button
              size="sm"
              onClick={handleOpenNewWizard}
              className="bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs rounded-xl gap-1.5 shadow-lg shadow-violet-900/40"
            >
              <span>✨ معالج الوكيل الجديد (Agent Wizard)</span>
            </Button>
          </div>
        </div>

        {/* ── Governance Platform Overlay Mode ──────────────────────── */}
        {isGovernanceOpen && (
          <div className="p-5 rounded-3xl bg-slate-900/90 border border-purple-500/40 shadow-2xl space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-3">
                <span className="text-2xl">⚖️</span>
                <div>
                  <h3 className="text-sm font-black text-white">منصة حوكمة الأدوار والسياسات المؤسسية (Agent Governance Platform)</h3>
                  <p className="text-xs text-slate-400 mt-0.5">تحديد المهام المسموحة، الممنوعات الحتمية، سقف الصلاحيات، وسياسات الموافقة البشرية</p>
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => setIsGovernanceOpen(false)} className="text-xs border-slate-700 text-slate-300 rounded-xl">
                إغلاق ✖
              </Button>
            </div>
            <AgentSystemConfig />
          </div>
        )}

        {/* ── AGENTS ───────────────────────────────────────────────── */}
        {activeSection === 'AGENTS' && !isGovernanceOpen && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <span>🤖</span> Registered Intelligent Agents
                  <Badge className="bg-violet-500/20 text-violet-300 border border-violet-500/30 text-[10px] font-mono">
                    {agentsList.length} Active Agents
                  </Badge>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Agent = Intent + Persona + Skills + Tools + Governance Policy. الوكيل محكوم حتمياً بدور المنظومة وسقف الصلاحيات.
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => setIsGovernanceOpen(true)}
                  className="bg-purple-600/20 border border-purple-500/30 text-purple-300 hover:bg-purple-600/30 font-bold text-xs rounded-xl gap-2"
                >
                  <span>⚖️ إدارة سياسات الحوكمة</span>
                </Button>
                <Button
                  size="sm"
                  onClick={handleOpenNewWizard}
                  className="bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs rounded-xl gap-2 shadow-lg shadow-violet-900/30"
                >
                  <span>✨ + Agent Wizard</span>
                </Button>
              </div>
            </div>

            {loadingAgents && (
              <div className="p-8 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-center gap-3 text-xs text-violet-300 animate-pulse">
                <span className="w-4 h-4 rounded-full border-2 border-violet-400 border-t-transparent animate-spin" />
                <span>جاري تحميل قائمة الوكلاء المسجلين حياً من Zoon Core...</span>
              </div>
            )}

            {!loadingAgents && fetchError && (
              <div className="p-5 rounded-2xl bg-rose-950/30 border border-rose-500/40 text-xs text-rose-300 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-2">
                    <span>❌</span> فشل تحميل الوكلاء الحقيقيين من Zoon Core
                  </span>
                  <Button size="sm" onClick={fetchLiveAgents} className="bg-rose-900/40 hover:bg-rose-800/60 text-rose-200 border border-rose-500/30 text-[11px] rounded-xl">
                    إعادة المحاولة 🔄
                  </Button>
                </div>
                <p className="text-[11px] text-rose-400/80 font-mono">{fetchError}</p>
              </div>
            )}

            {!loadingAgents && !fetchError && agentsList.length === 0 && (
              <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-violet-500/10 border border-violet-500/20 text-2xl flex items-center justify-center mx-auto">
                  🤖
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">لا يوجد وكلاء مسجلون حالياً في قاعدة البيانات</h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                    قم بإنشاء وتدريب وكيلك الأول باستخدام معالج الوكيل الذكي (Agent Wizard) لربطه ببيانات المؤسسة وسلسلة الأدوات الحقيقية.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={handleOpenNewWizard}
                  className="bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs rounded-xl gap-2 shadow-lg shadow-violet-900/30 mt-2"
                >
                  <span>✨ إنشاء وكيل جديد الآن</span>
                </Button>
              </div>
            )}

            {!loadingAgents && !fetchError && agentsList.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {agentsList.map(agent => (
                  <div key={agent.id} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 hover:border-violet-500/40 transition-all shadow-xl group">
                    {/* Agent Card Header */}
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-10 h-10 rounded-2xl flex items-center justify-center text-xl shadow-md border border-white/10 shrink-0 overflow-hidden"
                          style={{ background: (agent.agent_color || '#6366f1') + '25' }}
                        >
                          {agent.avatar_url ? (
                            <img src={agent.avatar_url} alt={agent.display_name} className="w-full h-full object-cover" />
                          ) : (
                            agent.avatar_emoji || '🤖'
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-black text-white">{agent.display_name || agent.name}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge className="bg-violet-500/20 text-violet-300 border border-violet-500/30 text-[10px] font-mono">
                              {agent.version || agent.version_label || 'v1.0'}
                            </Badge>
                            <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px]">
                              ● {agent.status || 'TESTED'}
                            </Badge>
                            {agent.role && (
                              <Badge className="bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px] font-mono">
                                {agent.role}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono bg-slate-950 text-slate-400 px-2 py-1 rounded-lg border border-slate-800">
                        {agent.agent_key}
                      </span>
                    </div>

                    {/* Info Rows */}
                    <div className="space-y-1.5 text-xs">
                      <div className="flex gap-2">
                        <span className="text-slate-500 w-16 shrink-0 font-bold">Mission</span>
                        <span className="text-slate-200 line-clamp-2">{agent.mission || agent.description}</span>
                      </div>
                      <div className="flex gap-2">
                        <span className="text-slate-500 w-16 shrink-0 font-bold">Model</span>
                        <span className="text-slate-300 font-mono text-[11px]">{agent.default_model || agent.model}</span>
                      </div>
                    </div>

                    {/* Tools & Capabilities */}
                    <div className="space-y-1 text-xs">
                      <p className="text-slate-500 font-bold">Allowed System Tools</p>
                      <div className="flex flex-wrap gap-1">
                        {(agent.allowed_tools || agent.tools || []).map(t => (
                          <span key={t} className="text-[10px] bg-slate-950 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-lg font-mono">
                            🔧 {t}
                          </span>
                        ))}
                        {(!agent.allowed_tools || agent.allowed_tools.length === 0) && (
                          <span className="text-slate-500 italic text-[11px]">No tools declared</span>
                        )}
                      </div>
                    </div>

                    {/* Governance Policy Badges */}
                    <div className="space-y-1 text-xs border-t border-slate-800 pt-2.5">
                      <p className="text-slate-400 font-bold flex items-center justify-between">
                        <span>Governance Policy Active</span>
                        <span className="text-[10px] text-purple-400 font-mono">Deny By Default</span>
                      </p>
                      <div className="grid grid-cols-2 gap-1 text-[11px] font-mono">
                        <p className="text-emerald-400">✓ Allowed Tasks Ceiling</p>
                        <p className="text-emerald-400">✓ Absolute Forbidden Rules</p>
                        <p className="text-emerald-400">✓ Human Approval Triggers</p>
                        <p className="text-emerald-400">✓ RAG Memory Policy</p>
                      </div>
                    </div>

                    {/* Card Actions */}
                    <div className="flex gap-2 pt-1">
                      <Button
                        size="sm"
                        onClick={() => handleOpenSandbox(agent)}
                        className="text-[11px] flex-1 bg-violet-700 hover:bg-violet-600 text-white rounded-xl font-bold gap-1 shadow-md shadow-violet-900/30"
                      >
                        <span>🚀 Test Sandbox</span>
                      </Button>

                      <Button
                        size="sm"
                        onClick={() => handleEditWizard(agent)}
                        className="text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl font-bold gap-1"
                      >
                        <span>🪄 Edit Wizard</span>
                      </Button>

                      <Button
                        size="sm"
                        onClick={() => setIsGovernanceOpen(true)}
                        className="text-[11px] bg-purple-900/30 hover:bg-purple-800/40 text-purple-300 border border-purple-500/30 rounded-xl font-bold"
                      >
                        <span>⚖️ Policy</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── SKILLS ───────────────────────────────────────────────── */}
        {activeSection === 'SKILLS' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <span>🧩</span> المهارات المسجلة بالمشروع (Project Skills)
                  <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-mono">
                    {skillsList.length > 0 ? `${skillsList.length} Live Skills` : 'Template Skills'}
                  </Badge>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">تسلسل خطوات إجرائية محددة وقابلة لإعادة الاستخدام بين أكثر من وكيل ذكي.</p>
              </div>
              <Button size="sm" onClick={() => fetchLiveSkills()} className="bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-xl">
                🔄 تحديث المهارات
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(skillsList.length > 0 ? skillsList : mockSkills).map((skill: any) => (
                <div key={skill.id} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 hover:border-amber-500/30 transition-all shadow-lg">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-black text-white">{skill.name}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-mono">
                          {skill.version || 'v1.0'}
                        </Badge>
                        <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px]">
                          ● {skill.is_active !== false ? 'Active' : 'Draft'}
                        </Badge>
                        {skill.project_id && (
                          <Badge variant="outline" className="text-[9px] border-amber-500/30 text-amber-300 font-mono">
                            Project Scoped
                          </Badge>
                        )}
                      </div>
                    </div>
                    <span className="text-2xl">🧩</span>
                  </div>
                  <p className="text-xs text-slate-300 line-clamp-2">{skill.description || 'مهارة تخصصية لإنجاز المهام'}</p>
                  {skill.steps && Array.isArray(skill.steps) && (
                    <div>
                      <p className="text-[11px] text-slate-500 font-bold mb-1">الخطوات الإجرائية:</p>
                      <div className="space-y-1">
                        {skill.steps.map((step: any, i: number) => (
                          <div key={i} className="flex items-center gap-2 text-xs text-slate-300">
                            <span className="text-amber-500 font-bold w-4">{i + 1}.</span>
                            <span>{typeof step === 'string' ? step : step.name || JSON.stringify(step)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {skill.ai_skill_functions && Array.isArray(skill.ai_skill_functions) && skill.ai_skill_functions.length > 0 && (
                    <div>
                      <p className="text-[11px] text-slate-500 font-bold">الأدوات المرتبطة بالمهارة:</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {skill.ai_skill_functions.map((fn: any) => (
                          <span key={fn.id || fn.name} className="text-[10px] bg-slate-950 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-lg font-mono">
                            🔧 {fn.label || fn.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── TOOLS ────────────────────────────────────────────────── */}
        {activeSection === 'TOOLS' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <span>🔧</span> الأدوات التنفيذية الحية (Live Execution Tools)
                  <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono">
                    {toolsList.length > 0 ? `${toolsList.length} Live Tools` : 'Template Tools'}
                  </Badge>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">أدوات برمجية وحسابية محددة العقد تنفذ مهام دقيقة داخل ساندبوكس المشروع.</p>
              </div>
              <Button size="sm" onClick={() => fetchLiveTools()} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl">
                🔄 تحديث الأدوات
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(toolsList.length > 0 ? toolsList : mockTools).map((tool: any) => (
                <div key={tool.id} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 hover:border-emerald-500/30 transition-all shadow-lg">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-black text-white">{tool.label || tool.name}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono">
                          {tool.version || 'v1.0'}
                        </Badge>
                        <Badge className="text-[10px] border bg-sky-500/20 text-sky-300 border-sky-500/30">
                          {tool.status || (tool.is_active ? 'ACTIVE' : 'TESTED')}
                        </Badge>
                        {tool.project_id && (
                          <Badge variant="outline" className="text-[9px] border-emerald-500/30 text-emerald-300 font-mono">
                            Project Scoped
                          </Badge>
                        )}
                      </div>
                    </div>
                    <span className="text-2xl">🔧</span>
                  </div>
                  <p className="text-xs text-slate-300 line-clamp-2">{tool.description || 'أداة كودية لتنفيذ العمليات'}</p>
                  <div className="space-y-1 text-xs">
                    <div className="flex gap-2">
                      <span className="text-slate-500 font-bold w-24">Handler / Key</span>
                      <span className="text-slate-300 font-mono">{tool.handler || tool.name}</span>
                    </div>
                    <div className="flex gap-2">
                      <span className="text-slate-500 font-bold w-24">Permissions</span>
                      <div className="flex gap-1">
                        {(tool.permissions || ['READ', 'SANDBOX_EXEC']).map((p: string) => (
                          <Badge key={p} className="text-[10px] border bg-emerald-500/20 text-emerald-300 border-emerald-500/30">
                            {p}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <span className="text-slate-500 font-bold w-24">Runtime</span>
                      <span className="text-slate-300 font-mono">{tool.type || 'internal'} (Sandbox Guarded)</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── HANDLERS ─────────────────────────────────────────────── */}
        {activeSection === 'HANDLERS' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-white">⚙️ Handlers</h3>
                <p className="text-xs text-slate-400 mt-0.5">Handler = Technical execution implementation. منطقة تقنية للمبرمج — Handler ليس Business Capability.</p>
              </div>
              <Button size="sm" className="bg-slate-600 hover:bg-slate-500 text-white font-bold text-xs rounded-xl">+ New Handler</Button>
            </div>
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-400 text-center">
              <span className="text-violet-400">Agent</span>
              <span className="text-slate-600"> → </span>
              <span className="text-amber-400">Skill</span>
              <span className="text-slate-600"> → </span>
              <span className="text-emerald-400">Tool</span>
              <span className="text-slate-600"> → </span>
              <span className="text-sky-400">Handler</span>
              <span className="text-slate-600"> → </span>
              <span className="text-purple-400">Connection</span>
              <span className="text-slate-600"> → </span>
              <span className="text-rose-400">Data</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {mockHandlers.map(h => (
                <div key={h.id} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 hover:border-slate-700 transition-all">
                  <div className="flex items-start justify-between">
                    <p className="text-sm font-black text-white font-mono">{h.name}</p>
                    <div className="flex items-center gap-2">
                      {h.tested && <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px]">✓ Tested</Badge>}
                      <span className="text-xl">⚙️</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[{ label: 'Runtime', value: h.runtime }, { label: 'Timeout', value: h.timeout }, { label: 'Memory', value: h.memory }].map(s => (
                      <div key={s.label} className="bg-slate-950 rounded-xl p-2 border border-slate-800">
                        <p className="text-[10px] text-slate-500">{s.label}</p>
                        <p className="text-xs font-bold text-white">{s.value}</p>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-0.5 text-[11px] text-slate-400">
                    <p>✓ Sandboxed</p>
                    {h.tested && <p>✓ Integration tested</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── WORKFLOWS ────────────────────────────────────────────── */}
        {activeSection === 'WORKFLOWS' && <WorkspaceWorkflowStudio />}

        {/* ── SWARMS ───────────────────────────────────────────────── */}
        {activeSection === 'SWARMS' && <WorkspaceSwarmStudio />}

        {/* ── 1. Agent Builder 7-Step AI Co-Pilot Wizard Modal ─────── */}
        <AgentBuilderWizardModal
          isOpen={isWizardOpen}
          projectId={projectId}
          organizationId={organizationId}
          onClose={() => {
            setIsWizardOpen(false);
            setWizardAgent(null);
          }}
          onSuccess={() => {
            setIsWizardOpen(false);
            setWizardAgent(null);
            fetchLiveAgents();
            toast.success('تم إنشاء وتفعيل الوكيل الجديد وتحديث قائمة الوكلاء بنجاح! 🚀');
          }}
          initialAgent={wizardAgent}
        />

        {/* ── 2. Live Agent Test Sandbox Modal ────────────────────── */}
        <AgentTestSandboxModal
          agent={sandboxAgent}
          isOpen={isSandboxOpen}
          onClose={() => {
            setIsSandboxOpen(false);
            setSandboxAgent(null);
          }}
        />
      </div>
    </TooltipProvider>

  )
}

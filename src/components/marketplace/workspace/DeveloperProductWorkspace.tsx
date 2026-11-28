'use client';

import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { WorkspaceOverview } from './WorkspaceOverview';
import { WorkspaceConnections } from './WorkspaceConnections';
import { WorkspaceKnowledge } from './WorkspaceKnowledge';
import { WorkspaceBuild } from './WorkspaceBuild';
import { WorkspaceWorkflowStudio } from './WorkspaceWorkflowStudio';
import { WorkspaceSwarmStudio } from './WorkspaceSwarmStudio';
import { WorkspaceTestLab } from './WorkspaceTestLab';
import { WorkspaceExport } from './WorkspaceExport';
import { WorkspaceEvaluations, WorkspaceMarketplace } from './WorkspaceEvalAndMarketplace';
import { DeveloperCapabilityItem } from '@/components/marketplace/DeveloperPortalDashboard';
import { FirstCapabilityWizard } from './FirstCapabilityWizard';
import { RealDataWorkspacePanel } from '@/domains/bd-connect/RealDataWorkspacePanel';

/* ── Navigation Structure ─────────────────────────────────────── */
export type WorkspaceSection =
  | 'OVERVIEW'
  | 'FIRST_CAPABILITY_WIZARD'
  | 'PROJECT_SETTINGS'
  | 'CONNECTIONS'
  | 'LIVE_DATA'
  | 'KNOWLEDGE'
  | 'AGENTS'
  | 'SKILLS'
  | 'TOOLS'
  | 'HANDLERS'
  | 'WORKFLOWS'
  | 'SWARMS'
  | 'TEST_LAB'
  | 'EVALUATIONS'
  | 'TRACES'
  | 'VERSIONS'
  | 'EXPORT'
  | 'CERTIFICATION'
  | 'MARKETPLACE';

interface NavGroup {
  label: string;
  items: NavItem[];
}

interface NavItem {
  id: WorkspaceSection;
  label: string;
  icon: string;
  badge?: string;
  badgeColor?: string;
}

const navGroups: NavGroup[] = [
  {
    label: '',
    items: [
      { id: 'OVERVIEW', label: 'Overview', icon: '🏠' },
    ],
  },
  {
    label: 'PROJECT',
    items: [
      { id: 'PROJECT_SETTINGS', label: 'Project Settings', icon: '⚙️' },
    ],
  },
  {
    label: 'BUILD',
    items: [
      { id: 'FIRST_CAPABILITY_WIZARD', label: 'First Capability Wizard', icon: '⚡', badge: 'CG-1042', badgeColor: 'bg-purple-500/20 text-purple-300 font-bold' },
      { id: 'CONNECTIONS', label: 'Connections', icon: '🔌', badge: 'dev-*', badgeColor: 'bg-sky-500/20 text-sky-400' },
      { id: 'LIVE_DATA', label: 'Live Data (Neon)', icon: '🔴', badge: 'REAL', badgeColor: 'bg-emerald-500/20 text-emerald-400 font-bold' },
      { id: 'KNOWLEDGE', label: 'Knowledge', icon: '🧠', badge: 'Vault', badgeColor: 'bg-purple-500/20 text-purple-400' },
      { id: 'AGENTS', label: 'Agents', icon: '🤖' },
      { id: 'SKILLS', label: 'Skills', icon: '🧩' },
      { id: 'TOOLS', label: 'Tools', icon: '🔧' },
      { id: 'HANDLERS', label: 'Handlers', icon: '⚙️' },
      { id: 'WORKFLOWS', label: 'Workflows', icon: '🔀' },
      { id: 'SWARMS', label: 'Swarms', icon: '🕸' },
    ],
  },
  {
    label: 'VALIDATE',
    items: [
      { id: 'TEST_LAB', label: 'Test Lab', icon: '🧪' },
      { id: 'EVALUATIONS', label: 'Evaluations', icon: '📊' },
      { id: 'TRACES', label: 'Traces', icon: '🔎' },
    ],
  },
  {
    label: 'RELEASE',
    items: [
      { id: 'VERSIONS', label: 'Versions', icon: '📦' },
      { id: 'EXPORT', label: 'Export Boundary', icon: '🚀', badge: 'Gate', badgeColor: 'bg-emerald-500/20 text-emerald-400' },
      { id: 'CERTIFICATION', label: 'Certification', icon: '🔐' },
    ],
  },
  {
    label: 'ECOSYSTEM',
    items: [
      { id: 'MARKETPLACE', label: 'Marketplace', icon: '🏪' },
    ],
  },
];

/* ── Traces Panel (Enhanced with AWS AGENTPERF05 Metrics) ─────────────── */
export const TracesPanel: React.FC = () => {
  const traces = [
    {
      id: 'tr-9923',
      target: 'Purchase Order Approval Workflow (v2.1)',
      status: 'PASS',
      latency: '1.8s',
      time: '14:32:03',
      tools: 3,
      policy: 'PASS',
      criticalPath: '1.2s',
      parallelEfficiency: '84.5%',
      speedup: '2.8x',
      graphDepth: 7,
      handoffLatency: '340ms',
      serializationMs: 45,
      contextRetrievalMs: 80,
      authCheckMs: 15,
      statePayloadKb: '14.2 KB',
      redundantWork: '4.1%',
    },
    {
      id: 'tr-9922',
      target: 'Supplier Risk Swarm Execution',
      status: 'PASS',
      latency: '0.9s',
      time: '14:25:11',
      tools: 2,
      policy: 'PASS',
      criticalPath: '0.6s',
      parallelEfficiency: '91.0%',
      speedup: '3.1x',
      graphDepth: 4,
      handoffLatency: '180ms',
      serializationMs: 25,
      contextRetrievalMs: 40,
      authCheckMs: 10,
      statePayloadKb: '8.5 KB',
      redundantWork: '1.2%',
    },
    {
      id: 'tr-9921',
      target: 'SearchOrders Tool Pipeline',
      status: 'PASS',
      latency: '0.3s',
      time: '14:18:44',
      tools: 1,
      policy: 'PASS',
      criticalPath: '0.3s',
      parallelEfficiency: '100%',
      speedup: '1.0x',
      graphDepth: 2,
      handoffLatency: '0ms',
      serializationMs: 5,
      contextRetrievalMs: 10,
      authCheckMs: 5,
      statePayloadKb: '2.1 KB',
      redundantWork: '0%',
    },
  ];
  const [selected, setSelected] = useState(traces[0]);

  return (
    <div className="space-y-5 text-right" dir="rtl">
      <div>
        <h3 className="text-sm font-black text-white flex items-center gap-2">
          <span>🔎</span> Execution Traces & Performance Metrics
          <Badge className="bg-sky-500/20 text-sky-300 text-[10px]">AWS AGENTPERF05</Badge>
        </h3>
        <p className="text-xs text-slate-400 mt-0.5">
          سجل كامل للتنفيذ والمقاييس: Handoff Latency, Parallel Efficiency, Critical Path, Context Reference & State Payload.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="space-y-2">
          {traces.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelected(t)}
              className={`w-full text-right p-3.5 rounded-2xl border transition-all ${
                selected.id === t.id
                  ? 'bg-slate-800 border-violet-500/40 ring-1 ring-violet-500/30'
                  : 'bg-slate-900 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-slate-400">#{t.id}</span>
                <Badge
                  className={`text-[10px] border ${
                    t.status === 'PASS'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                  }`}
                >
                  {t.status}
                </Badge>
              </div>
              <p className="text-xs font-bold text-white mt-1">{t.target}</p>
              <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                {t.time} · Latency: {t.latency} · Speedup: {t.speedup}
              </p>
            </button>
          ))}
        </div>

        <div className="lg:col-span-2 p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-5">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-black text-white">Trace Breakdown #{selected.id}</h4>
            <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px]">
              ✓ Constitutional Policy Validated
            </Badge>
          </div>

          {/* Trace Execution Terminal */}
          <div className="bg-slate-950 rounded-xl border border-slate-800 p-4 space-y-1.5 font-mono text-[11px] dir-ltr text-left">
            {[
              `${selected.time} → [INPUT] User request received & Graph Validator checked`,
              `${selected.time} → [GRAPH] Execution Mode: HYBRID · Graph Depth: ${selected.graphDepth}`,
              `${selected.time} → [PARALLEL] Bounded Fan-Out active · Speedup: ${selected.speedup} · Critical Path: ${selected.criticalPath}`,
              `${selected.time} → [HANDOFF] ContextRef passed · Handoff Latency: ${selected.handoffLatency} (Auth: ${selected.authCheckMs}ms)`,
              `${selected.time} → [POLICY] Zoon Core Policy check: ${selected.policy}`,
              `${selected.time} → [RESULT] Output generated · State Payload: ${selected.statePayloadKb} · Evidence Attached`,
            ].map((line, i) => (
              <div
                key={i}
                className={
                  line.includes('POLICY')
                    ? 'text-amber-400'
                    : line.includes('RESULT')
                    ? 'text-sky-400'
                    : line.includes('PARALLEL') || line.includes('HANDOFF')
                    ? 'text-purple-300'
                    : 'text-slate-400'
                }
              >
                {line}
              </div>
            ))}
          </div>

          {/* Handoff Latency Breakdown Bar */}
          <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white flex items-center gap-1.5">
                <span>🤝</span> Handoff Latency Breakdown
              </span>
              <span className="font-mono text-purple-300 font-bold">{selected.handoffLatency} Total</span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-[10px] text-center font-mono">
              <div className="p-2 bg-slate-900 rounded-lg border border-slate-800">
                <span className="text-slate-500 block">Serialization</span>
                <span className="text-white font-bold">{selected.serializationMs}ms</span>
              </div>
              <div className="p-2 bg-slate-900 rounded-lg border border-slate-800">
                <span className="text-slate-500 block">Context Fetch</span>
                <span className="text-white font-bold">{selected.contextRetrievalMs}ms</span>
              </div>
              <div className="p-2 bg-slate-900 rounded-lg border border-slate-800">
                <span className="text-slate-500 block">Auth Check</span>
                <span className="text-emerald-400 font-bold">{selected.authCheckMs}ms</span>
              </div>
              <div className="p-2 bg-slate-900 rounded-lg border border-slate-800">
                <span className="text-slate-500 block">Payload Size</span>
                <span className="text-sky-300 font-bold">{selected.statePayloadKb}</span>
              </div>
            </div>
          </div>

          {/* Parallel Efficiency & Orchestration Metrics Grid */}
          <div className="grid grid-cols-4 gap-2 text-[11px]">
            {[
              { label: 'Critical Path', value: selected.criticalPath },
              { label: 'Parallel Efficiency', value: selected.parallelEfficiency },
              { label: 'Speedup Score', value: selected.speedup },
              { label: 'Redundant Work', value: selected.redundantWork },
            ].map((m) => (
              <div key={m.label} className="bg-slate-950 rounded-xl p-2.5 border border-slate-800 text-center">
                <p className="text-[10px] text-slate-500">{m.label}</p>
                <p className="text-white font-black mt-0.5 font-mono">{m.value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ── Project Settings Panel ──────────────────────────────────── */
export const ProjectSettingsPanel: React.FC<{ projectName: string; developerId: string }> = ({ projectName, developerId }) => (
  <div className="space-y-5">
    <div>
      <h3 className="text-sm font-black text-white">⚙️ Project Settings</h3>
      <p className="text-xs text-slate-400 mt-0.5">إعدادات المشروع والبيئة والمستأجر</p>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <h4 className="text-xs font-black text-slate-300 uppercase tracking-widest">Project Identity</h4>
        {[
          { label: 'Project Name', value: projectName || 'Developer Project' },
          { label: 'Developer ID', value: developerId },
          { label: 'Tenant Namespace', value: `dev-${developerId}` },
          { label: 'Environment', value: 'DEVELOPMENT' },
          { label: 'Version', value: 'v1.4.0-dev' },
        ].map(f => (
          <div key={f.label} className="flex gap-3">
            <span className="text-[11px] text-slate-500 font-bold w-36 shrink-0">{f.label}</span>
            <span className="text-[11px] text-white font-mono">{f.value}</span>
          </div>
        ))}
      </div>
      <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <h4 className="text-xs font-black text-slate-300 uppercase tracking-widest">Governance Defaults</h4>
        {[
          { label: 'Default Memory', value: 'SESSION' },
          { label: 'Max Agent Steps', value: '15' },
          { label: 'Sandbox Mode', value: 'STRICT' },
          { label: 'Cert Required', value: 'YES' },
          { label: 'Audit Level', value: 'FULL' },
        ].map(f => (
          <div key={f.label} className="flex gap-3">
            <span className="text-[11px] text-slate-500 font-bold w-36 shrink-0">{f.label}</span>
            <span className="text-[11px] text-white font-mono">{f.value}</span>
          </div>
        ))}
      </div>
    </div>
  </div>
);

/* ── Certification Panel ─────────────────────────────────────── */
export const CertificationPanel: React.FC = () => (
  <div className="space-y-5">
    <div>
      <h3 className="text-sm font-black text-white">🔐 C4 Certification</h3>
      <p className="text-xs text-slate-400 mt-0.5">عملية الاعتماد الرسمي بعد اكتمال التصدير والتوقيع</p>
    </div>
    <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-5">
      <div className="p-4 rounded-xl bg-amber-950/20 border border-amber-500/20 text-xs text-amber-300 space-y-1">
        <p className="font-black">BP-GATE.1 — Certification Gate</p>
        <p className="text-[11px] text-amber-200/80">الاعتماد يتطلب اجتياز كل فحوصات Export Boundary وتوقيع المانفيست بمفتاح المطور الرسمي.</p>
      </div>
      <div className="space-y-3">
        {[
          { step: '1. Export Complete', done: true },
          { step: '2. Manifest Signed (Ed25519)', done: true },
          { step: '3. Submit to C4 Review', done: false, active: true },
          { step: '4. Automated Security Scan', done: false },
          { step: '5. Human Review (optional)', done: false },
          { step: '6. Certification Issued', done: false },
          { step: '7. Published to Registry', done: false },
        ].map((s) => (
          <div key={s.step} className={`flex items-center gap-3 p-3 rounded-xl border text-xs font-bold ${
            s.done ? 'bg-emerald-950/20 border-emerald-500/20 text-emerald-300' :
            s.active ? 'bg-violet-950/30 border-violet-500/30 text-violet-300' :
            'bg-slate-950 border-slate-800 text-slate-600'
          }`}>
            <span className={`w-4 h-4 rounded-full border flex items-center justify-center text-[10px] shrink-0 ${
              s.done ? 'bg-emerald-500 border-emerald-400 text-slate-950' :
              s.active ? 'border-violet-400 animate-pulse' :
              'border-slate-700'
            }`}>{s.done ? '✓' : ''}</span>
            {s.step}
            {s.active && <span className="ml-auto text-[10px] text-violet-400">PENDING SUBMISSION</span>}
          </div>
        ))}
      </div>
      <Button className="w-full bg-violet-600 hover:bg-violet-500 text-white font-black rounded-xl">Submit for C4 Certification</Button>
    </div>
  </div>
);

/* ── Section Title Map ───────────────────────────────────────── */
const sectionTitles: Record<WorkspaceSection, string> = {
  OVERVIEW: 'Overview',
  FIRST_CAPABILITY_WIZARD: 'First Capability Wizard (CG-1042)',
  PROJECT_SETTINGS: 'Project Settings',
  CONNECTIONS: 'Developer Connections',
  LIVE_DATA: '🔴 Live Data — Neon PostgreSQL (Real)',
  KNOWLEDGE: 'Knowledge Vault',
  AGENTS: 'Agents',
  SKILLS: 'Skills',
  TOOLS: 'Tools',
  HANDLERS: 'Handlers',
  WORKFLOWS: 'Workflows',
  SWARMS: 'Swarms',
  TEST_LAB: 'Test Lab',
  EVALUATIONS: 'Evaluations',
  TRACES: 'Traces',
  VERSIONS: 'Versions',
  EXPORT: 'Export Boundary',
  CERTIFICATION: 'Certification',
  MARKETPLACE: 'Marketplace',
};

/* ── Main Component ───────────────────────────────────────────── */
interface DeveloperProductWorkspaceProps {
  developerId: string;
  projectName: string;
  capabilities: DeveloperCapabilityItem[];
}

export const DeveloperProductWorkspace: React.FC<DeveloperProductWorkspaceProps> = ({
  developerId,
  projectName,
  capabilities,
}) => {
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('OVERVIEW');

  const renderContent = () => {
    switch (activeSection) {
      case 'OVERVIEW':        return <WorkspaceOverview projectName={projectName} developerId={developerId} capabilities={capabilities} />;
      case 'FIRST_CAPABILITY_WIZARD': return <FirstCapabilityWizard developerId={developerId} onCancel={() => setActiveSection('OVERVIEW')} />;
      case 'PROJECT_SETTINGS': return <ProjectSettingsPanel projectName={projectName} developerId={developerId} />;
      case 'CONNECTIONS':     return <WorkspaceConnections />;
      case 'LIVE_DATA':       return (
        <RealDataWorkspacePanel
          connectionId="neon_test_db"
          connectionName="Neon Test DB — Sales & Purchasing"
        />
      );
      case 'KNOWLEDGE':       return <WorkspaceKnowledge />;
      case 'AGENTS':
      case 'SKILLS':
      case 'TOOLS':
      case 'HANDLERS':        return <WorkspaceBuild initialSection={activeSection as any} projectId={developerId} />;
      case 'WORKFLOWS':       return <WorkspaceWorkflowStudio />;
      case 'SWARMS':          return <WorkspaceSwarmStudio />;
      case 'TEST_LAB':        return <WorkspaceTestLab />;
      case 'EVALUATIONS':     return <WorkspaceEvaluations />;
      case 'TRACES':          return <TracesPanel />;
      case 'VERSIONS':
      case 'EXPORT':          return <WorkspaceExport />;
      case 'CERTIFICATION':   return <CertificationPanel />;
      case 'MARKETPLACE':     return <WorkspaceMarketplace />;
      default:                return null;
    }
  };

  return (
    <div className="flex gap-0 min-h-screen rounded-3xl overflow-hidden border border-slate-800 shadow-2xl">
      {/* ── LEFT SIDEBAR ──────────────────────────────────────── */}
      <aside className="w-56 shrink-0 bg-slate-950 border-r border-slate-800 flex flex-col">
        {/* Project Header */}
        <div className="p-4 border-b border-slate-800">
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">DEV ENVIRONMENT</span>
          </div>
          <p className="text-xs font-black text-white leading-tight">{projectName || 'Developer Project'}</p>
          <p className="text-[10px] font-mono text-slate-500 mt-0.5">dev-{developerId}</p>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-4">
          {navGroups.map(group => (
            <div key={group.label || 'root'}>
              {group.label && (
                <p className="text-[9px] font-black text-slate-600 uppercase tracking-widest px-2 mb-1">{group.label}</p>
              )}
              <div className="space-y-0.5">
                {group.items.map(item => (
                  <button
                    key={item.id}
                    onClick={() => setActiveSection(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[11px] font-bold transition-all text-left group ${
                      activeSection === item.id
                        ? 'bg-violet-600 text-white shadow-lg shadow-violet-900/40'
                        : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                    }`}
                  >
                    <span className="text-base w-5 text-center shrink-0">{item.icon}</span>
                    <span className="flex-1">{item.label}</span>
                    {item.badge && (
                      <span className={`text-[9px] px-1.5 py-0.5 rounded font-mono ${
                        activeSection === item.id ? 'bg-white/10 text-white' : item.badgeColor || 'bg-slate-800 text-slate-500'
                      }`}>{item.badge}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Status */}
        <div className="p-3 border-t border-slate-800 space-y-2">
          <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-slate-500">Build Progress</span>
              <span className="text-emerald-400 font-black">71%</span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-1">
              <div className="bg-emerald-500 h-1 rounded-full" style={{ width: '71%' }} />
            </div>
          </div>
          <div className="flex gap-1">
            <Badge className="text-[9px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 flex-1 justify-center">✓ Sandbox</Badge>
            <Badge className="text-[9px] bg-amber-500/20 text-amber-400 border border-amber-500/20 flex-1 justify-center">↑ Certify</Badge>
          </div>
        </div>
      </aside>

      {/* ── MAIN CONTENT ──────────────────────────────────────── */}
      <main className="flex-1 bg-slate-950/50 overflow-y-auto">
        {/* Topbar */}
        <div className="sticky top-0 z-10 bg-slate-950/90 backdrop-blur-md border-b border-slate-800 px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-base">{navGroups.flatMap(g => g.items).find(i => i.id === activeSection)?.icon}</span>
            <h2 className="text-sm font-black text-white">{sectionTitles[activeSection]}</h2>
          </div>
          <div className="flex items-center gap-2">
            <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono">Tenant: dev-{developerId}</Badge>
            <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/20 text-[10px]">⚖️ Constitutional Mode ON</Badge>
          </div>
        </div>

        {/* Content Area */}
        <div className="p-6">
          {renderContent()}
        </div>
      </main>
    </div>
  );
};

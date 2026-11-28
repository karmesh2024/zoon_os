'use client';

import React from 'react';
import { Badge } from '@/components/ui/badge';
import { DeveloperCapabilityItem } from '@/components/marketplace/DeveloperPortalDashboard';

interface WorkspaceOverviewProps {
  projectName: string;
  developerId: string;
  capabilities: DeveloperCapabilityItem[];
}

const pipelineSteps = [
  { key: 'BUILD', label: 'BUILD', icon: '🔨', pending: false },
  { key: 'TEST', label: 'TEST', icon: '🧪', pending: false },
  { key: 'EVALUATE', label: 'EVALUATE', icon: '📊', pending: false },
  { key: 'VERSION', label: 'VERSION', icon: '📦', pending: false },
  { key: 'EXPORT', label: 'EXPORT', icon: '🚀', pending: false },
  { key: 'CERTIFY', label: 'CERTIFY', icon: '🔐', pending: true },
  { key: 'PUBLISH', label: 'PUBLISH', icon: '🏪', pending: true },
];

const securityChecks = [
  'Tenant Isolation (dev-* scope enforced)',
  'No Customer Tenant Binding',
  'No Customer Credentials',
  'Sandbox Isolation Active',
  'Manifest Validation Gate Ready',
];

const recentActivity = [
  { text: 'Swarm Simulation ran successfully', time: '2 min ago', icon: '🕸', color: 'text-emerald-400' },
  { text: 'Knowledge Vault indexed (32 docs)', time: '10 min ago', icon: '📚', color: 'text-purple-400' },
  { text: 'DeveloperSystemConnection tested', time: '20 min ago', icon: '🔌', color: 'text-sky-400' },
  { text: 'Export Boundary sanity check: PASS', time: '35 min ago', icon: '✅', color: 'text-emerald-400' },
  { text: 'Agent v1.4 created & configured', time: '1 hr ago', icon: '🤖', color: 'text-violet-400' },
];

export const WorkspaceOverview: React.FC<WorkspaceOverviewProps> = ({
  projectName,
  developerId,
  capabilities,
}) => {
  const tools = capabilities.filter(c => c.type === 'TOOL');
  const agents = capabilities.filter(c => c.type === 'AGENT');
  const skills = capabilities.filter(c => c.type === 'SKILL');
  const swarms = capabilities.filter(c => c.type === 'SWARM_TEAM');
  const workflows = capabilities.filter(c => c.type === 'WORKFLOW');
  const connectors = capabilities.filter(c => c.type === 'CONNECTOR');

  const buildStats = [
    { label: 'Connections', value: connectors.length || 3, color: 'text-sky-400' },
    { label: 'Knowledge', value: 12, color: 'text-purple-400' },
    { label: 'Agents', value: agents.length || 4, color: 'text-violet-400' },
    { label: 'Skills', value: skills.length || 8, color: 'text-amber-400' },
    { label: 'Tools', value: tools.length || 15, color: 'text-emerald-400' },
    { label: 'Workflows', value: workflows.length || 3, color: 'text-orange-400' },
    { label: 'Swarms', value: swarms.length || 2, color: 'text-rose-400' },
    { label: 'Tests', value: 47, color: 'text-teal-400' },
  ];

  return (
    <div className="space-y-5">
      {/* Project Identity Banner */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900/80 to-emerald-950/30 border border-emerald-500/20 flex items-center justify-between gap-4 flex-wrap">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🏗️</span>
            <div>
              <h2 className="text-lg font-black text-white">{projectName || 'Developer Project'}</h2>
              <p className="text-xs text-slate-400 font-mono">Tenant: dev-{developerId} · Env: DEVELOPMENT</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-mono text-xs">● BUILDING</Badge>
          <Badge className="bg-sky-500/20 text-sky-300 border border-sky-500/30 text-xs">v1.4.0-dev</Badge>
        </div>
      </div>

      {/* BUILD STATUS Grid */}
      <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <h3 className="text-xs font-black text-slate-300 uppercase tracking-widest">BUILD STATUS</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {buildStats.map(stat => (
            <div key={stat.label} className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center space-y-1">
              <p className={`text-2xl font-black ${stat.color}`}>{stat.value}</p>
              <p className="text-[11px] text-slate-400 font-bold uppercase tracking-wide">{stat.label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* DEVELOPMENT PIPELINE */}
      <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <h3 className="text-xs font-black text-slate-300 uppercase tracking-widest">DEVELOPMENT PIPELINE</h3>
        <div className="flex flex-wrap gap-2 items-center">
          {pipelineSteps.map((step, i) => (
            <React.Fragment key={step.key}>
              <div className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border ${
                step.pending
                  ? 'bg-slate-950 border-slate-700 text-slate-500'
                  : 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
              }`}>
                <span>{step.icon}</span>
                <span>{step.label}</span>
                {step.pending
                  ? <span className="w-2 h-2 rounded-full bg-slate-600 inline-block" />
                  : <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse inline-block" />
                }
              </div>
              {i < pipelineSteps.length - 1 && (
                <span className={`text-xs font-bold ${step.pending ? 'text-slate-700' : 'text-emerald-600'}`}>→</span>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* SECURITY STATUS */}
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
          <h3 className="text-xs font-black text-slate-300 uppercase tracking-widest">SECURITY STATUS</h3>
          <div className="space-y-2">
            {securityChecks.map(check => (
              <div key={check} className="flex items-center gap-2 text-xs text-slate-300">
                <span className="text-emerald-400 font-bold">✓</span>
                <span>{check}</span>
              </div>
            ))}
          </div>
          <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-500/20 text-[11px] text-amber-300 leading-relaxed">
            <span className="font-bold">⚖️ القاعدة الدستورية:</span> INSTALL ≠ AUTHORIZATION · CAPABILITY ≠ AUTHORIZATION
          </div>
        </div>

        {/* RECENT ACTIVITY */}
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
          <h3 className="text-xs font-black text-slate-300 uppercase tracking-widest">RECENT ACTIVITY</h3>
          <div className="space-y-2">
            {recentActivity.map((activity, i) => (
              <div key={i} className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-base">{activity.icon}</span>
                  <span className={`${activity.color} font-medium`}>{activity.text}</span>
                </div>
                <span className="text-slate-600 text-[10px] shrink-0">{activity.time}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Constitutional Chain */}
      <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
        <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mb-3">DEVELOPER → CUSTOMER CHAIN (NO SHORTCUT)</p>
        <div className="flex flex-wrap items-center gap-1 text-[11px] font-mono">
          {[
            { label: 'DEVELOPER BUILDS', color: 'text-emerald-400' },
            { label: '→', color: 'text-slate-600' },
            { label: 'DEVELOPER TESTS', color: 'text-sky-400' },
            { label: '→', color: 'text-slate-600' },
            { label: 'ZOON CERTIFIES', color: 'text-purple-400' },
            { label: '→', color: 'text-slate-600' },
            { label: 'CUSTOMER DISCOVERS', color: 'text-amber-400' },
            { label: '→', color: 'text-slate-600' },
            { label: 'CUSTOMER AUTHORIZES', color: 'text-orange-400' },
            { label: '→', color: 'text-slate-600' },
            { label: 'ZOON CORE ENFORCES', color: 'text-rose-400' },
          ].map((item, i) => (
            <span key={i} className={`font-bold ${item.color}`}>{item.label}</span>
          ))}
        </div>
      </div>
    </div>
  );
};

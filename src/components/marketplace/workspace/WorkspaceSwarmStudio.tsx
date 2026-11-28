'use client';

import React, { useState, useCallback, useRef, useMemo } from 'react';
import ReactFlow, {
  ReactFlowProvider,
  addEdge,
  useNodesState,
  useEdgesState,
  Controls,
  Background,
  BackgroundVariant,
  MiniMap,
  Handle,
  Position,
  type Node,
  type Edge,
  type Connection,
  type NodeTypes,
  type OnConnect,
  MarkerType,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ORCHESTRATION_LIMITS } from '@/core/orchestration/orchestration-limits';
import { validateSwarmGraph, type SwarmDefinition } from '@/core/orchestration/swarm-validator';
import { ArtifactSafetyScanner } from '@/core/orchestration/artifact-safety-scanner';
import { PersistentDraftService } from '@/core/orchestration/persistent-draft-service';
import { CANON_AGENT_REGISTRY, type AgentRegistryEntry } from '@/core/orchestration/agent-registry-contract';
import { EffectiveGovernanceEvaluator } from '@/core/orchestration/effective-governance-evaluator';
import { EntitlementStatusBadge } from './EntitlementStatusBadge';


/* ════════════════════════════════════════════════════════════════
   TYPE SYSTEM
   ════════════════════════════════════════════════════════════════ */
export type SwarmStatus = 'DRAFT' | 'VALIDATED' | 'CERTIFIED' | 'PUBLISHED' | 'REVOKED';
export type SwarmOrchestrationPattern = 'Sequential' | 'Parallel' | 'Handoff' | 'Supervisor' | 'Consensus' | 'Mesh';
export type AuthorizationPhase = 'DESIGN' | 'DEPLOY' | 'RUNTIME';
export type NodeKind = 'coordinator' | 'agent_slot' | 'fan_out' | 'fan_in' | 'human_approval' | 'sub_swarm' | 'result';

export const SWARM_PLATFORM_CEILINGS = {
  MAX_AGENT_SLOTS: ORCHESTRATION_LIMITS.MAX_SWARM_ACTIVE_AGENTS,
  MAX_SUB_SWARM_DEPTH: ORCHESTRATION_LIMITS.MAX_SUB_SWARM_DEPTH,
  MAX_ITERATIONS: ORCHESTRATION_LIMITS.MAX_ITERATIONS,
  MAX_TOKEN_BUDGET: ORCHESTRATION_LIMITS.MAX_TOKEN_BUDGET,
  MAX_ACTIVE_AGENTS: ORCHESTRATION_LIMITS.MAX_SWARM_ACTIVE_AGENTS,
  MAX_FAN_OUT: ORCHESTRATION_LIMITS.MAX_SWARM_FAN_OUT,
};

export interface AgentGovernance {
  allowedActions: string[];
  dataScope: string[];
  tokenBudget: number;
  executionTimeoutMs: number;
  trustLevel: 'ISOLATED' | 'PEER' | 'COORDINATOR_ONLY';
  outputTrustPolicy: 'DATA_ONLY' | 'STRUCTURED_ONLY' | 'TRUSTED_INSTRUCTION';
}

export interface SkillRef {
  skillId: string;
  skillName: string;
  description: string;
}

export interface ToolRef {
  toolId: string;
  toolName: string;
  deterministic: boolean;
  handlerRef: string;
  connectionRef?: string;
}

export interface AgentSlotData {
  kind: NodeKind;
  slotName: string;
  requiredRole: string;
  requiredCapabilities: string[];
  executionMode: 'SEQUENTIAL' | 'PARALLEL' | 'HANDOFF' | 'SUPERVISED';
  avatarEmoji: string;
  skillRefs: SkillRef[];
  toolRefs: ToolRef[];
  governance: AgentGovernance;
  isActive?: boolean;          // runtime simulation
  boundAgentId?: string;       // deploy-time
}

/* ════════════════════════════════════════════════════════════════
   CUSTOM NODE COMPONENTS
   ════════════════════════════════════════════════════════════════ */

/* ── Coordinator Node ─────────────────────────────────────────── */
const CoordinatorNode = ({ data }: { data: AgentSlotData & { onInspect?: (d: AgentSlotData) => void } }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <div className="relative px-5 py-4 rounded-2xl bg-gradient-to-br from-violet-900/80 to-purple-900/80 border-2 border-violet-400/70 shadow-2xl shadow-violet-900/40 text-center min-w-[180px] cursor-pointer">
        <Handle type="source" position={Position.Bottom} className="!bg-violet-400 !w-3 !h-3 !border-2 !border-violet-600" />
        <p className="text-[9px] text-violet-300 uppercase font-black tracking-wider mb-1">🎯 المنسق الرئيسي (Coordinator)</p>
        <p className="text-xs font-black text-white">{data.slotName}</p>
        <p className="text-[10px] text-violet-300/70 font-mono mt-0.5">{data.requiredRole}</p>
      </div>
    </TooltipTrigger>
    <TooltipContent side="top" className="max-w-xs bg-slate-900 border border-violet-500/40 text-slate-200 text-xs p-3 shadow-2xl leading-relaxed dir-rtl text-right">
      <p className="font-bold text-violet-300 mb-1">🎯 المنسق الرئيسي للسرب (Swarm Coordinator)</p>
      <p className="text-[11px] text-slate-300">
        <b>الوظيفة:</b> المدير العام للسرب الذي ينظم العمل الإجمالي، يوجه الأهداف الاستراتيجية، ويوزع المهام على الوكلاء التنفيذيين بالتتابع أو بالتوازي.
      </p>
    </TooltipContent>
  </Tooltip>
);

/* ── Agent Slot Node ──────────────────────────────────────────── */
const AgentSlotNode = ({ data }: { data: AgentSlotData & { onInspect?: (d: AgentSlotData) => void; authPhase?: AuthorizationPhase } }) => {
  const trustColor =
    data.governance.trustLevel === 'ISOLATED' ? 'text-emerald-400 border-emerald-500/40'
    : data.governance.trustLevel === 'PEER' ? 'text-amber-400 border-amber-500/40'
    : 'text-purple-400 border-purple-500/40';

  const trustLabel =
    data.governance.trustLevel === 'ISOLATED' ? 'معزول 🛡️'
    : data.governance.trustLevel === 'PEER' ? 'مستقل 🤝'
    : 'إشرافي 🎯';

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className={`relative p-4 rounded-xl border-2 min-w-[165px] max-w-[195px] text-center transition-all shadow-lg ${
          data.isActive
            ? 'bg-rose-950/80 border-rose-400 shadow-rose-900/50 scale-105'
            : 'bg-slate-900/95 border-slate-700 hover:border-rose-500/60'
        }`}>
          <Handle type="target" position={Position.Top} className="!bg-slate-400 !w-3 !h-3 !border-2 !border-slate-600" />
          <Handle type="source" position={Position.Bottom} className="!bg-slate-400 !w-3 !h-3 !border-2 !border-slate-600" />

          <div className="text-2xl mb-2">{data.avatarEmoji}</div>
          <p className="text-[11px] font-black text-white leading-tight">{data.slotName}</p>
          <p className="text-[9px] text-slate-400 mt-0.5 mb-2">{data.requiredRole}</p>

          <div className="flex flex-wrap gap-0.5 justify-center mb-2">
            {data.requiredCapabilities.slice(0, 2).map((cap) => (
              <span key={cap} className="text-[7px] bg-slate-800 text-slate-400 border border-slate-700 rounded px-1 font-mono">{cap}</span>
            ))}
            {data.requiredCapabilities.length > 2 && (
              <span className="text-[7px] bg-slate-800 text-slate-500 border border-slate-700 rounded px-1">+{data.requiredCapabilities.length - 2}</span>
            )}
          </div>

          <div className="flex justify-between items-center text-[8px] border-t border-slate-800 pt-1.5 mb-2">
            <span className={`font-mono font-bold ${trustColor.split(' ')[0]}`}>{trustLabel}</span>
            <span className="text-slate-500">{data.executionMode}</span>
          </div>

          <button
            onClick={() => data.onInspect?.(data)}
            className="w-full text-[9px] bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg py-1 transition-all"
          >
            🔍 فحص وحوكمة الوكيل
          </button>

          {data.authPhase !== 'DESIGN' && data.boundAgentId && (
            <div className="mt-1 text-[8px] text-amber-400 font-mono">🔗 {data.boundAgentId}</div>
          )}
        </div>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs bg-slate-900 border border-rose-500/40 text-slate-200 text-xs p-3 shadow-2xl leading-relaxed dir-rtl text-right">
        <p className="font-bold text-rose-300 mb-1">{data.avatarEmoji} {data.slotName}</p>
        <p className="text-[11px] text-slate-300 mb-1"><b>الدور:</b> {data.requiredRole}</p>
        <p className="text-[11px] text-slate-400">
          <b>التعريف العملي:</b> موظف افتراضي متخصص. اضغط على زر "فحص وحوكمة الوكيل" لاستعراض صلاحياته، حسابه المالي، والأدوات المصرح له بها.
        </p>
      </TooltipContent>
    </Tooltip>
  );
};

/* ── Fan-Out Node ─────────────────────────────────────────────── */
const FanOutNode = ({ data }: { data: { label: string; limit: number } }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <div className="relative px-4 py-2.5 rounded-xl bg-amber-950/60 border border-amber-500/50 text-center min-w-[140px]">
        <Handle type="target" position={Position.Top} className="!bg-amber-400 !w-3 !h-3" />
        <Handle type="source" position={Position.Bottom} className="!bg-amber-400 !w-3 !h-3" />
        <p className="text-[9px] text-amber-400 font-black uppercase">⚡ بوابة التوزيع (Fan-Out)</p>
        <p className="text-[8px] text-amber-300/70 font-mono">حد التوازي: {data.limit}</p>
      </div>
    </TooltipTrigger>
    <TooltipContent side="top" className="max-w-xs bg-slate-900 border border-amber-500/40 text-slate-200 text-xs p-3 shadow-2xl leading-relaxed dir-rtl text-right">
      <p className="font-bold text-amber-300 mb-1">⚡ بوابة التوزيع المتوازي (Fan-Out Gate)</p>
      <p className="text-[11px] text-slate-300">
        <b>التعريف العملي:</b> تفرّع المهام على عدة وكلاء في وقت واحد للسرعة، مع وضع حد أقصى للحماية من استهلاك التكاليف أو الضغط على الأنظمة.
      </p>
    </TooltipContent>
  </Tooltip>
);

/* ── Fan-In Node ──────────────────────────────────────────────── */
const FanInNode = ({ data }: { data: { label: string } }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <div className="relative px-4 py-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/50 text-center min-w-[140px]">
        <Handle type="target" position={Position.Top} className="!bg-emerald-400 !w-3 !h-3" />
        <Handle type="source" position={Position.Bottom} className="!bg-emerald-400 !w-3 !h-3" />
        <p className="text-[9px] text-emerald-400 font-black uppercase">📊 مجمع النتائج (Fan-In)</p>
        <p className="text-[8px] text-emerald-300/70 font-mono">فحص اكتمال التجميع</p>
      </div>
    </TooltipTrigger>
    <TooltipContent side="top" className="max-w-xs bg-slate-900 border border-emerald-500/40 text-slate-200 text-xs p-3 shadow-2xl leading-relaxed dir-rtl text-right">
      <p className="font-bold text-emerald-300 mb-1">📊 نقطة تجميع النتائج (Fan-In Aggregator)</p>
      <p className="text-[11px] text-slate-300">
        <b>التعريف العملي:</b> محطة تجميع تنتظر انتهاء جميع الوكلاء من أعمالهم، وتدقق سلامة التقارير قبل تقديم التقرير الشامل للإدارة.
      </p>
    </TooltipContent>
  </Tooltip>
);

/* ── Human Approval Node ──────────────────────────────────────── */
const HumanApprovalNode = ({ data }: { data: { role?: string } }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <div className="relative px-4 py-3 rounded-xl bg-amber-950/60 border-2 border-amber-400/60 text-center min-w-[150px]">
        <Handle type="target" position={Position.Top} className="!bg-amber-400 !w-3 !h-3" />
        <Handle type="source" position={Position.Bottom} className="!bg-amber-400 !w-3 !h-3" />
        <p className="text-base mb-1">🛡️</p>
        <p className="text-[9px] text-amber-300 font-black uppercase">بوابة موافقة بشرية</p>
        {data.role && <p className="text-[8px] text-amber-400/70 font-mono mt-0.5">الدور: {data.role}</p>}
      </div>
    </TooltipTrigger>
    <TooltipContent side="top" className="max-w-xs bg-slate-900 border border-amber-500/40 text-slate-200 text-xs p-3 shadow-2xl leading-relaxed dir-rtl text-right">
      <p className="font-bold text-amber-300 mb-1">🛡️ بوابة موافقة بشرية (Human Approval Gate)</p>
      <p className="text-[11px] text-slate-300">
        <b>التعريف العملي:</b> صمام أمان يوقف العمل تلقائياً عند القرارات الحساسة (مثل الاعتماد المالي)، ويتطلب موافقة صريحة من مدير بشري.
      </p>
    </TooltipContent>
  </Tooltip>
);

/* ── Sub-Swarm Node ───────────────────────────────────────────── */
const SubSwarmNode = ({ data }: { data: { label: string } }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <div className="relative px-4 py-3 rounded-xl bg-rose-950/60 border-2 border-rose-500/50 border-dashed text-center min-w-[150px]">
        <Handle type="target" position={Position.Top} className="!bg-rose-400 !w-3 !h-3" />
        <Handle type="source" position={Position.Bottom} className="!bg-rose-400 !w-3 !h-3" />
        <p className="text-[9px] text-rose-300 font-black">🕸️ فريق فرعي (Sub-Swarm)</p>
        <p className="text-[8px] text-rose-400/60 font-mono">{data.label} · صندوق أسود</p>
        <p className="text-[7px] text-slate-500 mt-0.5">عمق أقصى: 1</p>
      </div>
    </TooltipTrigger>
    <TooltipContent side="top" className="max-w-xs bg-slate-900 border border-rose-500/40 text-slate-200 text-xs p-3 shadow-2xl leading-relaxed dir-rtl text-right">
      <p className="font-bold text-rose-300 mb-1">🕸️ فريق فرعي مستقل (Sub-Swarm)</p>
      <p className="text-[11px] text-slate-300">
        <b>التعريف العملي:</b> فريق عمل مصغر مستقل يعمل داخل الفريق الرئيسي كصندوق أسود لتنفيذ أهداف معقدة وتسليم النتيجة النهائية.
      </p>
    </TooltipContent>
  </Tooltip>
);

/* ── Result Node ──────────────────────────────────────────────── */
const ResultNode = () => (
  <Tooltip>
    <TooltipTrigger asChild>
      <div className="relative px-6 py-3 rounded-2xl bg-purple-900/60 border-2 border-purple-400/60 text-center min-w-[180px] shadow-lg">
        <Handle type="target" position={Position.Top} className="!bg-purple-400 !w-3 !h-3" />
        <p className="text-[9px] text-purple-300 font-black uppercase">🏁 نتيجة السرب النهائية</p>
        <p className="text-[8px] text-purple-400/70 font-mono">تم الاعتماد · تسجيل الأدلة الرقمية</p>
      </div>
    </TooltipTrigger>
    <TooltipContent side="top" className="max-w-xs bg-slate-900 border border-purple-500/40 text-slate-200 text-xs p-3 shadow-2xl leading-relaxed dir-rtl text-right">
      <p className="font-bold text-purple-300 mb-1">🏁 مخرج السرب والاعتماد النهائي (Swarm Result)</p>
      <p className="text-[11px] text-slate-300">
        <b>التعريف العملي:</b> التقرير النهائي المحقق والمحفوظ برقم إثبات رقمي غير قابل للتغيير للرجوع إليه أثناء أعمال التدقيق.
      </p>
    </TooltipContent>
  </Tooltip>
);

/* ════════════════════════════════════════════════════════════════
   NODE TYPES REGISTRY
   ════════════════════════════════════════════════════════════════ */
const NODE_TYPES: NodeTypes = {
  coordinator: CoordinatorNode,
  agent_slot: AgentSlotNode,
  fan_out: FanOutNode,
  fan_in: FanInNode,
  human_approval: HumanApprovalNode,
  sub_swarm: SubSwarmNode,
  result: ResultNode,
};

/* ════════════════════════════════════════════════════════════════
   EDGE STYLE PER PATTERN
   ════════════════════════════════════════════════════════════════ */
function edgeStyle(pattern: SwarmOrchestrationPattern): Partial<Edge> {
  const base = { animated: true, markerEnd: { type: MarkerType.ArrowClosed } };
  switch (pattern) {
    case 'Parallel': return { ...base, style: { stroke: '#f59e0b', strokeWidth: 2 }, markerEnd: { type: MarkerType.ArrowClosed, color: '#f59e0b' } };
    case 'Handoff':  return { ...base, style: { stroke: '#60a5fa', strokeWidth: 2, strokeDasharray: '6 3' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#60a5fa' } };
    case 'Supervisor': return { ...base, style: { stroke: '#a78bfa', strokeWidth: 2 }, markerEnd: { type: MarkerType.ArrowClosed, color: '#a78bfa' } };
    case 'Consensus': return { ...base, style: { stroke: '#34d399', strokeWidth: 2 }, markerEnd: { type: MarkerType.ArrowClosed, color: '#34d399' } };
    case 'Mesh': return { ...base, style: { stroke: '#f43f5e', strokeWidth: 1.5, strokeDasharray: '4 2' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#f43f5e' } };
    default:         return { ...base, style: { stroke: '#94a3b8', strokeWidth: 2 }, markerEnd: { type: MarkerType.ArrowClosed, color: '#94a3b8' } };
  }
}

/* ════════════════════════════════════════════════════════════════
   DEFAULT GRAPH (Financial Intelligence Swarm)
   ════════════════════════════════════════════════════════════════ */
function buildInitialGraph(pattern: SwarmOrchestrationPattern, fanOutLimit: number, onInspect: (d: AgentSlotData) => void, authPhase: AuthorizationPhase): { nodes: Node[]; edges: Edge[] } {
  const govBase: AgentGovernance = {
    allowedActions: [],
    dataScope: [],
    tokenBudget: 10000,
    executionTimeoutMs: 20000,
    trustLevel: 'ISOLATED',
    outputTrustPolicy: 'DATA_ONLY',
  };

  const nodes: Node[] = [
    {
      id: 'coordinator',
      type: 'coordinator',
      position: { x: 300, y: 20 },
      data: {
        kind: 'coordinator',
        slotName: 'Swarm Coordinator Lead',
        requiredRole: 'HYBRID Routing',
        requiredCapabilities: ['ORCHESTRATE', 'DELEGATE'],
        executionMode: 'SEQUENTIAL',
        avatarEmoji: '🎯',
        skillRefs: [], toolRefs: [],
        governance: { ...govBase, trustLevel: 'COORDINATOR_ONLY', tokenBudget: 5000 },
        onInspect, authPhase,
      } as AgentSlotData & { onInspect: (d: AgentSlotData) => void; authPhase: AuthorizationPhase },
    },
    {
      id: 'fan_out',
      type: 'fan_out',
      position: { x: 300, y: 160 },
      data: { label: 'Fan-Out', limit: fanOutLimit },
    },
    {
      id: 'slot-data-fetcher',
      type: 'agent_slot',
      position: { x: 60, y: 320 },
      data: {
        kind: 'agent_slot',
        slotName: 'Data Fetcher Slot',
        requiredRole: 'Financial Data Retrieval',
        requiredCapabilities: ['READ_FINANCIAL_DB', 'FETCH_ERP_API'],
        executionMode: 'PARALLEL',
        avatarEmoji: '📊',
        skillRefs: [{ skillId: 'sk1', skillName: 'Fetch Purchase Orders', description: 'جلب أوامر الشراء من ERP' }],
        toolRefs: [{ toolId: 't1', toolName: 'Get PO', deterministic: true, handlerRef: 'handler::erp::get_po', connectionRef: 'conn::erp' }],
        governance: { ...govBase, allowedActions: ['READ_FINANCIAL_DB'], dataScope: ['po_id', 'supplier_id', 'amount'], tokenBudget: 8000, executionTimeoutMs: 15000 },
        onInspect, authPhase,
      } as AgentSlotData & { onInspect: (d: AgentSlotData) => void; authPhase: AuthorizationPhase },
    },
    {
      id: 'slot-compliance',
      type: 'agent_slot',
      position: { x: 300, y: 320 },
      data: {
        kind: 'agent_slot',
        slotName: 'Compliance Audit Slot',
        requiredRole: 'Regulatory Compliance',
        requiredCapabilities: ['VERIFY_POLICY_RULES', 'AUDIT_COMPLIANCE'],
        executionMode: 'PARALLEL',
        avatarEmoji: '🔍',
        skillRefs: [{ skillId: 'sk2', skillName: 'Compliance Audit', description: 'مطابقة اللوائح' }],
        toolRefs: [{ toolId: 't2', toolName: 'Check Policy', deterministic: true, handlerRef: 'handler::policy::check' }],
        governance: { ...govBase, allowedActions: ['VERIFY_POLICY_RULES'], dataScope: ['po_id', 'contract_clauses'], tokenBudget: 10000, executionTimeoutMs: 20000 },
        onInspect, authPhase,
      } as AgentSlotData & { onInspect: (d: AgentSlotData) => void; authPhase: AuthorizationPhase },
    },
    {
      id: 'slot-risk-calc',
      type: 'agent_slot',
      position: { x: 540, y: 320 },
      data: {
        kind: 'agent_slot',
        slotName: 'Risk Calculator Slot',
        requiredRole: 'Supplier Risk Analysis',
        requiredCapabilities: ['CALCULATE_RISK_SCORE', 'PREDICT_DEFAULT'],
        executionMode: 'PARALLEL',
        avatarEmoji: '⚖️',
        skillRefs: [{ skillId: 'sk3', skillName: 'Calculate Supplier Risk', description: 'احتساب مخاطر الموردين' }],
        toolRefs: [
          { toolId: 't3', toolName: 'Risk Score Calculator', deterministic: true, handlerRef: 'handler::risk::calculate' },
          { toolId: 't4', toolName: 'Detect Anomalies', deterministic: false, handlerRef: 'handler::risk::anomaly' },
        ],
        governance: { ...govBase, allowedActions: ['CALCULATE_RISK_SCORE'], dataScope: ['supplier_id', 'payment_history'], tokenBudget: 12000, executionTimeoutMs: 25000, outputTrustPolicy: 'STRUCTURED_ONLY' },
        onInspect, authPhase,
      } as AgentSlotData & { onInspect: (d: AgentSlotData) => void; authPhase: AuthorizationPhase },
    },
    {
      id: 'fan_in',
      type: 'fan_in',
      position: { x: 300, y: 510 },
      data: { label: 'Fan-In' },
    },
    {
      id: 'slot-synthesizer',
      type: 'agent_slot',
      position: { x: 300, y: 650 },
      data: {
        kind: 'agent_slot',
        slotName: 'Executive Synthesizer Slot',
        requiredRole: 'Results Synthesis',
        requiredCapabilities: ['SYNTHESIZE_REPORT', 'FORMAT_EXECUTIVE_SUMMARY'],
        executionMode: 'SEQUENTIAL',
        avatarEmoji: '📋',
        skillRefs: [{ skillId: 'sk4', skillName: 'Generate Executive Report', description: 'تجميع مخرجات الأسراب' }],
        toolRefs: [{ toolId: 't5', toolName: 'Generate PDF', deterministic: true, handlerRef: 'handler::report::pdf' }],
        governance: { ...govBase, allowedActions: ['SYNTHESIZE_REPORT'], dataScope: ['risk_score', 'compliance_flag'], tokenBudget: 15000, executionTimeoutMs: 30000, trustLevel: 'COORDINATOR_ONLY', outputTrustPolicy: 'STRUCTURED_ONLY' },
        onInspect, authPhase,
      } as AgentSlotData & { onInspect: (d: AgentSlotData) => void; authPhase: AuthorizationPhase },
    },
    {
      id: 'result',
      type: 'result',
      position: { x: 300, y: 840 },
      data: {},
    },
  ];

  const eStyle = edgeStyle(pattern);
  const edges: Edge[] = [
    { id: 'e-coord-fanout', source: 'coordinator', target: 'fan_out', ...eStyle, label: 'Delegate' },
    { id: 'e-fo-data', source: 'fan_out', target: 'slot-data-fetcher', ...eStyle },
    { id: 'e-fo-comp', source: 'fan_out', target: 'slot-compliance', ...eStyle },
    { id: 'e-fo-risk', source: 'fan_out', target: 'slot-risk-calc', ...eStyle },
    { id: 'e-data-fi', source: 'slot-data-fetcher', target: 'fan_in', ...eStyle },
    { id: 'e-comp-fi', source: 'slot-compliance', target: 'fan_in', ...eStyle },
    { id: 'e-risk-fi', source: 'slot-risk-calc', target: 'fan_in', ...eStyle },
    { id: 'e-fi-synth', source: 'fan_in', target: 'slot-synthesizer', ...eStyle, label: 'Fan-In Aggregated' },
    { id: 'e-synth-result', source: 'slot-synthesizer', target: 'result', ...eStyle, label: 'Final Report' },
  ];

  return { nodes, edges };
}

/* ════════════════════════════════════════════════════════════════
   PALETTE ITEMS WITH ARABIC TOOLTIPS
   ════════════════════════════════════════════════════════════════ */
const PALETTE_ITEMS: { id: NodeKind; icon: string; label: string; desc: string; color: string; tooltip: string }[] = [
  {
    id: 'coordinator',
    icon: '🎯',
    label: 'المنسق الرئيسي',
    desc: 'Coordinator Lead',
    color: 'border-slate-700 hover:border-violet-500/50',
    tooltip: 'المدير العام للسرب: العقل المدبر الذي ينظم العمل الإجمالي ويوزع الأهداف الاستراتيجية على بقية الوكلاء.',
  },
  {
    id: 'agent_slot',
    icon: '🤖',
    label: 'وكيل تنفيذي',
    desc: 'Agent Slot · موظف افتراضي',
    color: 'border-slate-700 hover:border-rose-500/50',
    tooltip: 'وحدة عمل ذكية تمثل وظيفة شخص أو قسم (مثل: مراجع مالي، موظف مشتريات). تُسند إليها مهارات وأدوات محددة.',
  },
  {
    id: 'fan_out',
    icon: '⚡',
    label: 'بوابة التوزيع المتوازي',
    desc: 'Fan-Out Gate · توزيع العمل',
    color: 'border-slate-700 hover:border-amber-500/50',
    tooltip: 'موزع المهام: يستلم الطلب ويقسمه على عدة وكلاء في وقت واحد لإنجاز العمل بسرعة فائقة (مثل توزيع ملفات على فريق).',
  },
  {
    id: 'fan_in',
    icon: '📊',
    label: 'مجمع النتائج',
    desc: 'Fan-In Aggregator · تجميع',
    color: 'border-slate-700 hover:border-emerald-500/50',
    tooltip: 'نقطة التجميع والتدقيق: تنتظر انتهاء جميع الوكلاء من مهامهم وتجمع تقاريرهم في مخرج موحد جاهز للإدارة.',
  },
  {
    id: 'human_approval',
    icon: '🛡️',
    label: 'بوابة موافقة بشرية',
    desc: 'Human Approval · إشراف مدير',
    color: 'border-slate-700 hover:border-amber-500/50',
    tooltip: 'صمام أمان بشري: يوقف تدفق العمل عند القرارات الحساسة (مثل اعتماد الميزانيات) وطلب توقيع موافقة من مدير بشري.',
  },
  {
    id: 'sub_swarm',
    icon: '🕸️',
    label: 'فريق فرعي مستقل',
    desc: 'Sub-Swarm · صندوق أسود',
    color: 'border-slate-700 hover:border-rose-500/50',
    tooltip: 'فريق عمل كامل داخل الفريق الرئيسي: ينفذ مهمة فرعية معقدة كصندوق أسود ويعيد النتيجة المباشرة للفريق الرئيسي.',
  },
  {
    id: 'result',
    icon: '🏁',
    label: 'نتيجة السرب النهائية',
    desc: 'Swarm Proposed Result',
    color: 'border-slate-700 hover:border-purple-500/50',
    tooltip: 'المخرج النهائي المعتمد: النتيجة البنيوية الموثقة والمحفوظة برقم إثبات رقمي لغايات التدقيق.',
  },
];

/* ════════════════════════════════════════════════════════════════
   SWARM ROLE ASSIGNMENT & AGENT REGISTRY MODAL
   ════════════════════════════════════════════════════════════════ */
interface SwarmRoleAssignmentModalProps {
  slot: AgentSlotData;
  authPhase: AuthorizationPhase;
  onClose: () => void;
}

type AssignmentTab = 'role_agent' | 'contract' | 'governance' | 'execution_mode';

function SwarmRoleAssignmentModal({
  slot,
  authPhase,
  onClose,
}: SwarmRoleAssignmentModalProps) {
  const [tab, setTab] = useState<AssignmentTab>('role_agent');
  const [roleName, setRoleName] = useState(slot.slotName);
  const [selectedAgentRef, setSelectedAgentRef] = useState<string>(
    (slot as any).config?.agent_ref || 'agent_data_fetcher'
  );

  const activeAgentEntry = useMemo(
    () => CANON_AGENT_REGISTRY.find((a) => a.agent_ref === selectedAgentRef) || CANON_AGENT_REGISTRY[0],
    [selectedAgentRef]
  );

  const effectiveGov = useMemo(
    () => EffectiveGovernanceEvaluator.evaluate(activeAgentEntry),
    [activeAgentEntry]
  );

  return (
    <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md z-50 flex items-center justify-center p-4" dir="rtl">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-4 text-right max-h-[90vh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-3">
            <span className="text-3xl">🤖</span>
            <div>
              <h3 className="text-sm font-black text-white">إسناد دور السرب واختيار الوكيل من الـ Registry</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                الدور: <span className="text-violet-300 font-bold">{roleName}</span> · الوكيل المسند: <span className="text-emerald-300 font-bold">{activeAgentEntry.name} ({activeAgentEntry.agent_version})</span>
              </p>
            </div>
          </div>
          <Button onClick={onClose} variant="outline" className="text-xs border-slate-700 text-slate-300 rounded-xl">إغلاق ✖</Button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
          {[
            { id: 'role_agent', label: '🎯 الدور والوكيل', tooltip: 'تحديد اسم الدور واختيار الوكيل المثبت بالإصدار من مستودع الوكلاء' },
            { id: 'contract', label: '📜 عقد الوكيل الموروث', tooltip: 'استعراض مهارات وأدوات ونموذج معالجة الوكيل الموروث للقراءة فقط' },
            { id: 'governance', label: '🛡️ الحوكمة الموروثة والتقييدات', tooltip: 'عرض الحوكمة الأصلية الموروثة للقراءة فقط وتطبيق التقييدات الإضافية' },
            { id: 'execution_mode', label: '⚙️ أبعاد التنفيذ', tooltip: 'تعديل توبولوجيا ونمط التنسيق وانتقال Handoff للدور' },
          ].map(({ id, label, tooltip }) => (
            <Tooltip key={id}>
              <TooltipTrigger asChild>
                <button
                  onClick={() => setTab(id as AssignmentTab)}
                  className={`flex-1 py-2 rounded-lg font-bold transition-all ${tab === id ? 'bg-violet-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  {label}
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" className="bg-slate-900 border border-violet-500/40 text-slate-200 text-xs p-2.5 shadow-xl leading-relaxed text-right dir-rtl">
                {tooltip}
              </TooltipContent>
            </Tooltip>
          ))}
        </div>

        {/* Tab 1: Role & Version-Pinned Agent Selection */}
        {tab === 'role_agent' && (
          <div className="space-y-4 text-xs">
            <div className="bg-slate-950 p-3.5 rounded-2xl border border-slate-800 space-y-2">
              <label className="text-slate-400 font-bold block">اسم الدور داخل السرب (Swarm Role Name):</label>
              <input
                type="text"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-white font-bold text-xs focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <label className="text-slate-400 font-bold block">اختر الوكيل المثبت بالإصدار من مستودع الوكلاء (Agent Registry):</label>
              <div className="space-y-2">
                {CANON_AGENT_REGISTRY.map((agent) => (
                  <div
                    key={agent.agent_ref}
                    onClick={() => setSelectedAgentRef(agent.agent_ref)}
                    className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${
                      selectedAgentRef === agent.agent_ref
                        ? 'bg-violet-950/40 border-violet-500 text-white shadow-lg'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-xl">🤖</span>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-white text-xs">{agent.name}</span>
                          <Badge className="bg-violet-500/20 text-violet-300 font-mono text-[9px]">{agent.agent_version}</Badge>
                          <Badge className="bg-slate-800 text-slate-300 text-[9px]">{agent.source}</Badge>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">{agent.description}</p>
                      </div>
                    </div>
                    {selectedAgentRef === agent.agent_ref && (
                      <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px]">محدد ومثبت ✓</Badge>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Inherited Agent Contract */}
        {tab === 'contract' && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between bg-violet-950/20 border border-violet-500/30 p-3 rounded-2xl">
              <span className="font-bold text-violet-300">عقد الوكيل الموروث (Agent Contract Snapshot)</span>
              <Badge className="bg-slate-800 text-slate-300 text-[9px] font-mono">[Inherited — Read Only]</Badge>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400 block mb-1">النموذج الافتراضي (Model):</span>
                <span className="text-white font-mono font-bold">{activeAgentEntry.contract.default_model}</span>
              </div>
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400 block mb-1">مستوى المخاطرة الأصلي:</span>
                <Badge className={`font-mono text-[10px] ${activeAgentEntry.contract.risk_level === 'LOW' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                  {activeAgentEntry.contract.risk_level}
                </Badge>
              </div>
            </div>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1.5">
              <span className="text-slate-400 block mb-1">🧩 المهارات المسندة الأصليّة (Skills):</span>
              <div className="flex flex-wrap gap-1">
                {activeAgentEntry.contract.skills.map((s) => (
                  <Badge key={s} className="bg-amber-500/20 text-amber-300 font-mono text-[9px]">{s}</Badge>
                ))}
              </div>
            </div>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1.5">
              <span className="text-slate-400 block mb-1">🔧 الأدوات المصرح بها بالـ Contract (Allowed Tools):</span>
              <div className="flex flex-wrap gap-1">
                {activeAgentEntry.contract.allowed_tools.map((t) => (
                  <Badge key={t} className="bg-emerald-500/20 text-emerald-300 font-mono text-[9px]">{t}</Badge>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Inherited Governance & Swarm Restrictions */}
        {tab === 'governance' && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between bg-slate-950 p-3 rounded-2xl border border-slate-800">
              <span className="font-bold text-slate-300">الحوكمة الأصليّة الموروثة</span>
              <Badge className="bg-slate-800 text-slate-300 text-[9px] font-mono">[Inherited — Read Only]</Badge>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400 block mb-1">الميزانية الأصلية (Token Budget):</span>
                <span className="text-purple-400 font-mono font-bold">{activeAgentEntry.governance.max_token_budget.toLocaleString()} token</span>
              </div>
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400 block mb-1">المهلة الزمنية الأصلية:</span>
                <span className="text-amber-400 font-mono font-bold">{(activeAgentEntry.governance.execution_timeout_ms / 1000).toFixed(0)} ثانية</span>
              </div>
            </div>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
              <span className="text-slate-400 block mb-1">نطاق الاطلاع الأصلي (Data Scope):</span>
              <div className="flex flex-wrap gap-1">
                {activeAgentEntry.contract.data_scope.map((d) => (
                  <Badge key={d} className="bg-blue-500/20 text-blue-300 font-mono text-[9px]">{d}</Badge>
                ))}
              </div>
            </div>

            <div className="bg-amber-950/20 border border-amber-500/30 p-3 rounded-xl text-[11px] text-amber-300">
              🛡️ مبدأ التقييد (Most Restrictive Wins): حوكمة السرب موروثة حتمياً من الـ Registry. لا يمكن لسرب ترفيع ميزانية أو أدوات الوكيل فوق عقده الأصلي.
            </div>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 font-mono text-[10px] space-y-1">
              <p className="text-slate-400">بصمات الأدلة والتتبع (Evidence Hashes):</p>
              <p className="text-slate-500 truncate">Contract Hash: {effectiveGov.contract_hash}</p>
              <p className="text-slate-500 truncate">Effective Gov Hash: {effectiveGov.effective_governance_hash}</p>
            </div>
          </div>
        )}

        {/* Tab 4: Execution Topology & Coordination */}
        {tab === 'execution_mode' && (
          <div className="space-y-3 text-xs">
            <div className="bg-slate-950 p-3.5 rounded-2xl border border-slate-800 space-y-2">
              <label className="text-slate-400 font-bold block">توبولوجيا التدفق (Topology):</label>
              <div className="grid grid-cols-2 gap-2">
                {['SEQUENTIAL', 'PARALLEL', 'FAN_OUT_FAN_IN', 'CONDITIONAL'].map((top) => (
                  <Badge key={top} className="bg-slate-900 border border-slate-700 text-slate-300 p-2 text-center justify-center font-mono cursor-pointer hover:border-violet-500">
                    {top}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="bg-slate-950 p-3.5 rounded-2xl border border-slate-800 space-y-2">
              <label className="text-slate-400 font-bold block">نموذج التنسيق القيادي (Coordination Model):</label>
              <div className="grid grid-cols-2 gap-2">
                {['SUPERVISOR', 'CONSENSUS', 'PEER_TO_PEER', 'SWARM'].map((coord) => (
                  <Badge key={coord} className="bg-slate-900 border border-slate-700 text-slate-300 p-2 text-center justify-center font-mono cursor-pointer hover:border-emerald-500">
                    {coord}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════
   SWARM CANVAS (Inner — inside ReactFlowProvider)
   ════════════════════════════════════════════════════════════════ */
function SwarmCanvasInner() {
  const [pattern, setPattern] = useState<SwarmOrchestrationPattern>('Parallel');
  const [authPhase, setAuthPhase] = useState<AuthorizationPhase>('DESIGN');
  const [inspectedSlot, setInspectedSlot] = useState<AgentSlotData | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [simLogs, setSimLogs] = useState<string[]>([]);
  const [fanOutLimit, setFanOutLimit] = useState(5);

  const reactFlowWrapper = useRef<HTMLDivElement>(null);

  // Build initial graph
  const { nodes: initNodes, edges: initEdges } = useMemo(
    () => buildInitialGraph(pattern, fanOutLimit, setInspectedSlot, authPhase),
    [] // eslint-disable-line
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(initNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initEdges);

  /* ── When pattern changes: re-color all edges ─────────────── */
  const applyPatternEdges = useCallback((newPattern: SwarmOrchestrationPattern) => {
    setPattern(newPattern);
    const eStyle = edgeStyle(newPattern);
    setEdges((eds) => eds.map((e) => ({ ...e, ...eStyle })));
    toast.success(`تم تغيير نمط السرب إلى: ${newPattern}`);
  }, [setEdges]);

  /* ── Connect handler ──────────────────────────────────────── */
  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      const eStyle = edgeStyle(pattern);
      setEdges((eds) => addEdge({ ...connection, ...eStyle }, eds));
    },
    [pattern, setEdges]
  );

  /* ── Drag from Palette ────────────────────────────────────── */
  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const kind = event.dataTransfer.getData('application/reactflow') as NodeKind;
      if (!kind) return;

      const bounds = reactFlowWrapper.current?.getBoundingClientRect();
      if (!bounds) return;

      const position = {
        x: event.clientX - bounds.left - 80,
        y: event.clientY - bounds.top - 40,
      };

      const newNodeId = `node-${Date.now()}`;
      const govBase: AgentGovernance = {
        allowedActions: [],
        dataScope: [],
        tokenBudget: 10000,
        executionTimeoutMs: 20000,
        trustLevel: 'ISOLATED',
        outputTrustPolicy: 'DATA_ONLY',
      };

      let newNode: Node;
      if (kind === 'agent_slot') {
        newNode = {
          id: newNodeId,
          type: 'agent_slot',
          position,
          data: {
            kind: 'agent_slot',
            slotName: 'وكيل تنفيذي جديد',
            requiredRole: 'مهمة غير مسندة',
            requiredCapabilities: [],
            executionMode: 'PARALLEL',
            avatarEmoji: '🤖',
            skillRefs: [],
            toolRefs: [],
            governance: govBase,
            onInspect: setInspectedSlot,
            authPhase,
          },
        };
      } else if (kind === 'fan_out') {
        newNode = { id: newNodeId, type: 'fan_out', position, data: { label: 'Fan-Out', limit: fanOutLimit } };
      } else if (kind === 'fan_in') {
        newNode = { id: newNodeId, type: 'fan_in', position, data: { label: 'Fan-In' } };
      } else if (kind === 'human_approval') {
        newNode = { id: newNodeId, type: 'human_approval', position, data: { role: 'MANAGER' } };
      } else if (kind === 'sub_swarm') {
        newNode = { id: newNodeId, type: 'sub_swarm', position, data: { label: 'Sub-Swarm' } };
      } else {
        return;
      }

      setNodes((nds) => nds.concat(newNode));
      toast.success(`تمت إضافة العقدة إلى مخطط السرب بنجاح`);
    },
    [authPhase, fanOutLimit, setNodes]
  );

  /* ── Auth Phase ───────────────────────────────────────────── */
  const advanceAuth = () => {
    if (authPhase === 'DESIGN') {
      setAuthPhase('DEPLOY');
      setNodes((nds) => nds.map((n) =>
        n.type === 'agent_slot' || n.type === 'coordinator'
          ? { ...n, data: { ...n.data, authPhase: 'DEPLOY', onInspect: setInspectedSlot } }
          : n
      ));
      toast.success('انتقلت إلى مرحلة النشر (DEPLOY) — يمكن الآن إسناد الوكلاء والمحفظة الحقيقية');
    } else if (authPhase === 'DEPLOY') {
      setAuthPhase('RUNTIME');
      setNodes((nds) => nds.map((n) =>
        n.type === 'agent_slot' || n.type === 'coordinator'
          ? { ...n, data: { ...n.data, authPhase: 'RUNTIME', onInspect: setInspectedSlot } }
          : n
      ));
      toast.success('تم تفعيل التشغيل الحي (RUNTIME) — Zoon Core يفرض الحوكمة على كل معاملة حية');
    }
  };

  /* ── Simulation ───────────────────────────────────────────── */
  const runSim = async () => {
    setIsRunning(true);
    setSimLogs([]);
    const logs: string[] = [];
    const addLog = (msg: string) => { logs.push(`[${new Date().toLocaleTimeString('ar-SA')}] ${msg}`); setSimLogs([...logs]); };

    const agentSlotNodes = nodes.filter((n) => n.type === 'agent_slot');

    addLog(`🚀 بدء محاكاة السرب الذكي — Pattern: ${pattern} | عدد الوكلاء: ${agentSlotNodes.length}`);
    addLog(`⚠️ مرحلة الصلاحيات: ${authPhase} — ${authPhase === 'DESIGN' ? 'تخطيط وتصميم فقط' : authPhase === 'DEPLOY' ? 'ربط الحسابات مفعل' : 'التنفيذ الحي مفعل'}`);
    addLog(`🔒 [الضوابط الدستورية] فحص الحلقات والتكرار: مفعل دائم | السحب والإسقاط لا يمنح صلاحيات تلقائياً`);
    await new Promise((r) => setTimeout(r, 500));

    for (const n of agentSlotNodes) {
      const d = n.data as AgentSlotData;
      setNodes((nds) => nds.map((nd) => nd.id === n.id ? { ...nd, data: { ...nd.data, isActive: true } } : nd));
      addLog(`▶ [${d.slotName}] | النمط: ${d.executionMode} | مستوى الأمان: ${d.governance.trustLevel}`);
      addLog(`   🛡️ نطاق البيانات: [${d.governance.dataScope.join(', ') || 'عام'}] | ميزانية الـ Tokens: ${d.governance.tokenBudget.toLocaleString()}`);
      addLog(`   📤 موثوقية المخرجات: ${d.governance.outputTrustPolicy} — ${d.governance.outputTrustPolicy === 'DATA_ONLY' ? 'مخرجاته بيانات فقط ✓' : 'مخرجات بنيوية موثقة ✓'}`);
      await new Promise((r) => setTimeout(r, 600));
      setNodes((nds) => nds.map((nd) => nd.id === n.id ? { ...nd, data: { ...nd.data, isActive: false } } : nd));
    }

    addLog(`🎯 [مرحلة التجميع] تم التدقيق والتحقق بنجاح`);
    addLog(`🏁 اكتملت محاكاة السرب التشغيلي بنجاح دون أي خطأ!`);
    setIsRunning(false);
    toast.success('تمت محاكاة السرب بنجاح!');
  };

  /* ── Persistent Draft: Create New Swarm ──────────────────── */
  const handleCreateNewSwarm = async () => {
    try {
      const { version } = await PersistentDraftService.createNewSwarmDraft(
        'proj_master',
        `سرب ذكي جديد ${new Date().toLocaleTimeString('ar-SA')}`,
        'admin_user'
      );

      const freshNodes: Node[] = [
        {
          id: 'coord_main',
          type: 'coordinator',
          position: { x: 300, y: 40 },
          data: {
            slotName: 'منسق السرب الرئيسي (Swarm Lead)',
            requiredRole: 'Co-Pilot Lead',
            onInspect: setInspectedSlot,
            authPhase: 'DESIGN',
          },
        },
        {
          id: 'res_terminal',
          type: 'result',
          position: { x: 300, y: 320 },
          data: {
            label: 'نتيجة السرب النهائية (Output Contract)',
            config: {
              result_schema_ref: 'swarm-output-default',
              result_schema_version: '1.0.0',
            },
          },
        },
      ];

      const freshEdges: Edge[] = [
        {
          id: 'e_coord_res',
          source: 'coord_main',
          target: 'res_terminal',
          type: 'smoothstep',
          animated: true,
          style: { stroke: '#a78bfa', strokeWidth: 2 },
        },
      ];

      setNodes(freshNodes);
      setEdges(freshEdges);
      setAuthPhase('DESIGN');
      toast.success(`✨ تم تصفير الكانفس وفتح مسودة سرب جديدة DRAFT برقم: ${version.id}`);
    } catch (err: any) {
      toast.error(`فشل إنشاء المسودة: ${err.message}`);
    }
  };

  /* ── Core Governance Validator ───────────────────────────── */
  const handleValidateSwarm = () => {
    const swarmDef: SwarmDefinition = {
      id: 'swarm_canvas_current',
      name: 'سرب الكانفس الحالي',
      version: '1.0.0-draft',
      collaborationModel: 'SWARM',
      nonConvergencePolicy: 'FAIL_SAFE',
      graphNodes: nodes.map((n) => ({
        id: n.id,
        type: n.type || 'agent',
        label: (n.data as any)?.slotName || (n.data as any)?.label || n.id,
        config: (n.data as any)?.config || {},
      })),
      graphEdges: edges.map((e) => ({
        id: e.id,
        from: e.source,
        to: e.target,
        pattern: pattern,
      })),
      limits: {
        maxActiveAgents: nodes.filter((n) => n.type === 'agent_slot').length,
        maxFanOut: fanOutLimit,
        maxDelegations: 10,
        maxIterations: 5,
        subSwarmDepth: 1,
      },
    };

    const res = validateSwarmGraph(swarmDef);
    if (res.valid) {
      toast.success('✅ السرب مطابق 100% للضوابط الدستورية وسياسة عدم التقارب ومخطط المخرجات!');
    } else {
      toast.error(`❌ توجد أخطاء حوكمة: ${res.errors.join(' | ')}`);
    }
  };

  /* ── Artifact Safety Scanner Export ─────────────────────── */
  const handleExportSwarm = () => {
    const swarmDef: SwarmDefinition = {
      id: 'swarm_export',
      name: 'سرب مصدّر',
      version: '1.0.0',
      collaborationModel: 'SWARM',
      nonConvergencePolicy: 'FAIL_SAFE',
      graphNodes: nodes.map((n) => ({
        id: n.id,
        type: n.type || 'agent',
        label: (n.data as any)?.slotName || (n.data as any)?.label || n.id,
        config: {
          agent_ref: (n.data as any)?.slotName || 'agent_ref_default',
          agent_version: '1.0.0',
        },
      })),
      graphEdges: edges.map((e) => ({ id: e.id, from: e.source, to: e.target })),
      limits: {
        maxActiveAgents: nodes.filter((n) => n.type === 'agent_slot').length,
        maxFanOut: fanOutLimit,
        maxDelegations: 10,
        maxIterations: 5,
        subSwarmDepth: 1,
      },
    };

    const scanResult = ArtifactSafetyScanner.scan(swarmDef as any);
    if (!scanResult.passed) {
      toast.error(`🚨 حظر التصدير! تم اكتشاف حقول تعيين عملاء خرقية: ${scanResult.summary}`);
    } else {
      const jsonStr = JSON.stringify(swarmDef, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `swarm_template_${Date.now()}.json`;
      a.click();
      toast.success('📥 تم فحص المجسم بآلية ArtifactSafetyScanner وتصديره بنجاح!');
    }
  };

  /* ── Edge Legend ──────────────────────────────────────────── */
  const EDGE_LEGEND: { pattern: SwarmOrchestrationPattern; color: string; label: string; desc: string }[] = [
    { pattern: 'Sequential', color: '#94a3b8', label: 'متسلسل (Sequential)', desc: 'تسلسل خطي متعاقب: ينتهي الوكيل الأول ليسلم مخرجاته مباشرة للوكيل التالي.' },
    { pattern: 'Parallel', color: '#f59e0b', label: 'متوازي (Parallel)', desc: 'عمل متوازي: ينفذ أكثر من وكيل مهامهم في نفس الوقت لتقليل زمن الإنجاز.' },
    { pattern: 'Handoff', color: '#60a5fa', label: 'تسليم واستلام (Handoff)', desc: 'تداول أدوار: يقوم وكيل بنقل سياق المهمة بالكامل لوكيل آخر أكثر تخصصاً عند تحقق الشروط.' },
    { pattern: 'Supervisor', color: '#a78bfa', label: 'إشرافي (Supervisor)', desc: 'مشرف ومنفذون: وكيل قيادي يشرف على المنفذين ويراجع مخرجاتهم قبل الاعتماد.' },
    { pattern: 'Consensus', color: '#34d399', label: 'توافقي (Consensus)', desc: 'قرار جماعي: يشترط موافقة أغلبية الوكلاء على صحة التقرير قبل اعتماده.' },
    { pattern: 'Mesh', color: '#f43f5e', label: 'شبكي (Mesh)', desc: 'تواصل شبكي مباشر ومفتوح بين كافة الوكلاء في البيئات التفاعلية المعقدة.' },
  ];

  return (
    <div className="space-y-4 text-right" dir="rtl">

      {/* ── Header ─────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-900 p-4 rounded-2xl border border-slate-800">
        <div className="flex items-center gap-3">
          <span className="text-2xl">🕸️</span>
          <div>
            <h3 className="text-sm font-black text-white flex items-center gap-2 flex-wrap">
              مصمم الأسراب الذكية (Swarm Designer)
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge className={`text-[10px] border cursor-pointer ${authPhase === 'DESIGN' ? 'bg-slate-800 text-slate-300 border-slate-700' : authPhase === 'DEPLOY' ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'}`}>
                    {authPhase === 'DESIGN' ? '🎨 مرحلة التصميم (DESIGN)' : authPhase === 'DEPLOY' ? '🔗 مرحلة النشر والربط (DEPLOY)' : '⚡ مرحلة التشغيل الحي (RUNTIME)'}
                  </Badge>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs bg-slate-900 border border-slate-700 text-slate-200 text-xs p-3 shadow-xl leading-relaxed text-right">
                  {authPhase === 'DESIGN' && '🎨 مرحلة التخطيط النظري: تتيح بناء الهيكل وتحديد الأدوار دون صلاحيات وصول حقيقية للأنظمة.'}
                  {authPhase === 'DEPLOY' && '🔗 مرحلة الإسناد والاعتماد: يتم فيها ربط الهيكل بوكلاء حقيقيين وتعيين الصلاحيات والمفاتيح.'}
                  {authPhase === 'RUNTIME' && '⚡ مرحلة التنفيذ الفعلي: يعمل السرب حيّاً ويُفرض فيها التحقق الصارم من الأمان والتكاليف.'}
                </TooltipContent>
              </Tooltip>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              مخطط التعاون بين الوكلاء الأذكياء · اسحب الوكلاء من القائمة اليمنى · اربط النقاط بسحب الخطوط · انقر على أي وكيل لفحص حوكمته
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <EntitlementStatusBadge />

          <Tooltip>

            <TooltipTrigger asChild>
              <Button onClick={handleCreateNewSwarm} className="bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs rounded-xl gap-1.5 shadow-lg shadow-violet-900/40">
                ✨ + سرب جديد (New Swarm)
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs bg-slate-900 border border-violet-500/40 text-slate-200 text-xs p-3 shadow-xl leading-relaxed text-right">
              <b>إنشاء مسودة سرب جديدة:</b> ينشئ سجل SwarmTemplate & Version في قاعدة البيانات بحالة DRAFT مسجلة صراحة.
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button onClick={handleValidateSwarm} className="bg-cyan-700 hover:bg-cyan-600 text-white font-bold text-xs rounded-xl gap-1.5 shadow-lg shadow-cyan-900/40">
                🔍 فحص الحوكمة (Validate)
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs bg-slate-900 border border-cyan-500/40 text-slate-200 text-xs p-3 shadow-xl leading-relaxed text-right">
              <b>فحص محقق السرب (SwarmGraphValidator):</b> فحص عقدة المنسق الأوحد، عقدة المخرج، المخطط، وسقوف الموارد.
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button onClick={handleExportSwarm} className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl gap-1.5 shadow-lg">
                📥 تصدير السرب
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs bg-slate-900 border border-slate-700 text-slate-200 text-xs p-3 shadow-xl leading-relaxed text-right">
              <b>فحص وتصدير (ArtifactSafetyScanner):</b> فحص المجسم والتأكد من خلوه من أي حقول تعيين عملاء حظرية وتوليد التشفير التراكمي SHA-256.
            </TooltipContent>
          </Tooltip>

          {authPhase !== 'RUNTIME' && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button onClick={advanceAuth} className="bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-xl gap-1.5 shadow-lg shadow-amber-900/40">
                  🔗 {authPhase === 'DESIGN' ? 'ربط بوكلاء حقيقيين (Deploy)' : 'تفعيل التشغيل الحي (Runtime)'}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs bg-slate-900 border border-amber-500/40 text-slate-200 text-xs p-3 shadow-xl leading-relaxed text-right">
                الانتقال بالمشروع من مجرد تصميم نظري إلى الربط بوكلاء حقيقيين ثم تفعيل التشغيل المباشر في بيئة العمل.
              </TooltipContent>
            </Tooltip>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button onClick={runSim} disabled={isRunning} className="bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white font-bold text-xs rounded-xl gap-2 shadow-lg shadow-rose-900/40">
                {isRunning ? <span className="animate-spin">🌀</span> : '🚀'} تشغيل المحاكاة
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs bg-slate-900 border border-rose-500/40 text-slate-200 text-xs p-3 shadow-xl leading-relaxed text-right">
              <b>تشغيل المحاكاة:</b> اختبار افتراضي للتأكد من تدفق البيانات بين الوكلاء وسلامة الضوابط المالية قبل الاعتماد النهائي.
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* ── Constitutional Warning Banner ──────────────────────────── */}
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="flex items-center gap-3 bg-amber-950/20 border border-amber-500/20 rounded-xl px-4 py-2.5 text-[11px] text-amber-300 cursor-pointer">
            <span>⚠️</span>
            <span className="font-bold">مبدأ الأمان الدستوري: السحب والإسقاط يبني الهيكل النظري فقط — ولا يمنح أي وكيل صلاحيات وصول للبيانات إلا بعد الاعتماد الصريح في مرحلة النشر.</span>
          </div>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-md bg-slate-900 border border-amber-500/40 text-slate-200 text-xs p-3 shadow-2xl leading-relaxed text-right">
          ضمانة حماية المؤسسة: لا يمكن لأي وكيل ذكاء اصطناعي الوصول لقواعد البيانات بمجرد رسمه في المخطط. الصلاحيات تُمنح حتمياً بقرار إداري مستقل.
        </TooltipContent>
      </Tooltip>

      {/* ── Main Layout: Palette + Canvas ──────────────────── */}
      <div className="flex gap-4 h-[680px]">

        {/* Palette Sidebar */}
        <div className="w-52 flex-shrink-0 bg-slate-900 border border-slate-800 rounded-2xl p-3 space-y-3 text-xs overflow-y-auto">
          <div>
            <h4 className="font-black text-white text-[10px] uppercase tracking-wider">🎨 مكتبة قوالب السرب</h4>
            <p className="text-slate-500 text-[9px] mt-0.5">اسحب وأسقط العناصر على اللوحة</p>
          </div>

          <div className="space-y-1.5">
            {PALETTE_ITEMS.map((item) => (
              <Tooltip key={item.id}>
                <TooltipTrigger asChild>
                  <div
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('application/reactflow', item.id)}
                    className={`flex items-center gap-2 p-2 bg-slate-950 rounded-xl border cursor-grab active:cursor-grabbing transition-all ${item.color}`}
                  >
                    <span className="text-base">{item.icon}</span>
                    <div>
                      <p className="font-bold text-white text-[10px]">{item.label}</p>
                      <p className="text-slate-500 text-[9px]">{item.desc}</p>
                    </div>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="left" className="max-w-xs bg-slate-900 border border-rose-500/40 text-slate-200 text-xs p-3 shadow-2xl leading-relaxed dir-rtl text-right">
                  <p className="font-bold text-rose-300 mb-1">{item.icon} {item.label}</p>
                  <p className="text-[11px] text-slate-300">{item.tooltip}</p>
                </TooltipContent>
              </Tooltip>
            ))}
          </div>

          {/* Pattern Selector */}
          <div className="pt-2 border-t border-slate-800">
            <p className="text-slate-500 text-[9px] font-bold uppercase mb-1.5">نمط التواصل والتنسيق</p>
            <div className="space-y-1">
              {EDGE_LEGEND.map(({ pattern: p, color, label, desc }) => (
                <Tooltip key={p}>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => applyPatternEdges(p)}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg border text-[9px] font-bold transition-all ${pattern === p ? 'bg-slate-800 border-rose-500/50 text-white' : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'}`}
                    >
                      <span className="w-3 h-0.5 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                      {label}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="left" className="max-w-xs bg-slate-900 border border-slate-700 text-slate-200 text-xs p-3 shadow-xl leading-relaxed dir-rtl text-right">
                    <p className="font-bold text-slate-200 mb-1">{label}</p>
                    <p className="text-[11px] text-slate-300">{desc}</p>
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          </div>

          {/* Fan-Out Limit Input */}
          <div className="pt-2 border-t border-slate-800">
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="cursor-pointer">
                  <p className="text-slate-500 text-[9px] font-bold uppercase mb-1">سقف التوازي الأقصى</p>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={SWARM_PLATFORM_CEILINGS.MAX_FAN_OUT}
                      value={fanOutLimit}
                      onChange={(e) => setFanOutLimit(Number(e.target.value))}
                      className="w-12 bg-slate-950 border border-slate-800 rounded-lg p-1 text-[10px] text-amber-400 font-mono text-center font-bold"
                    />
                    <span className="text-[9px] text-slate-500">/ {SWARM_PLATFORM_CEILINGS.MAX_FAN_OUT} أقصى حد</span>
                  </div>
                </div>
              </TooltipTrigger>
              <TooltipContent side="left" className="max-w-xs bg-slate-900 border border-amber-500/40 text-slate-200 text-xs p-3 shadow-xl leading-relaxed text-right">
                <b>سقف التوازي:</b> الحد الأقصى لعدد الوكلاء المستقلين الذين يمكنهم العمل بالتوازي في نفس اللحظة للحفاظ على استقرار النظام وميزانية الذكاء الاصطناعي.
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* ReactFlow Canvas */}
        <div className="flex-1 rounded-2xl border border-slate-800 overflow-hidden" ref={reactFlowWrapper}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onDrop={onDrop}
            onDragOver={onDragOver}
            nodeTypes={NODE_TYPES}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            deleteKeyCode="Delete"
            proOptions={{ hideAttribution: true }}
            style={{ background: '#0a0f1a' }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#1e293b" />
            <Controls
              className="!bg-slate-900 !border-slate-700 !rounded-xl !shadow-xl"
              showInteractive={false}
            />
            <MiniMap
              nodeColor={(n) =>
                n.type === 'coordinator' ? '#7c3aed'
                : n.type === 'agent_slot' ? '#be123c'
                : n.type === 'fan_out' ? '#b45309'
                : n.type === 'fan_in' ? '#047857'
                : n.type === 'result' ? '#6d28d9'
                : '#334155'
              }
              maskColor="rgba(0,0,0,0.6)"
              className="!bg-slate-900 !border-slate-800 !rounded-xl"
            />
          </ReactFlow>
        </div>
      </div>

      {/* ── Edge Legend Footer ─────────────────────────────────────── */}
      <div className="flex items-center gap-4 flex-wrap bg-slate-900 border border-slate-800 rounded-xl px-4 py-2">
        <span className="text-[10px] text-slate-500 font-bold uppercase">دليل أنماط التوصيل:</span>
        {EDGE_LEGEND.map(({ pattern: p, color, label, desc }) => (
          <Tooltip key={p}>
            <TooltipTrigger asChild>
              <div className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer">
                <span className="w-6 h-0.5 rounded-full" style={{ backgroundColor: color }} />
                {label}
              </div>
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-xs bg-slate-900 border border-slate-700 text-slate-200 text-xs p-2.5 shadow-xl leading-relaxed text-right">
              {desc}
            </TooltipContent>
          </Tooltip>
        ))}
        <span className="text-[10px] text-slate-500 mr-auto">اسحب من الدائرة (○) للتوصيل · اضغط Delete لحذف أي عقدة محددة</span>
      </div>

      {/* ── Simulation Logs ─────────────────────────────────── */}
      {simLogs.length > 0 && (
        <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3 font-mono">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="text-xs font-bold text-slate-300 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
              سجل محاكاة السرب المباشر (Swarm Canvas Trace)
            </span>
            <Badge className="bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px]">تتبع حي</Badge>
          </div>
          <div className="max-h-[160px] overflow-y-auto space-y-0.5 text-[11px] dir-ltr text-left">
            {simLogs.map((log, i) => (
              <p key={i} className={
                log.includes('الضوابط') || log.includes('CONSTITUTIONAL') ? 'text-rose-300 font-bold'
                : log.includes('تجميع') || log.includes('مرحلة') ? 'text-amber-300'
                : log.includes('نطاق') || log.includes('بيانات') ? 'text-emerald-400'
                : 'text-slate-300'
              }>{log}</p>
            ))}
          </div>
        </div>
      )}

      {/* ── Swarm Role Assignment Modal ───────────────────────── */}
      {inspectedSlot && (
        <SwarmRoleAssignmentModal
          slot={inspectedSlot}
          authPhase={authPhase}
          onClose={() => setInspectedSlot(null)}
        />
      )}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════
   EXPORT — Wrapped with ReactFlowProvider & TooltipProvider
   ════════════════════════════════════════════════════════════════ */
export const WorkspaceSwarmStudio: React.FC = () => (
  <TooltipProvider delayDuration={150}>
    <ReactFlowProvider>
      <SwarmCanvasInner />
    </ReactFlowProvider>
  </TooltipProvider>
);

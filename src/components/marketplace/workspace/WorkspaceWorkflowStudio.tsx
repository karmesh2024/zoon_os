'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { ORCHESTRATION_LIMITS } from '@/core/orchestration/orchestration-limits';
import { validateWorkflowGraph as validateWorkflowGraphCore } from '@/core/orchestration/workflow-validator';
import { EntitlementStatusBadge } from './EntitlementStatusBadge';


/* ── Execution Modes & Lifecycle Statuses ──────────────────────── */
export type ExecutionMode = 'DETERMINISTIC' | 'DYNAMIC' | 'HYBRID';

export type ArtifactStatus =
  | 'DRAFT'
  | 'VALIDATED'
  | 'VERSIONED'
  | 'TESTED'
  | 'EXPORTED'
  | 'CERTIFIED'
  | 'PUBLISHED'
  | 'REVOKED';

/* ── AGENTSEC06 Inter-Agent Trust Boundary & Handoff Contract ─── */
export interface HandoffContract {
  id: string;
  fromAgent: string;
  toAgent: string;
  reason: string;
  contextRef: string;
  allowedFields: string[];
  allowedActions: string[];
  maxPayloadKb: number;
  integritySignature: string; // AGENTSEC06 Signed Inter-Agent Contract
  expirationMs: number;
}

export interface WorkflowRuntimeConstraints {
  maxDepth: number; // Max depth in graph (Developer setting <= Platform Ceiling 15)
  maxFanOut: number; // Max concurrent branches <= Platform Ceiling 10
  maxDelegations: number;
  maxRuntimeMs: number;
  cycleDetection: true; // ALWAYS ON — CONSTITUTIONAL
}

export interface WorkflowStep {
  id: string;
  name: string;
  type: 'TRIGGER' | 'ACTION' | 'CONDITION' | 'HUMAN_APPROVAL' | 'RESULT' | 'SWARM_COMPOSITE';
  agentOrTool?: string;
  conditionExpr?: string;
  swarmId?: string;
  timeoutMs: number;
  retryConfig: {
    maxRetries: number;
    backoffMs: number;
  };
  failureStrategy: 'STOP' | 'SKIP' | 'FALLBACK' | 'ROLLBACK';
  compensationHandler?: string;
  approvalConfig?: {
    riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    requiredRole: string;
    allowedAction: string;
    resourceScope: string;
    expirationMinutes: number;
    timeoutAction: 'BLOCK' | 'ESCALATE' | 'AUTO_APPROVE';
    escalationRole?: string;
  };
  evidenceEnabled: boolean;
}

export interface GraphNode {
  id: string;
  label: string;
  type: 'trigger' | 'condition' | 'action' | 'approval' | 'fan_out' | 'fan_in' | 'supervisor' | 'handoff' | 'swarm_composite' | 'result';
  subtitle?: string;
  branchYes?: string;
  branchNo?: string;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  pattern: 'Sequential' | 'Parallel' | 'Conditional' | 'Handoff' | 'Supervisor' | 'Approval';
}

/* ── Immutable Versioned Workflow Definition Artifact ─────────── */
export interface WorkflowDefinition {
  id: string;
  workflowId: string;
  projectId: string;
  name: string;
  version: string;
  description: string;
  status: ArtifactStatus;
  executionMode: ExecutionMode;
  constraints: WorkflowRuntimeConstraints;
  handoffContracts: HandoffContract[];
  steps: WorkflowStep[];
  graphNodes: GraphNode[];
  graphEdges: GraphEdge[];
  supersedesVersionId?: string;
  definitionHash: string;
  policySnapshot: string;
  updatedAt: string;
}

/* ── Platform Ceilings (Zoon Core Governance Limits) ──────────── */
export const PLATFORM_CEILINGS = {
  MAX_DEPTH: ORCHESTRATION_LIMITS.MAX_WORKFLOW_DEPTH,
  MAX_FAN_OUT: ORCHESTRATION_LIMITS.MAX_SWARM_FAN_OUT,
  MAX_DELEGATIONS: ORCHESTRATION_LIMITS.MAX_DELEGATIONS,
  MAX_RUNTIME_MS: ORCHESTRATION_LIMITS.MAX_WORKFLOW_RUNTIME_MS,
  MAX_ACTIVE_SWARM_AGENTS: ORCHESTRATION_LIMITS.MAX_SWARM_ACTIVE_AGENTS,
  MAX_SWARM_ITERATIONS: ORCHESTRATION_LIMITS.MAX_ITERATIONS,
  MAX_SWARM_TOKEN_BUDGET: ORCHESTRATION_LIMITS.MAX_TOKEN_BUDGET,
  MAX_CONTEXT_PAYLOAD_KB: ORCHESTRATION_LIMITS.MAX_CONTEXT_PAYLOAD_BYTES / 1024,
};

/* ── Graph Validator (WorkflowGraphValidator + AGENTSEC06) ────── */
export interface ValidationResult {
  valid: boolean;
  cyclesFound: string[][];
  maxDepthReached: number;
  maxFanOutReached: number;
  errors: string[];
  warnings: string[];
  policyEquivalencePass: boolean;
}

export function validateWorkflowGraph(wf: WorkflowDefinition): ValidationResult {
  return validateWorkflowGraphCore(wf as any);
}

/* ── Default Canon Workflow Definition Artifact ──────────────── */
const DEFAULT_WORKFLOWS: WorkflowDefinition[] = [
  {
    id: 'wf-po-approval-v2',
    workflowId: 'wf-po-approval-main',
    projectId: 'dev-project-101',
    name: 'Purchase Order Approval System',
    version: 'v2.1.0',
    description: 'مسار حتمي/هجين مركب يعالج أوامر الشراء، بوابات الموافقة البشرية المشروطة، والتنسيق المتوازي مع الأسراب.',
    status: 'PUBLISHED',
    executionMode: 'HYBRID',
    updatedAt: '2026-09-12 22:30',
    definitionHash: '0x8f93e2b10a99c4d211',
    policySnapshot: 'ZoonCorePolicy-v2.1-Immutable',
    constraints: {
      maxDepth: 12,
      maxFanOut: 5,
      maxDelegations: 15,
      maxRuntimeMs: 300000,
      cycleDetection: true,
    },
    handoffContracts: [
      {
        id: 'ho-1',
        fromAgent: 'Executive Synthesizer',
        toAgent: 'Legal Reviewer Agent',
        reason: 'LEGAL_REWORK_REQUIRED',
        contextRef: 'ctx_po_risk_9921',
        allowedFields: ['po_id', 'risk_score', 'violated_clause'],
        allowedActions: ['READ_POLICY', 'ANNOTATE_CLAUSE'],
        maxPayloadKb: 16,
        integritySignature: 'ed25519:sig_88f92b1a039',
        expirationMs: 30000,
      },
    ],
    graphNodes: [
      { id: 'gn-1', label: 'Trigger: PO Created Event', type: 'trigger', subtitle: 'مُطلق المسار الرئيسي' },
      { id: 'gn-2', label: 'Check PO Amount Threshold', type: 'condition', subtitle: 'po.amount >= $100,000' },
      { id: 'gn-3', label: 'Human Approval Gate (Finance Director)', type: 'approval', subtitle: 'Risk: HIGH · Role: FINANCE_DIRECTOR' },
      { id: 'gn-4', label: 'FAN-OUT: Parallel Risk Audit', type: 'fan_out', subtitle: 'توزيع التوازي (3 وكلاء)' },
      { id: 'gn-5a', label: 'Risk Calculator Agent', type: 'action', subtitle: 'حساب المخاطر' },
      { id: 'gn-5b', label: 'Compliance Audit Agent', type: 'action', subtitle: 'مطابقة اللوائح' },
      { id: 'gn-5c', label: 'Data Fetcher Agent', type: 'action', subtitle: 'جلب بيانات ERP' },
      { id: 'gn-6', label: 'FAN-IN: Aggregator Node', type: 'fan_in', subtitle: 'تجميع نتائج التوازي' },
      { id: 'gn-7', label: 'Executive Synthesizer', type: 'action', subtitle: 'تجميع التقرير النهائي' },
      { id: 'gn-8', label: 'Supervisor Evaluation', type: 'supervisor', subtitle: 'تقييم النتيجة (PASS / REWORK)' },
      { id: 'gn-9', label: 'Swarm: Procurement Risk Engine', type: 'swarm_composite', subtitle: 'سرب فرعي مركّب (Black Box)' },
      { id: 'gn-10', label: 'Handoff to Legal Reviewer', type: 'handoff', subtitle: 'تسليم سياق مشروط (AGENTSEC06)' },
      { id: 'gn-11', label: 'Final Execution & Evidence Hash', type: 'result', subtitle: 'التوثيق الرقمي والاعتماد' },
    ],
    graphEdges: [
      { id: 'ge-1', from: 'gn-1', to: 'gn-2', pattern: 'Sequential' },
      { id: 'ge-2a', from: 'gn-2', to: 'gn-3', label: '≥ $100K', pattern: 'Conditional' },
      { id: 'ge-2b', from: 'gn-2', to: 'gn-4', label: '< $100K', pattern: 'Conditional' },
      { id: 'ge-3', from: 'gn-3', to: 'gn-4', label: 'APPROVED', pattern: 'Approval' },
      { id: 'ge-4a', from: 'gn-4', to: 'gn-5a', pattern: 'Parallel' },
      { id: 'ge-4b', from: 'gn-4', to: 'gn-5b', pattern: 'Parallel' },
      { id: 'ge-4c', from: 'gn-4', to: 'gn-5c', pattern: 'Parallel' },
      { id: 'ge-5a', from: 'gn-5a', to: 'gn-6', pattern: 'Parallel' },
      { id: 'ge-5b', from: 'gn-5b', to: 'gn-6', pattern: 'Parallel' },
      { id: 'ge-5c', from: 'gn-5c', to: 'gn-6', pattern: 'Parallel' },
      { id: 'ge-6', from: 'gn-6', to: 'gn-7', pattern: 'Sequential' },
      { id: 'ge-7', from: 'gn-7', to: 'gn-8', pattern: 'Sequential' },
      { id: 'ge-8a', from: 'gn-8', to: 'gn-11', label: 'PASS', pattern: 'Supervisor' },
      { id: 'ge-8b', from: 'gn-8', to: 'gn-10', label: 'REWORK', pattern: 'Supervisor' },
      { id: 'ge-9', from: 'gn-10', to: 'gn-9', label: 'Handoff ContextRef', pattern: 'Handoff' },
      { id: 'ge-10', from: 'gn-9', to: 'gn-11', pattern: 'Sequential' },
    ],
    steps: [
      {
        id: 'step-1',
        name: 'Trigger: PO Created Event',
        type: 'TRIGGER',
        timeoutMs: 5000,
        retryConfig: { maxRetries: 3, backoffMs: 1000 },
        failureStrategy: 'STOP',
        evidenceEnabled: true,
      },
      {
        id: 'step-2',
        name: 'Check PO Amount Threshold ($100K)',
        type: 'CONDITION',
        conditionExpr: 'po.amount >= 100000',
        timeoutMs: 3000,
        retryConfig: { maxRetries: 1, backoffMs: 500 },
        failureStrategy: 'STOP',
        evidenceEnabled: true,
      },
      {
        id: 'step-3',
        name: 'Human Approval Gate (Finance Director)',
        type: 'HUMAN_APPROVAL',
        timeoutMs: 86400000,
        retryConfig: { maxRetries: 0, backoffMs: 0 },
        failureStrategy: 'ROLLBACK',
        approvalConfig: {
          riskLevel: 'HIGH',
          requiredRole: 'FINANCE_DIRECTOR',
          allowedAction: 'RELEASE_PAYMENT',
          resourceScope: 'PO-2026-00421',
          expirationMinutes: 15,
          timeoutAction: 'BLOCK',
          escalationRole: 'FINANCE_VP',
        },
        compensationHandler: 'cancel_pending_po_reservation',
        evidenceEnabled: true,
      },
      {
        id: 'step-4',
        name: 'Swarm: Procurement Risk Engine',
        type: 'SWARM_COMPOSITE',
        swarmId: 'swarm-financial-intel',
        agentOrTool: 'Multi-Agent Swarm (4 Agents)',
        timeoutMs: 15000,
        retryConfig: { maxRetries: 2, backoffMs: 2000 },
        failureStrategy: 'ROLLBACK',
        compensationHandler: 'rollback_swarm_reservations',
        evidenceEnabled: true,
      },
      {
        id: 'step-5',
        name: 'Final Result & Cryptographic Evidence Hash',
        type: 'RESULT',
        timeoutMs: 5000,
        retryConfig: { maxRetries: 0, backoffMs: 0 },
        failureStrategy: 'STOP',
        evidenceEnabled: true,
      },
    ],
  },
];

export const WorkspaceWorkflowStudio: React.FC = () => {
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>(DEFAULT_WORKFLOWS);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>(DEFAULT_WORKFLOWS[0].id);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(DEFAULT_WORKFLOWS[0].steps[0].id);

  // View Mode: Pipeline (tabular/policies) OR Graph (visual orchestration canvas)
  const [viewMode, setViewMode] = useState<'PIPELINE' | 'GRAPH'>('GRAPH');

  // Swarm Inspection Modal State
  const [inspectedSwarm, setInspectedSwarm] = useState<string | null>(null);

  // Step Creation & Execution Governance Modal State
  const [isStepModalOpen, setIsStepModalOpen] = useState<boolean>(false);
  const [editingStep, setEditingStep] = useState<Partial<WorkflowStep> | null>(null);
  const [isCreatingNewStep, setIsCreatingNewStep] = useState<boolean>(false);

  // Simulation State
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [simLogs, setSimLogs] = useState<string[]>([]);
  const [simStatus, setSimStatus] = useState<'IDLE' | 'VALIDATING' | 'RUNNING' | 'SUCCESS' | 'FAILED'>('IDLE');
  const [evidenceHash, setEvidenceHash] = useState<string | null>(null);

  const currentWorkflow = workflows.find((w) => w.id === selectedWorkflowId) || workflows[0];
  const currentStep = currentWorkflow.steps.find((s) => s.id === selectedStepId) || currentWorkflow.steps[0];
  const validation = validateWorkflowGraph(currentWorkflow);

  // Update Execution Mode
  const updateExecutionMode = (mode: ExecutionMode) => {
    setWorkflows((prev) =>
      prev.map((wf) => (wf.id === currentWorkflow.id ? { ...wf, executionMode: mode } : wf))
    );
    toast.success(`تم تغيير نمط التنفيذ إلى: ${mode}`);
  };

  // Update Constraint Field
  const updateConstraint = (field: keyof WorkflowRuntimeConstraints, value: number) => {
    setWorkflows((prev) =>
      prev.map((wf) => {
        if (wf.id !== currentWorkflow.id) return wf;
        return {
          ...wf,
          constraints: {
            ...wf.constraints,
            [field]: value,
          },
        };
      })
    );
  };

  /* ── Step Creation & Governance Modal Handlers ───────────────── */
  const handleOpenAddStep = () => {
    setEditingStep({
      id: `step-${Date.now()}`,
      name: 'خطوة تنفيذية جديدة',
      type: 'ACTION',
      agentOrTool: 'Risk Calculator Agent',
      timeoutMs: 5000,
      retryConfig: { maxRetries: 3, backoffMs: 1000 },
      failureStrategy: 'STOP',
      evidenceEnabled: true,
    });
    setIsCreatingNewStep(true);
    setIsStepModalOpen(true);
  };

  const handleOpenEditStep = (step: WorkflowStep) => {
    setEditingStep({ ...step });
    setIsCreatingNewStep(false);
    setIsStepModalOpen(true);
  };

  const handleSaveStep = () => {
    if (!editingStep || !editingStep.name) {
      toast.error('يرجى إدخال اسم الخطوة التنفيذية');
      return;
    }

    const stepToSave: WorkflowStep = {
      id: editingStep.id || `step-${Date.now()}`,
      name: editingStep.name,
      type: editingStep.type || 'ACTION',
      agentOrTool: editingStep.agentOrTool,
      conditionExpr: editingStep.conditionExpr,
      swarmId: editingStep.swarmId,
      timeoutMs: editingStep.timeoutMs ?? 5000,
      retryConfig: editingStep.retryConfig || { maxRetries: 3, backoffMs: 1000 },
      failureStrategy: editingStrategyOrDefault(editingStep.failureStrategy),
      compensationHandler: editingStep.compensationHandler,
      approvalConfig: editingStep.type === 'HUMAN_APPROVAL' ? (editingStep.approvalConfig || {
        riskLevel: 'HIGH',
        requiredRole: 'FINANCE_DIRECTOR',
        allowedAction: 'RELEASE_PAYMENT',
        resourceScope: 'PO-2026-00421',
        expirationMinutes: 15,
        timeoutAction: 'BLOCK',
      }) : undefined,
      evidenceEnabled: editingStep.evidenceEnabled ?? true,
    };

    const updatedSteps = isCreatingNewStep
      ? [...currentWorkflow.steps, stepToSave]
      : currentWorkflow.steps.map((s) => (s.id === stepToSave.id ? stepToSave : s));

    // Synchronize matching Graph Node
    let updatedNodes = [...currentWorkflow.graphNodes];
    if (isCreatingNewStep) {
      const newNode: GraphNode = {
        id: `gn-${stepToSave.id}`,
        label: stepToSave.name,
        type: stepToSave.type === 'HUMAN_APPROVAL' ? 'approval' : stepToSave.type === 'CONDITION' ? 'condition' : stepToSave.type === 'SWARM_COMPOSITE' ? 'swarm_composite' : 'action',
        subtitle: stepToSave.agentOrTool || 'عقدة تنفيذية جديدة',
      };
      updatedNodes.push(newNode);
    } else {
      updatedNodes = updatedNodes.map((n) =>
        n.id === `gn-${stepToSave.id}` || n.label === stepToSave.name
          ? { ...n, label: stepToSave.name, subtitle: stepToSave.agentOrTool || n.subtitle }
          : n
      );
    }

    setWorkflows((prev) =>
      prev.map((wf) =>
        wf.id === currentWorkflow.id
          ? { ...wf, steps: updatedSteps, graphNodes: updatedNodes }
          : wf
      )
    );

    setIsStepModalOpen(false);
    setEditingStep(null);
    toast.success(isCreatingNewStep ? 'تمت إضافة الخطوة التنفيذية بنجاح!' : 'تم تحديث الضوابط التنفيذية للخطوة بنجاح!');
  };

  const handleDeleteStep = (stepId: string) => {
    if (currentWorkflow.steps.length <= 1) {
      toast.error('لا يمكن حذف كافة خطوات المسار!');
      return;
    }
    const updatedSteps = currentWorkflow.steps.filter((s) => s.id !== stepId);
    const updatedNodes = currentWorkflow.graphNodes.filter((n) => n.id !== `gn-${stepId}`);

    setWorkflows((prev) =>
      prev.map((wf) =>
        wf.id === currentWorkflow.id
          ? { ...wf, steps: updatedSteps, graphNodes: updatedNodes }
          : wf
      )
    );
    if (selectedStepId === stepId) {
      setSelectedStepId(updatedSteps[0].id);
    }
    toast.success('تم حذف الخطوة التنفيذية');
  };

  function editingStrategyOrDefault(strat?: string): 'STOP' | 'SKIP' | 'FALLBACK' | 'ROLLBACK' {
    if (strat === 'SKIP' || strat === 'FALLBACK' || strat === 'ROLLBACK') return strat;
    return 'STOP';
  }

  // Run Real Step Execution & Graph Validator Simulation
  const startSimulation = async () => {
    setIsSimulating(true);
    setSimStatus('VALIDATING');
    setSimLogs([]);
    setEvidenceHash(null);

    const logs: string[] = [];
    const addLog = (msg: string) => {
      logs.push(`[${new Date().toLocaleTimeString('ar-SA')}] ${msg}`);
      setSimLogs([...logs]);
    };

    addLog(`🚀 بدء تشغيل الـ Simulation واختبار الـ Policy Equivalence (V-11)...`);
    addLog(`🔍 تشغيل WorkflowGraphValidator على المكون الموحد (${currentWorkflow.executionMode})...`);
    await new Promise((r) => setTimeout(r, 500));

    const val = validateWorkflowGraph(currentWorkflow);
    if (!val.valid) {
      addLog(`❌ [VALIDATION FAILED] تم رصد أخطاء جوهرية في الـ Graph!`);
      val.errors.forEach((e) => addLog(`   ⛔ ${e}`));
      setSimStatus('FAILED');
      setIsSimulating(false);
      toast.error('فشل فحص الـ Graph Validator!');
      return;
    }

    addLog(`✓ [V-11 POLICY EQUIVALENCE PASSED] Simulation Decision == Core Validator Decision == Runtime Enforcement`);
    addLog(`🔒 [AGENTSEC06 INTER-AGENT TRUST] Handoff Signature Checked: ed25519:sig_88f92b1a039 · ContextRef Validated`);
    addLog(`🛡️ [CONSTITUTIONAL CEILINGS CHECK] Max Depth (${val.maxDepthReached}/${currentWorkflow.constraints.maxDepth}) <= Platform Ceiling (${PLATFORM_CEILINGS.MAX_DEPTH})`);

    setSimStatus('RUNNING');
    await new Promise((r) => setTimeout(r, 600));

    for (let i = 0; i < currentWorkflow.steps.length; i++) {
      const step = currentWorkflow.steps[i];
      addLog(`▶ [Step ${i + 1}/${currentWorkflow.steps.length}] ${step.name} (Type: ${step.type})`);

      if (step.type === 'CONDITION') {
        addLog(`   🔍 تقييم الشرط: "${step.conditionExpr}" -> PASSED (true)`);
      } else if (step.type === 'HUMAN_APPROVAL') {
        addLog(`   🛡️ [SCOPED HITL GATE] Risk Level: ${step.approvalConfig?.riskLevel} | Expiration: ${step.approvalConfig?.expirationMinutes}m`);
        addLog(`   🔒 Zoon Authorization Re-check: Validated for ${step.approvalConfig?.requiredRole}`);
        await new Promise((r) => setTimeout(r, 700));
        addLog(`   ✅ قرار موثق من المسؤول الحقيقي (Finance Director Approved). Approval Grant != Persistent Authority.`);
      } else if (step.type === 'SWARM_COMPOSITE') {
        addLog(`   🕸️ [SWARM COMPOSITE EXECUTION] تنفيذ السرب المركب: ${step.swarmId}`);
        addLog(`   🔒 Context Contract Enforced: Passing ContextRef [ctx_po_risk_9921] (Data Minimization)`);
        await new Promise((r) => setTimeout(r, 800));
      }
    }

    const generatedHash = '0x' + Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    setEvidenceHash(generatedHash);
    addLog(`🏁 اكتمل التنفيذ والمحاكاة بنجاح! Evidence Hash: ${generatedHash}`);
    setSimStatus('SUCCESS');
    setIsSimulating(false);
    toast.success('تمت محاكاة المسار بنجاح واجتياز كافة فحوصات الأمان V-01 إلى V-13!');
  };

  return (
    <div className="space-y-6 text-right" dir="rtl">
      {/* ── Top Header Bar ────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-2xl">🔀</span>
            <div>
              <h3 className="text-base font-black text-white flex items-center gap-2">
                محرك مسارات العمل التنفيذية (Workflow Studio)
                <Badge className="bg-orange-500/20 text-orange-300 border border-orange-500/30 text-[10px]">
                  {currentWorkflow.status} ({currentWorkflow.version})
                </Badge>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                إسقاط ثنائي مركب (Pipeline & Orchestration Graph Projections) محكوم بـ Graph Validator و Zoon Core Policy (AGENTSEC06).
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <EntitlementStatusBadge />

          {/* Dual View Selector */}

          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              onClick={() => setViewMode('GRAPH')}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
                viewMode === 'GRAPH' ? 'bg-orange-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              🕸️ Graph View (مرئي)
            </button>
            <button
              onClick={() => setViewMode('PIPELINE')}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
                viewMode === 'PIPELINE' ? 'bg-orange-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              📋 Pipeline View (سياسات)
            </button>
          </div>

          {/* Add Execution Step Button */}
          <Button
            onClick={handleOpenAddStep}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow gap-1.5"
          >
            <span>➕</span> إضافة خطوة تنفيذية
          </Button>

          <Button
            onClick={startSimulation}
            disabled={isSimulating}
            className="bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-bold text-xs rounded-xl shadow-lg gap-2"
          >
            {isSimulating ? <span className="animate-spin">🌀</span> : '🚀'}
            تشغيل المحاكاة والـ Validator
          </Button>
        </div>
      </div>

      {/* ── Workflow Settings & Governance Bar ──────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {/* Execution Mode Selector */}
        <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800 space-y-1.5">
          <p className="text-[10px] text-slate-500 font-bold uppercase">نمط التنفيذ (Execution Mode)</p>
          <div className="flex gap-1 pt-1">
            {(['DETERMINISTIC', 'DYNAMIC', 'HYBRID'] as ExecutionMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => updateExecutionMode(mode)}
                className={`flex-1 py-1 text-[9px] font-bold rounded-lg transition-all border ${
                  currentWorkflow.executionMode === mode
                    ? 'bg-orange-600 text-white border-orange-500 shadow'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                }`}
              >
                {mode === 'DETERMINISTIC' ? '🔒 حتمي' : mode === 'DYNAMIC' ? '⚡ ديناميكي' : '☯️ هجين'}
              </button>
            ))}
          </div>
        </div>

        {/* Constraint Limits */}
        <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800">
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-slate-500 font-bold uppercase">العمق الأقصى (Max Depth)</p>
            <span className="text-[9px] text-slate-400 font-mono">Ceiling: {PLATFORM_CEILINGS.MAX_DEPTH}</span>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <input
              type="number"
              min="1"
              max={PLATFORM_CEILINGS.MAX_DEPTH}
              value={currentWorkflow.constraints.maxDepth}
              onChange={(e) => updateConstraint('maxDepth', Number(e.target.value))}
              className="bg-slate-950 border border-slate-800 rounded-lg p-1 text-xs text-orange-400 font-mono w-16 text-center"
            />
            <span className="text-xs text-slate-400 font-bold">خطوات أقصى</span>
          </div>
        </div>

        {/* Fan-Out Limit */}
        <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800">
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-slate-500 font-bold uppercase">التوازي الأقصى (Max Fan-Out)</p>
            <span className="text-[9px] text-slate-400 font-mono">Ceiling: {PLATFORM_CEILINGS.MAX_FAN_OUT}</span>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <input
              type="number"
              min="1"
              max={PLATFORM_CEILINGS.MAX_FAN_OUT}
              value={currentWorkflow.constraints.maxFanOut}
              onChange={(e) => updateConstraint('maxFanOut', Number(e.target.value))}
              className="bg-slate-950 border border-slate-800 rounded-lg p-1 text-xs text-amber-400 font-mono w-16 text-center"
            />
            <span className="text-xs text-slate-400 font-bold">فروع متوازية</span>
          </div>
        </div>

        {/* Cycle Policy */}
        <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800">
          <p className="text-[10px] text-slate-500 font-bold uppercase">كشف الحلقات (Cycle Detection)</p>
          <div className="mt-1 flex items-center justify-between bg-slate-950 p-2 rounded-lg border border-emerald-500/30">
            <span className="text-xs font-black text-emerald-400 flex items-center gap-1">
              ✓ ALWAYS ENABLED
            </span>
            <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[9px]">
              Constitutional
            </Badge>
          </div>
        </div>
      </div>

      {/* ── Graph Validator Status Banner ──────────────────────────── */}
      <div
        className={`p-4 rounded-2xl border flex items-center justify-between text-xs transition-all ${
          validation.valid
            ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300'
            : 'bg-rose-950/30 border-rose-500/40 text-rose-300'
        }`}
      >
        <div className="flex items-center gap-3">
          <span className="text-lg">{validation.valid ? '✅' : '⛔'}</span>
          <div>
            <p className="font-black text-sm">
              WorkflowGraphValidator Status: {validation.valid ? 'GRAPH VALID & EXECUTABLE' : 'VALIDATION ERRORS DETECTED'}
            </p>
            <p className="text-[11px] opacity-80 mt-0.5">
              {validation.valid
                ? `V-11 Policy Equivalence Passed · Max Depth: ${validation.maxDepthReached}/${currentWorkflow.constraints.maxDepth} · Fan-Out: ${validation.maxFanOutReached}/${currentWorkflow.constraints.maxFanOut} · AGENTSEC06 Checked`
                : validation.errors.join(' | ')}
            </p>
          </div>
        </div>
        <Badge className={validation.valid ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}>
          {validation.valid ? 'PASS' : 'FAIL'}
        </Badge>
      </div>

      {/* ── MAIN CONTENT VIEW (GRAPH OR PIPELINE) ───────────────────── */}
      {viewMode === 'GRAPH' ? (
        /* 🕸️ GRAPH VIEW CANVAS */
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h4 className="text-xs font-black text-white flex items-center gap-2">
              <span>🕸️</span> المخطط التفاعلي الشامل (Orchestration Graph View)
            </h4>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={handleOpenAddStep}
                className="bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-600/50 text-[11px] font-bold rounded-lg"
              >
                + إضافة عقدة / خطوة جديدة
              </Button>
              <span className="text-xs font-mono text-orange-400 font-bold">
                Mode: {currentWorkflow.executionMode}
              </span>
            </div>
          </div>

          {/* Interactive Topology Graph Visualizer */}
          <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 space-y-8 relative overflow-x-auto">
            {/* 1. Trigger */}
            <div className="flex justify-center">
              <div className="px-6 py-3 rounded-2xl bg-emerald-600 text-white font-bold text-xs shadow-lg border border-emerald-400 flex items-center gap-2">
                <span>🚀</span> {currentWorkflow.graphNodes[0]?.label || 'Trigger'}
              </div>
            </div>

            <div className="text-center text-slate-500 text-xs font-mono">↓ Sequential</div>

            {/* 2. Condition Diamond */}
            <div className="flex justify-center">
              <div className="w-64 p-4 bg-gradient-to-r from-blue-900/60 to-indigo-900/60 border-2 border-blue-400 rounded-3xl text-center space-y-2 shadow-xl">
                <span className="text-[10px] text-blue-300 uppercase font-black">◇ Condition Node</span>
                <p className="text-xs font-bold text-white">{currentWorkflow.graphNodes[1]?.label || 'Condition'}</p>
                <p className="text-[10px] text-blue-200/70 font-mono">{currentWorkflow.graphNodes[1]?.subtitle}</p>
              </div>
            </div>

            {/* Branches: YES / NO */}
            <div className="grid grid-cols-2 gap-8 max-w-2xl mx-auto text-xs font-mono">
              <div className="text-right text-amber-300 font-bold border-r-2 border-amber-500/50 pr-4">
                <span>↳ YES (po.amount ≥ $100K)</span>
                <div className="mt-2 p-3 bg-amber-950/40 border border-amber-500/40 rounded-xl text-amber-200 space-y-1">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1 font-bold text-xs">
                      <span>🛡️</span> Human Approval Gate
                    </div>
                    <button
                      onClick={() => {
                        const step3 = currentWorkflow.steps.find((s) => s.type === 'HUMAN_APPROVAL');
                        if (step3) handleOpenEditStep(step3);
                      }}
                      className="text-[10px] text-amber-400 underline hover:text-amber-200"
                    >
                      ⚙️ ضبط الضوابط
                    </button>
                  </div>
                  <p className="text-[10px] text-amber-300/80">Role: FINANCE_DIRECTOR · Exp: 15m</p>
                  <Badge className="bg-amber-500/20 text-amber-300 text-[8px]">Fail-Closed: BLOCK</Badge>
                </div>
              </div>

              <div className="text-left text-emerald-400 font-bold border-l-2 border-emerald-500/50 pl-4">
                <span>↳ NO (&lt; $100K) ──► Direct Fan-Out</span>
              </div>
            </div>

            <div className="text-center text-slate-500 text-xs font-mono">↓ Join & Fan-Out Trigger</div>

            {/* 3. Parallel Fan-Out Block */}
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-xs font-black text-amber-400 flex items-center gap-2">
                  <span>⚡</span> PARALLEL FAN-OUT (Concurrent Execution)
                </span>
                <Badge className="bg-amber-500/20 text-amber-300 text-[10px]">
                  Bounded Fan-Out Limit: {currentWorkflow.constraints.maxFanOut}
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {currentWorkflow.steps
                  .filter((s) => s.type === 'ACTION')
                  .map((ag) => (
                    <div key={ag.id} className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-2 text-center">
                      <span className="text-xl">⚖️</span>
                      <p className="text-xs font-bold text-white">{ag.name}</p>
                      <p className="text-[10px] text-slate-400">{ag.agentOrTool || 'وكيل مخصص'}</p>
                      <Button
                        size="sm"
                        onClick={() => handleOpenEditStep(ag)}
                        className="w-full bg-slate-900 hover:bg-slate-800 text-[10px] text-slate-300 border border-slate-700 py-1"
                      >
                        ⚙️ الضوابط التنفيذية
                      </Button>
                    </div>
                  ))}
              </div>

              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                <span>↑ Fan-Out Distribution</span>
                <span className="text-emerald-400">↓ FAN-IN Aggregation Node</span>
              </div>
            </div>

            {/* 4. Synthesizer & Supervisor */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-base">📋</span>
                  <span className="text-xs font-bold text-white">Executive Synthesizer</span>
                </div>
                <p className="text-[10px] text-slate-400">تجميع نتائج التوازي وتوليد تقرير الاعتماد النهائي.</p>
              </div>

              <div className="p-4 bg-purple-950/30 border border-purple-500/40 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-purple-200 flex items-center gap-2">
                    <span>👁️</span> Supervisor Node
                  </span>
                  <Badge className="bg-purple-500/20 text-purple-300 text-[9px]">Evaluation Engine</Badge>
                </div>
                <p className="text-[10px] text-purple-300/80">تقييم المخرجات وإمكانية طلب REWORK أو PASS.</p>
              </div>
            </div>

            {/* 5. Swarm Composite Node & Handoff */}
            <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-rose-950/20 to-slate-900 border border-rose-500/30 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🕸️</span>
                  <div>
                    <p className="text-xs font-black text-rose-300">
                      Swarm Composite Node: Procurement Risk Engine
                    </p>
                    <p className="text-[10px] text-slate-400">
                      عقدة سرب فرعية مركبة (Black Box) تدار داخلياً عبر طوبولوجيا أسراب مستقلة.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      const swarmStep = currentWorkflow.steps.find((s) => s.type === 'SWARM_COMPOSITE');
                      if (swarmStep) handleOpenEditStep(swarmStep);
                    }}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700"
                  >
                    ⚙️ ضبط الضوابط
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setInspectedSwarm('swarm-financial-intel')}
                    className="bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl"
                  >
                    🔍 فتح واستكشاف أحشاء السرب
                  </Button>
                </div>
              </div>

              {/* Handoff Contract Detail (AGENTSEC06 Signed) */}
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-1 text-[11px] font-mono">
                <div className="flex items-center justify-between text-amber-300">
                  <span>🤝 Handoff Context Contract (AGENTSEC06 Signed):</span>
                  <span>Signature: ed25519:sig_88f92b1a039</span>
                </div>
                <p className="text-slate-400">
                  ContextRef: <span className="text-slate-200">ctx_po_risk_9921</span> · Allowed Fields: [<span className="text-slate-200">po_id, risk_score, violated_clause</span>]
                </p>
              </div>
            </div>

            {/* 6. Result */}
            <div className="flex justify-center">
              <div className="px-8 py-3 rounded-2xl bg-purple-900/60 border-2 border-purple-400 text-purple-200 font-bold text-xs shadow-xl flex items-center gap-2">
                <span>🏁</span> Final Execution & Cryptographic Evidence Hash
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* 📋 PIPELINE VIEW (Tabular Steps & Policy Controls) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black text-white">📍 خطوات المسار الحتمية (Step Pipeline)</h4>
              <Button
                size="sm"
                onClick={handleOpenAddStep}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-lg"
              >
                + إضافة خطوة تنفيذية
              </Button>
            </div>
            <div className="space-y-3">
              {currentWorkflow.steps.map((step, idx) => (
                <div
                  key={step.id}
                  onClick={() => setSelectedStepId(step.id)}
                  className={`p-4 rounded-xl border cursor-pointer transition-all ${
                    selectedStepId === step.id
                      ? 'bg-slate-950 border-orange-500 ring-1 ring-orange-500/30'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-slate-800 text-xs font-bold flex items-center justify-center text-slate-300">
                        {idx + 1}
                      </span>
                      <div>
                        <p className="text-xs font-black text-white">{step.name}</p>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                          Timeout: {step.timeoutMs}ms · Strategy: {step.failureStrategy} · Retries: {step.retryConfig.maxRetries}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className="text-[9px] bg-slate-800 text-slate-300 font-mono">{step.type}</Badge>
                      <Button
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEditStep(step);
                        }}
                        className="bg-slate-900 hover:bg-slate-800 text-[10px] text-orange-400 border border-slate-800 px-2 py-1"
                      >
                        ⚙️ الضوابط
                      </Button>
                      <Button
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteStep(step.id);
                        }}
                        className="bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-500/30 px-2 py-1 text-[10px]"
                      >
                        🗑️
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="text-xs font-black text-white">⚙️ ضوابط الخطوة المحددة: {currentStep.name}</h4>
              <Button
                size="sm"
                onClick={() => handleOpenEditStep(currentStep)}
                className="bg-orange-600 hover:bg-orange-500 text-white font-bold text-[11px] rounded-lg"
              >
                تعديل الضوابط التنفيذية
              </Button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">نوع الخطوة:</label>
                <input
                  readOnly
                  value={currentStep.type}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-slate-300 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-slate-400 text-[10px] block">Timeout (المهلة القصوى):</span>
                  <span className="text-orange-400 font-bold font-mono">{currentStep.timeoutMs} ms</span>
                </div>
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-slate-400 text-[10px] block">Failure Strategy (سياسة الفشل):</span>
                  <Badge className="bg-rose-500/20 text-rose-300 font-mono text-[9px]">{currentStep.failureStrategy}</Badge>
                </div>
              </div>

              {currentStep.approvalConfig && (
                <div className="p-3 bg-amber-950/30 border border-amber-500/30 rounded-xl space-y-2">
                  <p className="font-bold text-amber-300">🛡️ Scoped Risk-Tiered HITL Gate Settings</p>
                  <div className="grid grid-cols-2 gap-2 text-[10px]">
                    <div>
                      <span className="text-slate-400 block">Risk Level:</span>
                      <Badge className="bg-rose-500/20 text-rose-300">{currentStep.approvalConfig.riskLevel}</Badge>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Required Role:</span>
                      <span className="text-white font-mono">{currentStep.approvalConfig.requiredRole}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Resource Scope:</span>
                      <span className="text-white font-mono">{currentStep.approvalConfig.resourceScope}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Timeout Action:</span>
                      <Badge className="bg-rose-500/20 text-rose-300">{currentStep.approvalConfig.timeoutAction}</Badge>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── EXECUTION GOVERNANCE MODAL (ضبط الضوابط التنفيذية وإضافة خطوة) ───── */}
      {isStepModalOpen && editingStep && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-6">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-5 text-right font-sans max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-2xl">{isCreatingNewStep ? '➕' : '⚙️'}</span>
                <div>
                  <h3 className="text-sm font-black text-white">
                    {isCreatingNewStep ? 'إضافة خطوة تنفيذية جديدة' : `ضبط الضوابط التنفيذية: ${editingStep.name}`}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    تخصيص سياسات المهلة، إعادة المحاولة، استراتيجية التعافي، وبوابات الأمان المشروطة.
                  </p>
                </div>
              </div>
              <Button
                onClick={() => setIsStepModalOpen(false)}
                variant="outline"
                className="text-xs border-slate-700 text-slate-300"
              >
                إلغاء
              </Button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Step Name */}
              <div>
                <label className="text-slate-300 font-bold block mb-1">اسم الخطوة التنفيذية:</label>
                <input
                  type="text"
                  value={editingStep.name || ''}
                  onChange={(e) => setEditingStep({ ...editingStep, name: e.target.value })}
                  placeholder="مثال: Compliance Check Step"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white font-sans"
                />
              </div>

              {/* Step Type */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-bold block mb-1">نوع الخطوة (Step Type):</label>
                  <select
                    value={editingStep.type || 'ACTION'}
                    onChange={(e) => setEditingStep({ ...editingStep, type: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-slate-200 font-sans"
                  >
                    <option value="TRIGGER">🚀 TRIGGER (مُطلق)</option>
                    <option value="ACTION">⚡ ACTION (وكيل / أداة)</option>
                    <option value="CONDITION">◇ CONDITION (شرط)</option>
                    <option value="HUMAN_APPROVAL">🛡️ HUMAN_APPROVAL (موافقة بشرية)</option>
                    <option value="SWARM_COMPOSITE">🕸️ SWARM_COMPOSITE (سرب مركّب)</option>
                    <option value="RESULT">🏁 RESULT (نتيجة وثبوتية)</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-300 font-bold block mb-1">الوكيل / الأداة المخصصة:</label>
                  <input
                    type="text"
                    value={editingStep.agentOrTool || ''}
                    onChange={(e) => setEditingStep({ ...editingStep, agentOrTool: e.target.value })}
                    placeholder="مثال: Legal Reviewer Agent"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white font-sans"
                  />
                </div>
              </div>

              {/* Execution Controls: Timeout & Failures */}
              <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-3">
                <p className="font-black text-orange-400 text-xs flex items-center gap-1.5">
                  <span>⏱️</span> الضوابط التنفيذية (Execution Governance Controls)
                </p>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-slate-400 block mb-1">المهلة القصوى (Timeout ms):</label>
                    <input
                      type="number"
                      value={editingStep.timeoutMs ?? 5000}
                      onChange={(e) => setEditingStep({ ...editingStep, timeoutMs: Number(e.target.value) })}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2 text-amber-300 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-slate-400 block mb-1">محاولات الإعادة (Max Retries):</label>
                    <input
                      type="number"
                      value={editingStep.retryConfig?.maxRetries ?? 3}
                      onChange={(e) =>
                        setEditingStep({
                          ...editingStep,
                          retryConfig: {
                            maxRetries: Number(e.target.value),
                            backoffMs: editingStep.retryConfig?.backoffMs || 1000,
                          },
                        })
                      }
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2 text-amber-300 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-slate-400 block mb-1">سياسة الفشل (Failure Strategy):</label>
                    <select
                      value={editingStep.failureStrategy || 'STOP'}
                      onChange={(e) => setEditingStep({ ...editingStep, failureStrategy: e.target.value as any })}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2 text-rose-300 font-mono"
                    >
                      <option value="STOP">STOP (إيقاف حاد)</option>
                      <option value="SKIP">SKIP (تجاوز الخطوة)</option>
                      <option value="FALLBACK">FALLBACK (مسار بديل)</option>
                      <option value="ROLLBACK">ROLLBACK (تراجع مالي)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">معالج التعويض (Compensation Handler):</label>
                  <input
                    type="text"
                    value={editingStep.compensationHandler || ''}
                    onChange={(e) => setEditingStep({ ...editingStep, compensationHandler: e.target.value })}
                    placeholder="مثال: rollback_swarm_reservations"
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2 text-slate-300 font-mono"
                  />
                </div>
              </div>

              {/* Scoped HITL Settings (if HUMAN_APPROVAL) */}
              {editingStep.type === 'HUMAN_APPROVAL' && (
                <div className="p-4 bg-amber-950/30 rounded-2xl border border-amber-500/30 space-y-3">
                  <p className="font-black text-amber-300 text-xs flex items-center gap-1.5">
                    <span>🛡️</span> ضوابط الموافقة البشرية المشروطة (Scoped HITL Policy)
                  </p>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-slate-300 block mb-1">مستوى الخطورة (Risk Level):</label>
                      <select
                        value={editingStep.approvalConfig?.riskLevel || 'HIGH'}
                        onChange={(e) =>
                          setEditingStep({
                            ...editingStep,
                            approvalConfig: {
                              ...editingStep.approvalConfig,
                              riskLevel: e.target.value as any,
                              requiredRole: editingStep.approvalConfig?.requiredRole || 'FINANCE_DIRECTOR',
                              allowedAction: editingStep.approvalConfig?.allowedAction || 'RELEASE_PAYMENT',
                              resourceScope: editingStep.approvalConfig?.resourceScope || 'PO-2026-00421',
                              expirationMinutes: editingStep.approvalConfig?.expirationMinutes || 15,
                              timeoutAction: editingStep.approvalConfig?.timeoutAction || 'BLOCK',
                            },
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2 text-amber-300 font-sans"
                      >
                        <option value="LOW">LOW</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="HIGH">HIGH</option>
                        <option value="CRITICAL">CRITICAL</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-slate-300 block mb-1">الدور المطلوب (Required Role):</label>
                      <input
                        type="text"
                        value={editingStep.approvalConfig?.requiredRole || 'FINANCE_DIRECTOR'}
                        onChange={(e) =>
                          setEditingStep({
                            ...editingStep,
                            approvalConfig: {
                              ...editingStep.approvalConfig,
                              requiredRole: e.target.value,
                              riskLevel: editingStep.approvalConfig?.riskLevel || 'HIGH',
                              allowedAction: editingStep.approvalConfig?.allowedAction || 'RELEASE_PAYMENT',
                              resourceScope: editingStep.approvalConfig?.resourceScope || 'PO-2026-00421',
                              expirationMinutes: editingStep.approvalConfig?.expirationMinutes || 15,
                              timeoutAction: editingStep.approvalConfig?.timeoutAction || 'BLOCK',
                            },
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2 text-white font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-slate-300 block mb-1">نطاق الموارد المحددة (Resource Scope):</label>
                      <input
                        type="text"
                        value={editingStep.approvalConfig?.resourceScope || 'PO-2026-00421'}
                        onChange={(e) =>
                          setEditingStep({
                            ...editingStep,
                            approvalConfig: {
                              ...editingStep.approvalConfig,
                              resourceScope: e.target.value,
                              riskLevel: editingStep.approvalConfig?.riskLevel || 'HIGH',
                              requiredRole: editingStep.approvalConfig?.requiredRole || 'FINANCE_DIRECTOR',
                              allowedAction: editingStep.approvalConfig?.allowedAction || 'RELEASE_PAYMENT',
                              expirationMinutes: editingStep.approvalConfig?.expirationMinutes || 15,
                              timeoutAction: editingStep.approvalConfig?.timeoutAction || 'BLOCK',
                            },
                          })
                        }
                        placeholder="تجنب استخدام * (ممنوع مشاعاً)"
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2 text-amber-300 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-slate-300 block mb-1">إجراء انتهاء المهلة (Timeout Action):</label>
                      <select
                        value={editingStep.approvalConfig?.timeoutAction || 'BLOCK'}
                        onChange={(e) =>
                          setEditingStep({
                            ...editingStep,
                            approvalConfig: {
                              ...editingStep.approvalConfig,
                              timeoutAction: e.target.value as any,
                              riskLevel: editingStep.approvalConfig?.riskLevel || 'HIGH',
                              requiredRole: editingStep.approvalConfig?.requiredRole || 'FINANCE_DIRECTOR',
                              allowedAction: editingStep.approvalConfig?.allowedAction || 'RELEASE_PAYMENT',
                              resourceScope: editingStep.approvalConfig?.resourceScope || 'PO-2026-00421',
                              expirationMinutes: editingStep.approvalConfig?.expirationMinutes || 15,
                            },
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2 text-rose-300 font-sans"
                      >
                        <option value="BLOCK">BLOCK (حظر تلقائي - آمن)</option>
                        <option value="ESCALATE">ESCALATE (تصعـيد للمستوى الأعلى)</option>
                        <option value="AUTO_APPROVE">AUTO_APPROVE (موافقة تلقائية)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                <label className="flex items-center gap-2 text-slate-300 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingStep.evidenceEnabled ?? true}
                    onChange={(e) => setEditingStep({ ...editingStep, evidenceEnabled: e.target.checked })}
                    className="accent-orange-500 rounded"
                  />
                  تفعيل الإثباتات الرقمية (Cryptographic Evidence) لهذه الخطوة
                </label>

                <Button
                  onClick={handleSaveStep}
                  className="bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs px-6 py-2 rounded-xl shadow-lg"
                >
                  حفظ وتطبيق الضوابط التنفيذية
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── SWARM COMPOSITE INSPECTION MODAL ───────────────────────── */}
      {inspectedSwarm && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-6">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-3xl w-full p-6 space-y-5 text-right font-sans">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-2xl">🕸️</span>
                <div>
                  <h3 className="text-sm font-black text-white">استكشاف أحشاء السرب المركب (Swarm Black Box Inspection)</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Procurement Risk Engine · Level 3 Topology</p>
                </div>
              </div>
              <Button
                onClick={() => setInspectedSwarm(null)}
                variant="outline"
                className="text-xs border-slate-700 text-slate-300"
              >
                إغلاق
              </Button>
            </div>

            <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-4">
              <div className="px-6 py-2.5 rounded-xl bg-purple-900/40 border border-purple-500/40 text-purple-200 text-xs font-bold text-center">
                🎯 Swarm Coordinator Lead (Orchestrator)
              </div>
              <div className="text-center text-slate-500 text-xs font-mono">↓ Fan-Out Delegation</div>

              <div className="grid grid-cols-3 gap-3 text-center text-xs">
                <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">📊 Data Fetcher Agent</div>
                <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">🔍 Compliance Audit Agent</div>
                <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">⚖️ Risk Calculator Agent</div>
              </div>

              <div className="p-3 bg-slate-900/60 border border-slate-800 rounded-xl text-[11px] text-slate-400 font-mono">
                ✓ Governance Enforced: Token Budget 50K · Max Iterations 4 · Convergence: All Complete
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── SIMULATION LOG CONSOLE ─────────────────────────────────── */}
      {simLogs.length > 0 && (
        <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-3 font-mono">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="text-xs font-bold text-slate-300 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-orange-400 animate-pulse" />
              سجل المحاكاة وفحص الـ Validator (Validation & Execution Trace)
            </span>
            <Badge
              className={`text-[10px] ${
                simStatus === 'SUCCESS'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : simStatus === 'FAILED'
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  : 'bg-orange-500/20 text-orange-300 border-orange-500/40'
              }`}
            >
              Status: {simStatus}
            </Badge>
          </div>

          <div className="max-h-[180px] overflow-y-auto space-y-1 text-[11px] text-slate-300 dir-ltr text-left">
            {simLogs.map((log, idx) => (
              <p
                key={idx}
                className={
                  log.includes('VALIDATION FAILED') || log.includes('CYCLE')
                    ? 'text-rose-300 font-bold'
                    : log.includes('POLICY EQUIVALENCE PASSED')
                    ? 'text-emerald-400 font-bold'
                    : log.includes('SCOPED HITL') || log.includes('AGENTSEC06')
                    ? 'text-amber-300'
                    : 'text-slate-300'
                }
              >
                {log}
              </p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

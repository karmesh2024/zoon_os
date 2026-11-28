'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  FiPlus, FiUsers, FiMail, FiArrowRight, FiArrowLeft,
  FiCheckCircle, FiClock, FiZap, FiBriefcase, FiBox,
  FiDatabase, FiShield, FiActivity, FiAlertCircle, FiCode,
} from 'react-icons/fi';

// ──────────────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────────────

/**
 * DeveloperJourneyStage is a DISPLAY STATE derived from backend evidence.
 * It is NOT an authority source. Core / BD-CONNECT are the sole authority.
 *
 * Rule: journeyStage = f(DeveloperJourneyEvidence)
 *       journeyStage ≠ source of approval or authorization
 */
export type DeveloperJourneyStage =
  | 'DEVELOPER_START'
  | 'CREATE_PROJECT'
  | 'INTEGRATION_WIZARD_A'
  | 'WAITING_APPROVAL'
  | 'INTEGRATION_READY'     // Connection authorized — no business requirement yet
  | 'CAPABILITY_GAP'        // Business Domain has an unresolved Capability Requirement
  | 'FIRST_CAPABILITY_WIZARD_B'
  | 'POST_ONBOARDING_CONSOLE';

/**
 * Backend evidence facts that the Smart Onboarding Engine reads to DERIVE journeyStage.
 * In production, this data comes from ZOON CORE / backend APIs — not from UI state.
 *
 * CRITICAL: This is the source of truth. journeyStage is only a presentation-layer
 * reflection of these facts. The UI never GRANTS authorization — Core does.
 */
export interface DeveloperJourneyEvidence {
  projectExists: boolean;
  organizationVerified: boolean;
  /** Populated by BD-CONNECT after Organization Admin approves */
  connectionStatus: 'NONE' | 'PENDING_APPROVAL' | 'APPROVED' | 'REVOKED';
  authorizedScope: string | null;
  /** True ONLY when a Business Domain has submitted an unresolved CapabilityRequirement */
  capabilityGapExists: boolean;
  capabilityGapId: string | null;
  /** True after Developer submits a Capability for Core signature */
  capabilityPublished: boolean;
}

/**
 * Derive the correct journeyStage from backend evidence.
 * This function is the ONLY place that translates evidence → display stage.
 * It must never grant authority — it only reflects what Core has decided.
 */
export function deriveJourneyStage(
  evidence: DeveloperJourneyEvidence
): Exclude<DeveloperJourneyStage, 'DEVELOPER_START' | 'CREATE_PROJECT'> {
  if (!evidence.projectExists) return 'INTEGRATION_WIZARD_A';
  if (evidence.connectionStatus === 'NONE') return 'INTEGRATION_WIZARD_A';
  if (evidence.connectionStatus === 'PENDING_APPROVAL') return 'WAITING_APPROVAL';
  if (evidence.connectionStatus === 'REVOKED') return 'INTEGRATION_WIZARD_A';
  // connectionStatus === 'APPROVED' from here
  if (evidence.capabilityPublished) return 'POST_ONBOARDING_CONSOLE';
  if (evidence.capabilityGapExists) return 'CAPABILITY_GAP';
  return 'INTEGRATION_READY'; // Connected, but no business requirement yet
}

export interface DeveloperProject {
  name: string;
  organization: string;
  purpose: string;
  environment: 'Development' | 'Staging' | 'Production';
  tenantId: string;
  createdAt: string;
}

interface DeveloperLandingFlowProps {
  /** Called when onboarding is fully complete — renders the main console */
  onEnterConsole: (project: DeveloperProject) => void;
  /**
   * Called when developer skips guided onboarding.
   * NOTE: Skip Onboarding ≠ Skip Governance.
   * The developer enters the console but Core boundaries still apply:
   * - No customer data access without BD-CONNECT authorization
   * - No production capability publishing without Core signature
   * - Sandbox isolation remains enforced
   */
  onSkipToConsole: () => void;
}

// ──────────────────────────────────────────────────────────────
// Helper — Step Progress Indicator
// ──────────────────────────────────────────────────────────────
const JOURNEY_STEPS: { stage: DeveloperJourneyStage; label: string; icon: string }[] = [
  { stage: 'CREATE_PROJECT',         label: 'Project',     icon: '📁' },
  { stage: 'INTEGRATION_WIZARD_A',   label: 'Integration', icon: '🔌' },
  { stage: 'WAITING_APPROVAL',       label: 'Approval',    icon: '⏳' },
  { stage: 'INTEGRATION_READY',      label: 'Connected',   icon: '✅' },
  { stage: 'CAPABILITY_GAP',         label: 'Capability',  icon: '⚡' },
];

const stageOrder: DeveloperJourneyStage[] = [
  'DEVELOPER_START',
  'CREATE_PROJECT',
  'INTEGRATION_WIZARD_A',
  'WAITING_APPROVAL',
  'INTEGRATION_READY',
  'CAPABILITY_GAP',
  'FIRST_CAPABILITY_WIZARD_B',
  'POST_ONBOARDING_CONSOLE',
];

function JourneyProgress({ current }: { current: DeveloperJourneyStage }) {
  const currentIdx = stageOrder.indexOf(current);
  return (
    <div className="flex items-center gap-1 overflow-x-auto pb-1">
      {JOURNEY_STEPS.map((step, i) => {
        const stepIdx = stageOrder.indexOf(step.stage);
        const done = stepIdx < currentIdx;
        const active = stepIdx === currentIdx || (step.stage === 'CAPABILITY_GAP' && current === 'FIRST_CAPABILITY_WIZARD_B');
        return (
          <React.Fragment key={step.stage}>
            <div className={`flex flex-col items-center gap-1 min-w-[60px] transition-all ${
              done ? 'opacity-100' : active ? 'opacity-100' : 'opacity-30'
            }`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm border-2 transition-all ${
                done
                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                  : active
                    ? 'bg-purple-500/20 border-purple-500 text-purple-300 shadow-lg shadow-purple-500/30 scale-110'
                    : 'bg-slate-900 border-slate-700 text-slate-600'
              }`}>
                {done ? '✓' : step.icon}
              </div>
              <span className={`text-[9px] font-bold uppercase text-center ${
                done ? 'text-emerald-400' : active ? 'text-purple-300' : 'text-slate-600'
              }`}>{step.label}</span>
            </div>
            {i < JOURNEY_STEPS.length - 1 && (
              <div className={`h-px flex-1 min-w-[16px] transition-all ${
                stepIdx < currentIdx - 1 ? 'bg-emerald-500/40' : 'bg-slate-800'
              }`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

// ──────────────────────────────────────────────────────────────
// STAGE 1 — Developer Start (Landing)
// ──────────────────────────────────────────────────────────────
function DeveloperStartScreen({
  onCreateProject,
  onJoinProject,
  onSkip,
}: {
  onCreateProject: () => void;
  onJoinProject: () => void;
  onSkip: () => void;
}) {
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6" dir="rtl">
      <div className="w-full max-w-2xl space-y-8">
        {/* Logo & Title */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-purple-600 to-indigo-700 shadow-2xl shadow-purple-900/50 mb-2">
            <FiCode className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-4xl font-black text-white tracking-tight">
            Zoon <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-indigo-400">Developer</span>
          </h1>
          <p className="text-slate-400 text-sm font-medium">منصة المطورين المؤسسية — Enterprise Developer Platform</p>
        </div>

        {/* Choice Cards */}
        <div className="space-y-3">
          <p className="text-center text-xs font-bold text-slate-500 uppercase tracking-widest">ماذا تريد أن تفعل؟</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Create New Project */}
            <button
              onClick={onCreateProject}
              className="group relative p-6 rounded-3xl bg-gradient-to-br from-purple-950/80 to-slate-900 border border-purple-500/40 hover:border-purple-400 hover:shadow-2xl hover:shadow-purple-900/40 transition-all text-right space-y-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <FiPlus className="w-6 h-6 text-purple-400" />
                </div>
                <div>
                  <p className="text-white font-black text-base">مشروع جديد</p>
                  <p className="text-purple-300/70 text-xs font-medium">Create New Project</p>
                </div>
              </div>
              <p className="text-slate-400 text-xs leading-relaxed">
                ابدأ من الصفر — أنشئ مشروعًا جديدًا وربطه بالنظام المؤسسي الخاص بشركتك.
              </p>
              <div className="flex items-center gap-1.5 text-purple-400 text-xs font-bold group-hover:gap-3 transition-all">
                <span>ابدأ الآن</span>
                <FiArrowLeft className="w-3.5 h-3.5" />
              </div>
            </button>

            {/* Join Existing Project */}
            <button
              onClick={onJoinProject}
              className="group relative p-6 rounded-3xl bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-700/60 hover:border-indigo-500/50 hover:shadow-xl hover:shadow-indigo-900/20 transition-all text-right space-y-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center group-hover:bg-indigo-500/20 group-hover:border-indigo-500/40 transition-all">
                  <FiUsers className="w-6 h-6 text-slate-400 group-hover:text-indigo-400 transition-colors" />
                </div>
                <div>
                  <p className="text-white font-black text-base">مشروع موجود</p>
                  <p className="text-slate-400 text-xs font-medium">Join / Continue Project</p>
                </div>
              </div>
              <p className="text-slate-500 text-xs leading-relaxed">
                انضم إلى مشروع قائم أو تابع العمل من حيث توقفت مع فريقك.
              </p>
              <div className="flex items-center gap-1.5 text-slate-500 text-xs font-bold group-hover:text-indigo-400 group-hover:gap-3 transition-all">
                <span>استعرض المشاريع</span>
                <FiArrowLeft className="w-3.5 h-3.5" />
              </div>
            </button>
          </div>
        </div>

        {/* Invitation CTA */}
        <div className="p-4 rounded-2xl border border-slate-800 bg-slate-900/50 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <FiMail className="text-amber-400 w-5 h-5 shrink-0" />
            <div>
              <p className="text-white text-xs font-bold">لديك دعوة من Business / Organization؟</p>
              <p className="text-slate-500 text-[10px]">تحقق من دعوات الانضمام الواردة من فرق الأعمال</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="bg-slate-950 border-amber-500/30 text-amber-400 hover:bg-amber-950/30 hover:border-amber-400 text-xs font-bold shrink-0"
          >
            عرض الدعوات
          </Button>
        </div>

        {/* Skip link — IMPORTANT: Skip ≠ Governance bypass */}
        <div className="text-center space-y-1">
          <button
            onClick={onSkip}
            className="text-slate-600 text-xs hover:text-slate-400 transition-colors underline underline-offset-4"
          >
            الدخول إلى الـ Console مباشرة (Returning Developer)
          </button>
          {/* Skip Onboarding ≠ Skip Governance.
              Core sandbox isolation and BD-CONNECT authorization boundaries remain
              fully enforced regardless of whether guided onboarding was completed. */}
          <p className="text-slate-700 text-[10px] max-w-xs mx-auto leading-relaxed">
            تجاوز الإعداد لا يعني تجاوز حدود السلطة — Core Sandbox يظل مفعّلاً
          </p>
        </div>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────
// STAGE 2 — Create Project
// ──────────────────────────────────────────────────────────────
function CreateProjectScreen({
  onProjectCreated,
  onBack,
}: {
  onProjectCreated: (project: DeveloperProject) => void;
  onBack: () => void;
}) {
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [purpose, setPurpose] = useState('Enterprise System Integration');
  const [environment, setEnvironment] = useState<'Development' | 'Staging' | 'Production'>('Development');
  const [isCreating, setIsCreating] = useState(false);

  const handleCreate = async () => {
    if (!name.trim() || !organization.trim()) return;
    setIsCreating(true);
    await new Promise(r => setTimeout(r, 800)); // simulate creation
    const project: DeveloperProject = {
      name: name.trim(),
      organization: organization.trim(),
      purpose,
      environment,
      tenantId: `dev-proj-${Math.random().toString(36).substring(2, 10)}`,
      createdAt: new Date().toISOString(),
    };
    setIsCreating(false);
    onProjectCreated(project);
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6" dir="rtl">
      <div className="w-full max-w-lg space-y-6">

        {/* Back */}
        <button onClick={onBack} className="flex items-center gap-2 text-slate-500 text-xs hover:text-white transition-colors">
          <FiArrowRight className="w-3.5 h-3.5" />
          <span>رجوع</span>
        </button>

        {/* Header */}
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center">
              <FiBox className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <h2 className="text-xl font-black text-white">إنشاء مشروع جديد</h2>
              <p className="text-slate-500 text-xs">Create New Developer Project</p>
            </div>
          </div>
          <p className="text-slate-400 text-xs leading-relaxed pt-1">
            المشروع هو الحاوية التي ستعيش بداخلها جميع الاتصالات والقدرات والوكلاء الخاصة بك.
          </p>
        </div>

        {/* Progress */}
        <JourneyProgress current="CREATE_PROJECT" />

        {/* Form */}
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-5 shadow-2xl">
          <div className="pb-3 border-b border-slate-800">
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Step 1 — Project Identity</p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-xs text-slate-400 font-bold block mb-1.5">
                اسم المشروع <span className="text-red-400">*</span>
              </label>
              <Input
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="مثال: Procurement Integration — شركة الأمل"
                className="bg-slate-950 border-slate-700 text-white text-sm placeholder:text-slate-600 focus:border-purple-500 rounded-xl"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 font-bold block mb-1.5">
                المنظمة / الشركة <span className="text-red-400">*</span>
              </label>
              <Input
                value={organization}
                onChange={e => setOrganization(e.target.value)}
                placeholder="مثال: شركة الأمل للمقاولات"
                className="bg-slate-950 border-slate-700 text-white text-sm placeholder:text-slate-600 focus:border-purple-500 rounded-xl"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 font-bold block mb-1.5">الغرض من المشروع (Purpose)</label>
              <select
                value={purpose}
                onChange={e => setPurpose(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-sm text-white focus:border-purple-500 focus:outline-none transition-colors"
              >
                <option value="Enterprise System Integration">Enterprise System Integration</option>
                <option value="AI Agent Development">AI Agent Development</option>
                <option value="Business Process Automation">Business Process Automation</option>
                <option value="Data Pipeline & Analytics">Data Pipeline & Analytics</option>
                <option value="Custom Platform Extension">Custom Platform Extension</option>
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-400 font-bold block mb-1.5">بيئة التطوير (Environment)</label>
              <div className="grid grid-cols-3 gap-2">
                {(['Development', 'Staging', 'Production'] as const).map(env => (
                  <button
                    key={env}
                    type="button"
                    onClick={() => setEnvironment(env)}
                    className={`p-3 rounded-xl border text-xs font-bold text-center transition-all ${
                      environment === env
                        ? 'bg-emerald-950/60 border-emerald-500 text-emerald-400 shadow-lg'
                        : 'bg-slate-950 border-slate-700 text-slate-500 hover:border-slate-600'
                    }`}
                  >
                    {env === 'Development' ? '🧪 Dev / Sandbox' : env === 'Staging' ? '🔬 Staging' : '🚀 Production'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <Button
            onClick={handleCreate}
            disabled={!name.trim() || !organization.trim() || isCreating}
            className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold py-3 rounded-xl shadow-lg shadow-purple-900/40 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            {isCreating ? (
              <span className="flex items-center gap-2 justify-center">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                جارٍ إنشاء المشروع...
              </span>
            ) : (
              <span className="flex items-center gap-2 justify-center">
                <FiPlus className="w-4 h-4" />
                إنشاء المشروع
              </span>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────
// STAGE 3 — Project Created → Integration Setup CTA
// ──────────────────────────────────────────────────────────────
function ProjectCreatedGate({
  project,
  onStartIntegration,
  onExploreWorkspace,
}: {
  project: DeveloperProject;
  onStartIntegration: () => void;
  onExploreWorkspace: () => void;
}) {
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6" dir="rtl">
      <div className="w-full max-w-lg space-y-6">
        <JourneyProgress current="INTEGRATION_WIZARD_A" />

        {/* Success Banner */}
        <div className="p-5 rounded-3xl bg-gradient-to-br from-emerald-950/60 to-slate-900 border border-emerald-500/40 flex items-start gap-4 shadow-2xl">
          <FiCheckCircle className="text-emerald-400 w-8 h-8 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-emerald-300 font-black text-base">تم إنشاء المشروع بنجاح ✓</p>
            <p className="text-slate-400 text-xs">Project Created — مساحة العمل جاهزة</p>
          </div>
        </div>

        {/* Project Summary */}
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
          <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Project Context</p>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Organization', value: project.organization, color: 'text-white' },
              { label: 'Project', value: project.name, color: 'text-purple-300' },
              { label: 'Environment', value: project.environment + ' (Sandbox)', color: 'text-emerald-400' },
              { label: 'Developer Tenant', value: project.tenantId, color: 'text-slate-400 font-mono text-[10px]' },
            ].map(item => (
              <div key={item.label} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-0.5">
                <span className="text-[9px] font-black text-slate-600 uppercase block">{item.label}</span>
                <span className={`font-bold text-xs truncate block ${item.color}`}>{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Next Step CTA */}
        <div className="space-y-3">
          <p className="text-center text-xs text-slate-500 font-bold">الخطوة التالية</p>
          <button
            onClick={onStartIntegration}
            className="w-full p-5 rounded-3xl bg-gradient-to-r from-indigo-950/80 to-purple-950/80 border border-indigo-500/40 hover:border-indigo-400 hover:shadow-2xl hover:shadow-indigo-900/40 transition-all text-right group"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                <FiDatabase className="w-6 h-6 text-indigo-400" />
              </div>
              <div className="flex-1">
                <p className="text-white font-black text-sm">ربط النظام المؤسسي</p>
                <p className="text-indigo-300/70 text-xs mt-0.5">Connect Your Existing Enterprise System</p>
                <p className="text-slate-500 text-[10px] mt-1.5 leading-relaxed">
                  Integration Setup (Wizard A) — حدد النظام المؤسسي وابدأ ربط الاتصال
                </p>
              </div>
              <FiArrowLeft className="text-indigo-400 w-5 h-5 group-hover:translate-x-[-4px] transition-transform shrink-0" />
            </div>
          </button>

          <button
            onClick={onExploreWorkspace}
            className="w-full p-3 rounded-2xl border border-slate-800 bg-slate-900/50 hover:border-slate-700 transition-all text-slate-500 hover:text-slate-300 text-xs font-bold text-center"
          >
            استكشاف مساحة العمل أولاً (Skip Integration for now)
          </button>
        </div>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────
// STAGE 4 — Waiting Organization Approval
// ──────────────────────────────────────────────────────────────
function WaitingApprovalScreen({
  project,
  systemType,
  scope,
  onApproved,
  onBack,
}: {
  project: DeveloperProject;
  systemType: string;
  scope: string;
  onApproved: () => void;
  onBack: () => void;
}) {
  const [simulatingApproval, setSimulatingApproval] = useState(false);

  const handleSimulateApproval = async () => {
    setSimulatingApproval(true);
    await new Promise(r => setTimeout(r, 1500));
    setSimulatingApproval(false);
    onApproved();
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6" dir="rtl">
      <div className="w-full max-w-lg space-y-6">
        <JourneyProgress current="WAITING_APPROVAL" />

        {/* Pending Banner */}
        <div className="p-5 rounded-3xl bg-gradient-to-br from-amber-950/50 to-slate-900 border border-amber-500/40 flex items-start gap-4 shadow-2xl">
          <FiClock className="text-amber-400 w-8 h-8 shrink-0 mt-0.5 animate-pulse" />
          <div className="space-y-1">
            <p className="text-amber-300 font-black text-base">في انتظار موافقة المنظمة</p>
            <p className="text-slate-400 text-xs">PENDING ORGANIZATION APPROVAL</p>
          </div>
        </div>

        {/* Approval Request Summary */}
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Organization Approval Request</p>
          <div className="space-y-2.5">
            {[
              { label: 'Organization', value: project.organization },
              { label: 'Project', value: project.name },
              { label: 'System', value: systemType || 'Enterprise System' },
              { label: 'Requested Scope', value: scope || 'READ_ONLY' },
              { label: 'Requested Operations', value: 'GET / LIST' },
            ].map(item => (
              <div key={item.label} className="flex items-center justify-between py-2 border-b border-slate-800/80 last:border-0">
                <span className="text-slate-500 text-xs font-medium">{item.label}</span>
                <span className="text-white text-xs font-bold">{item.value}</span>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/20">
            <p className="text-amber-300/80 text-[11px] leading-relaxed">
              ⚖️ <span className="font-black">التوجيه لا يساوي السلطة:</span> المطور يطلب الإذن، والمنظمة / BD Admin هي صاحبة قرار الموافقة عبر BD-CONNECT. هذا يحافظ على مبدأ <code className="font-mono text-amber-200">GUIDANCE ≠ AUTHORITY</code>.
            </p>
          </div>
        </div>

        {/* Info */}
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-start gap-3">
          <FiAlertCircle className="text-sky-400 w-4 h-4 shrink-0 mt-0.5" />
          <p className="text-slate-400 text-xs leading-relaxed">
            طلب الموافقة تم إرساله إلى مسؤول المنظمة عبر BD-CONNECT. ستصلك إشعار فور الموافقة. يمكنك في الوقت الحالي استكشاف بيئة التطوير.
          </p>
        </div>

        {/* ══════════════════════════════════════════════════════
            DEMO ONLY BLOCK — NOT PART OF PRODUCTION APPROVAL PATH
            ══════════════════════════════════════════════════════
            This block exists ONLY for UI development / demo purposes.
            It must NEVER be included in DHA-01 real acceptance testing.

            The REAL approval path is:
              Developer → BD-CONNECT → Organization Admin → APPROVE
              → ZOON CORE → Connection Authorized → Evidence updated
              → deriveJourneyStage() reads new evidence → UI reflects APPROVED

            Simulating approval here only changes the LOCAL display state
            (journeyStage) — it does NOT authorize any real connection,
            grant any scope, or create any Core record.
        */}
        <div className="p-4 rounded-2xl border border-dashed border-violet-500/30 bg-violet-950/10 space-y-2">
          <div className="flex items-center gap-2">
            <p className="text-[10px] font-black text-violet-400 uppercase tracking-widest">🔬 Demo Mode — Simulate Approval</p>
            <span className="text-[9px] px-2 py-0.5 rounded-full border bg-red-950/30 border-red-500/40 text-red-400 font-black">NOT PRODUCTION</span>
          </div>
          <p className="text-[10px] text-slate-600 leading-relaxed">
            هذا الزر لأغراض عرض الواجهة فقط. في الإنتاج الحقيقي، الموافقة تصدر حصراً من Organization Admin عبر BD-CONNECT ويُثبتها ZOON CORE.
          </p>
          <Button
            onClick={handleSimulateApproval}
            disabled={simulatingApproval}
            className="w-full bg-violet-800/60 hover:bg-violet-700/60 text-violet-200 font-bold text-xs py-2 rounded-xl border border-violet-500/30"
          >
            {simulatingApproval ? (
              <span className="flex items-center gap-2 justify-center">
                <span className="w-3 h-3 border-2 border-violet-300/30 border-t-violet-300 rounded-full animate-spin" />
                جارٍ محاكاة الموافقة... [DEMO]
              </span>
            ) : (
              '[DEMO] محاكاة: تمت الموافقة من BD Admin'
            )}
          </Button>
        </div>

        <button onClick={onBack} className="flex items-center gap-2 text-slate-600 text-xs hover:text-slate-400 transition-colors mx-auto">
          <FiArrowRight className="w-3.5 h-3.5" />
          <span>العودة إلى إعداد الاتصال</span>
        </button>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────
// STAGE 5 — Integration Ready
// ──────────────────────────────────────────────────────────────
function IntegrationReadyScreen({
  project,
  systemType,
  scope,
  onStartCapability,
  onExploreWorkspace,
}: {
  project: DeveloperProject;
  systemType: string;
  scope: string;
  onStartCapability: () => void;
  onExploreWorkspace: () => void;
}) {
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6" dir="rtl">
      <div className="w-full max-w-lg space-y-6">
        <JourneyProgress current="CAPABILITY_GAP" />

        {/* Ready Banner */}
        <div className="p-5 rounded-3xl bg-gradient-to-br from-emerald-950/60 to-slate-900 border border-emerald-500/40 shadow-2xl">
          <p className="text-[10px] font-black text-emerald-500 uppercase tracking-widest mb-3">Integration Ready</p>
          <div className="space-y-2">
            {[
              { label: '✓ Project Created', done: true },
              { label: '✓ Enterprise system identified', done: true },
              { label: '✓ Organization approved', done: true },
              { label: '✓ Connection established', done: true },
              { label: `✓ Scope = ${scope || 'READ_ONLY'}`, done: true },
              { label: '✓ Sandbox access ready', done: true },
            ].map(item => (
              <div key={item.label} className="flex items-center gap-2">
                <FiCheckCircle className="text-emerald-400 w-3.5 h-3.5 shrink-0" />
                <span className="text-emerald-300 text-xs font-medium">{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* What's Next? */}
        <div className="space-y-3">
          <p className="text-center text-xs text-slate-500 font-bold">What would you like to do next?</p>

          {/* Business Capability Gap Available */}
          <button
            onClick={onStartCapability}
            className="w-full p-5 rounded-3xl bg-gradient-to-r from-purple-950/80 to-indigo-950/80 border border-purple-500/40 hover:border-purple-400 hover:shadow-2xl hover:shadow-purple-900/40 transition-all text-right group"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                <FiZap className="w-6 h-6 text-purple-400 animate-pulse" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/30 text-[9px] font-black">Business Request Ready</Badge>
                  <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30 text-[9px] font-mono">CG-1042</Badge>
                </div>
                <p className="text-white font-black text-sm">بدء بناء أول Capability</p>
                <p className="text-purple-300/70 text-xs mt-0.5">Start First Capability — Wizard B</p>
                <p className="text-slate-500 text-[10px] mt-1 leading-relaxed">
                  Procurement Domain طلب قدرة: <code className="font-mono text-purple-400">procurement.po.followup</code>
                </p>
              </div>
              <FiArrowLeft className="text-purple-400 w-5 h-5 group-hover:translate-x-[-4px] transition-transform shrink-0" />
            </div>
          </button>

          {/* Explore Workspace */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={onExploreWorkspace}
              className="p-4 rounded-2xl border border-slate-800 bg-slate-900/50 hover:border-slate-700 transition-all text-slate-400 hover:text-white text-xs font-bold text-center space-y-1.5"
            >
              <span className="text-xl block">🗺️</span>
              <span>Explore Connected Data</span>
            </button>
            <button
              onClick={onExploreWorkspace}
              className="p-4 rounded-2xl border border-slate-800 bg-slate-900/50 hover:border-slate-700 transition-all text-slate-400 hover:text-white text-xs font-bold text-center space-y-1.5"
            >
              <span className="text-xl block">🏢</span>
              <span>Open Developer Workspace</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────
// Smart Onboarding Engine — HOME tab content (Post-Onboarding)
// ──────────────────────────────────────────────────────────────
export function SmartOnboardingBanner({
  stage,
  project,
  systemType,
  scope,
  onGoToIntegration,
  onGoToCapability,
  onGoToConnections,
}: {
  stage: DeveloperJourneyStage;
  project?: DeveloperProject;
  systemType?: string;
  scope?: string;
  onGoToIntegration: () => void;
  onGoToCapability: () => void;
  onGoToConnections: () => void;
}) {
  if (stage === 'POST_ONBOARDING_CONSOLE') return null;

  // Contextual status card
  // NOTE: INTEGRATION_READY and CAPABILITY_GAP are TWO INDEPENDENT STATES.
  // INTEGRATION_READY = Connection approved, but no Business Requirement exists yet.
  // CAPABILITY_GAP    = Business Domain has submitted an unresolved CapabilityRequirement.
  // These must NOT be merged — a developer can be INTEGRATION_READY without any gap.
  const stageContent = (() => {
    switch (stage) {
      case 'INTEGRATION_WIZARD_A':
        return {
          icon: '🔌',
          title: 'يتطلب إعداد الاتصال',
          subtitle: 'Integration setup required.',
          color: 'border-indigo-500/40 bg-indigo-950/20',
          badge: 'bg-indigo-500/20 text-indigo-300',
          badgeText: 'Integration Pending',
          cta: 'متابعة إعداد الاتصال →',
          ctaAction: onGoToIntegration,
          ctaClass: 'bg-indigo-600 hover:bg-indigo-500',
        };
      case 'WAITING_APPROVAL':
        return {
          icon: '⏳',
          title: 'في انتظار موافقة المنظمة عبر BD-CONNECT',
          subtitle: `طلب الاتصال: ${systemType || 'Enterprise System'} — ${scope || 'READ_ONLY'}`,
          color: 'border-amber-500/30 bg-amber-950/10',
          badge: 'bg-amber-500/20 text-amber-300',
          badgeText: 'Pending BD-CONNECT',
          cta: 'عرض طلب الموافقة →',
          ctaAction: onGoToIntegration,
          ctaClass: 'bg-amber-600 hover:bg-amber-500',
        };
      case 'INTEGRATION_READY':
        // Connection authorized — but no Business Requirement exists yet.
        // Show informational banner only — no forced CTA toward First Capability.
        return {
          icon: '✅',
          title: 'الاتصال جاهز — في انتظار متطلبات الأعمال',
          subtitle: `Connected: ${systemType || 'Enterprise System'} · ${scope || 'READ_ONLY'} · Sandbox Ready`,
          color: 'border-emerald-500/30 bg-emerald-950/10',
          badge: 'bg-emerald-500/20 text-emerald-300',
          badgeText: 'Connection Ready',
          cta: 'استكشاف Developer Workspace →',
          ctaAction: onGoToConnections,
          ctaClass: 'bg-emerald-700 hover:bg-emerald-600',
        };
      case 'CAPABILITY_GAP':
        // Business Domain has submitted an unresolved Capability Requirement.
        // NOW show the First Capability CTA.
        return {
          icon: '⚡',
          title: 'متطلب أعمال جاهز للتطوير — CG-1042',
          subtitle: 'Procurement Domain: procurement.po.followup — READY FOR DEVELOPMENT',
          color: 'border-purple-500/40 bg-purple-950/20',
          badge: 'bg-emerald-500/20 text-emerald-300',
          badgeText: 'CG-1042 Ready',
          cta: 'بدء بناء أول Capability →',
          ctaAction: onGoToCapability,
          ctaClass: 'bg-purple-600 hover:bg-purple-500',
        };
      default:
        return null;
    }
  })();

  if (!stageContent) return null;

  return (
    <div className={`p-4 rounded-2xl border ${stageContent.color} flex items-center justify-between gap-4`}>
      <div className="flex items-center gap-3">
        <span className="text-2xl">{stageContent.icon}</span>
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <p className="text-white text-xs font-black">{stageContent.title}</p>
            <span className={`text-[9px] px-2 py-0.5 rounded-full border font-black ${stageContent.badge}`}>{stageContent.badgeText}</span>
          </div>
          <p className="text-slate-400 text-[11px]">{stageContent.subtitle}</p>
        </div>
      </div>
      <Button
        onClick={stageContent.ctaAction}
        className={`${stageContent.ctaClass} text-white text-xs font-bold rounded-xl shrink-0 py-2 px-4`}
      >
        {stageContent.cta}
      </Button>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────
// Main Export — Smart Onboarding Flow Controller
// ──────────────────────────────────────────────────────────────
export const DeveloperLandingFlow: React.FC<DeveloperLandingFlowProps> = ({
  onEnterConsole,
  onSkipToConsole,
}) => {
  const [stage, setStage] = useState<DeveloperJourneyStage>('DEVELOPER_START');
  const [project, setProject] = useState<DeveloperProject | null>(null);
  const [integrationSystemType, setIntegrationSystemType] = useState('');
  const [integrationScope, setIntegrationScope] = useState('READ_ONLY');

  // ── Render based on stage ──────────────────────────────────
  if (stage === 'DEVELOPER_START') {
    return (
      <DeveloperStartScreen
        onCreateProject={() => setStage('CREATE_PROJECT')}
        onJoinProject={() => {
          // Join flow — for now, skip to console with a demo project
          const demoProject: DeveloperProject = {
            name: 'Existing Project',
            organization: 'شركة الأمل للمقاولات',
            purpose: 'Enterprise System Integration',
            environment: 'Development',
            tenantId: `dev-proj-existing`,
            createdAt: new Date().toISOString(),
          };
          setProject(demoProject);
          onEnterConsole(demoProject);
        }}
        onSkip={onSkipToConsole}
      />
    );
  }

  if (stage === 'CREATE_PROJECT') {
    return (
      <CreateProjectScreen
        onProjectCreated={(p) => {
          setProject(p);
          setStage('INTEGRATION_WIZARD_A');
        }}
        onBack={() => setStage('DEVELOPER_START')}
      />
    );
  }

  if (stage === 'INTEGRATION_WIZARD_A') {
    // Show the project-created gate with CTA to start Wizard A
    return (
      <ProjectCreatedGate
        project={project!}
        onStartIntegration={() => {
          // Wizard A is embedded in the console — enter console at INTEGRATION_WIZARD_A stage
          if (project) onEnterConsole(project);
        }}
        onExploreWorkspace={() => {
          if (project) onEnterConsole(project);
        }}
      />
    );
  }

  if (stage === 'WAITING_APPROVAL') {
    return (
      <WaitingApprovalScreen
        project={project!}
        systemType={integrationSystemType}
        scope={integrationScope}
        onApproved={() => setStage('INTEGRATION_READY')}
        onBack={() => setStage('INTEGRATION_WIZARD_A')}
      />
    );
  }

  if (stage === 'INTEGRATION_READY' || stage === 'CAPABILITY_GAP') {
    return (
      <IntegrationReadyScreen
        project={project!}
        systemType={integrationSystemType}
        scope={integrationScope}
        onStartCapability={() => {
          setStage('FIRST_CAPABILITY_WIZARD_B');
          if (project) onEnterConsole(project);
        }}
        onExploreWorkspace={() => {
          if (project) onEnterConsole(project);
        }}
      />
    );
  }

  // Fallback
  return null;
};

export type { DeveloperLandingFlowProps };

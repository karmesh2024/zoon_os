/**
 * Zoon Enterprise AI OS — Overview & Project Command Center Governance Domain Service
 *
 * Implements deterministic governance rules for:
 * 1. Multi-attribute Project Health computation (connectivity ≠ customer authorization).
 * 2. Explainable, prioritized Next Best Action recommendation engine.
 * 3. Independent Project Workstream categorization (N:M integrations, capabilities, agents).
 * 4. Scoped recent activity derivation with environment tracking.
 *
 * File Path: src/domains/developer-platform/overview-governance.ts
 */

import {
  ActiveDeveloperProject,
  DeveloperCapabilityItem,
  getProjectSecurityTier,
  SecurityTierEvaluation,
} from './project-context-governance';
import { IntegrationApprovalRequest } from '../bd-connect/customer-connection-service';

export type HealthStatus = 'READY' | 'WARNING' | 'BLOCKED' | 'NOT_CONFIGURED' | 'UNKNOWN';

export interface ProjectHealthIndicator {
  id: string;
  title: string;
  status: HealthStatus;
  label: string;
  detail: string;
  badgeClass: string;
  isProductionReady: boolean;
  isSandboxOnly: boolean;
}

export type NextActionPriority = 'BLOCKER' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface NextBestAction {
  id: string;
  title: string;
  reason: string;
  evidence: string;
  environment: string;
  priority: NextActionPriority;
  blocking: boolean;
  targetPillar: 'HOME_PROJECTS' | 'INTEGRATION' | 'BUILD_STUDIO' | 'TEST_RELEASE' | 'SETTINGS_ADVANCED' | 'MARKETPLACE';
  targetSubTab: string;
  actionLabel: string;
  badgeText: string;
}

export type WorkstreamStatus = 'ACTIVE' | 'PENDING' | 'EMPTY' | 'BLOCKED';

export interface WorkstreamItem {
  id: string;
  name: string;
  detail: string;
  status: string;
  badgeClass: string;
}

export interface ProjectWorkstream {
  id: string;
  name: string;
  type: 'INTEGRATIONS' | 'CAPABILITIES' | 'AGENTS' | 'WORKFLOWS' | 'TESTS' | 'RELEASES';
  count: number;
  status: WorkstreamStatus;
  summary: string;
  items: WorkstreamItem[];
}

export interface ProjectActivityEvent {
  id: string;
  timestamp: string;
  title: string;
  type: 'INTEGRATION' | 'BUILD' | 'TEST' | 'AUTHORIZATION' | 'RELEASE';
  environment: string;
  status: 'SUCCESS' | 'WARNING' | 'PENDING' | 'INFO';
  description: string;
}

/**
 * 1. Project Health Computation
 * Evaluates independent health facets without conflating Sandbox with Production,
 * or technical connectivity with customer authorization.
 */
export function calculateProjectHealth(
  project: ActiveDeveloperProject,
  capabilities: DeveloperCapabilityItem[],
  secTier?: SecurityTierEvaluation
): ProjectHealthIndicator[] {
  const tier = secTier || getProjectSecurityTier(project);

  // Facet 1: Integration Connectivity
  const hasSystem = project.systemType && project.systemType !== 'NONE';
  const isConnected = project.integrationStatus === 'CONNECTED';
  const integrationHealth: ProjectHealthIndicator = {
    id: 'integration_connectivity',
    title: 'اتصال النظام المؤسسي',
    status: isConnected ? 'READY' : hasSystem ? 'WARNING' : 'NOT_CONFIGURED',
    label: isConnected ? 'متصل بنجاح' : hasSystem ? 'قيد التأسيس' : 'لا يوجد تكامل',
    detail: hasSystem
      ? `نظام: ${project.systemType} (${project.environment || 'Development Sandbox'})`
      : 'مشروع وكيل مستقل لا يتطلب اتصال خارجي.',
    badgeClass: isConnected
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : hasSystem
      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
      : 'bg-slate-800 text-slate-400 border-slate-700',
    isProductionReady: false,
    isSandboxOnly: true,
  };

  // Facet 2: Customer Authorization (BD-CONNECT)
  const isApproved = tier.tier === 'CUSTOMER_APPROVED';
  const isRevoked = tier.tier === 'REVOKED';
  const isPending = tier.tier === 'PENDING_APPROVAL';
  const authorizationHealth: ProjectHealthIndicator = {
    id: 'customer_authorization',
    title: 'تفويض العميل (BD-CONNECT)',
    status: isApproved ? 'READY' : isRevoked ? 'BLOCKED' : isPending ? 'WARNING' : 'NOT_CONFIGURED',
    label: isApproved ? `معتمد (${tier.approvedScope || 'READ_ONLY'})` : isRevoked ? 'مرفوض / مسحوب' : isPending ? 'قيد انتظار الاعتماد' : 'غير مطلوب',
    detail: isApproved
      ? `تم إقرار التفويض رسمياً لنطاق: ${tier.approvedScope || project.approvedScope} بواسطة ${tier.authorizedBy || 'المشرف'}.`
      : isRevoked
      ? 'تم سحب أو رفض التفويض المؤسسي. لا يمكن الوصول لأي بيانات.'
      : isPending
      ? 'الطلب بانتظار موافقة مالك النظام في لوحة /connect.'
      : 'لا يوجد طلب تفويض نشط.',
    badgeClass: isApproved
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : isRevoked
      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
      : isPending
      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse'
      : 'bg-slate-800 text-slate-400 border-slate-700',
    isProductionReady: isApproved,
    isSandboxOnly: !isApproved,
  };

  // Facet 3: Capability Readiness
  const capsCount = capabilities.length;
  const certifiedCount = capabilities.filter(c => c.certified).length;
  const capabilityHealth: ProjectHealthIndicator = {
    id: 'capability_readiness',
    title: 'جاهزية القدرات والمكونات',
    status: capsCount > 0 ? (certifiedCount === capsCount ? 'READY' : 'WARNING') : 'NOT_CONFIGURED',
    label: capsCount > 0 ? `${certifiedCount}/${capsCount} معتمدة` : 'لا توجد قدرات',
    detail: capsCount > 0
      ? `يتضمن ${capsCount} قدرات مبنية (${certifiedCount} مجازة و ${capsCount - certifiedCount} في طور الاختبار/المسودة).`
      : 'المشروع فارغ من القدرات. ابدأ ببناء أول قدرة أو استيرادها.',
    badgeClass: capsCount > 0
      ? (certifiedCount === capsCount ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-sky-500/20 text-sky-300 border-sky-500/40')
      : 'bg-slate-800 text-slate-400 border-slate-700',
    isProductionReady: certifiedCount > 0,
    isSandboxOnly: true,
  };

  // Facet 4: Agent & Workflow Readiness
  const agents = capabilities.filter(c => c.type === 'AGENT' || c.type === 'SWARM_TEAM');
  const workflows = capabilities.filter(c => c.type === 'WORKFLOW');
  const agentWorkflowCount = agents.length + workflows.length;
  const agentWorkflowHealth: ProjectHealthIndicator = {
    id: 'agent_workflow_readiness',
    title: 'الوكلاء وسلاسل العمل',
    status: agentWorkflowCount > 0 ? 'READY' : 'NOT_CONFIGURED',
    label: agentWorkflowCount > 0 ? `${agents.length} وكلاء · ${workflows.length} مسارات` : 'غير معرفة',
    detail: agentWorkflowCount > 0
      ? `تم تأسيس ${agents.length} وكيل ذكي و ${workflows.length} سلسلة عمل مؤتمتة.`
      : 'لم يتم تعريف أي وكلاء أو أسراب لهذا المشروع.',
    badgeClass: agentWorkflowCount > 0
      ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
      : 'bg-slate-800 text-slate-400 border-slate-700',
    isProductionReady: false,
    isSandboxOnly: true,
  };

  // Facet 5: Test Lab Status
  const testedCount = capabilities.filter(c => c.status === 'TESTED' || c.status === 'CERTIFIED' || c.status === 'PUBLISHED').length;
  const testHealth: ProjectHealthIndicator = {
    id: 'test_lab_status',
    title: 'حالة الفحص والمحاكاة',
    status: capsCount === 0 ? 'NOT_CONFIGURED' : testedCount === capsCount ? 'READY' : 'WARNING',
    label: capsCount === 0 ? 'لا توجد عناصر' : `${testedCount}/${capsCount} تم اختبارها`,
    detail: testedCount === capsCount && capsCount > 0
      ? 'كافة المكونات اجتازت اختبارات الساندبوكس في بيئة C4 MicroVM بنجاح.'
      : capsCount > 0
      ? `يوجد ${capsCount - testedCount} مكونات مسودة تحتاج تشغيل تجريبي في الساندبوكس.`
      : 'في انتظار بناء أول مكون لبدء الاختبارات.',
    badgeClass: testedCount === capsCount && capsCount > 0
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    isProductionReady: false,
    isSandboxOnly: true,
  };

  // Facet 6: Release Readiness
  const publishedCount = capabilities.filter(c => c.published).length;
  const releaseHealth: ProjectHealthIndicator = {
    id: 'release_readiness',
    title: 'جاهزية الإطلاق والنشر',
    status: publishedCount > 0 ? 'READY' : certifiedCount > 0 ? 'WARNING' : 'NOT_CONFIGURED',
    label: publishedCount > 0 ? `${publishedCount} منشورة في المتجر` : certifiedCount > 0 ? 'جاهزة للنشر' : 'غير مؤهلة بعد',
    detail: publishedCount > 0
      ? `تم نشر ${publishedCount} قدرة في كتالوج المتجر الداخلي ومتاحة للاستخدام.`
      : certifiedCount > 0
      ? 'المكونات حاصلة على الشهادة التقنية وجاهزة لاعتماد النشر في المتجر.'
      : 'تتطلب إكمال مرحلتي الفحص وإصدار الشهادة أولاً.',
    badgeClass: publishedCount > 0
      ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
      : certifiedCount > 0
      ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
      : 'bg-slate-800 text-slate-400 border-slate-700',
    isProductionReady: publishedCount > 0,
    isSandboxOnly: false,
  };

  return [
    integrationHealth,
    authorizationHealth,
    capabilityHealth,
    agentWorkflowHealth,
    testHealth,
    releaseHealth,
  ];
}

/**
 * 2. Next Best Action Recommendation Engine
 * Deterministic, prioritized rule engine that evaluates actual project state
 * and produces an explainable, contextual recommendation.
 */
export function evaluateNextBestAction(
  project: ActiveDeveloperProject,
  capabilities: DeveloperCapabilityItem[],
  secTier?: SecurityTierEvaluation,
  openGaps: string[] = []
): NextBestAction {
  const tier = secTier || getProjectSecurityTier(project);
  const env = project.environment || 'Development Sandbox';

  // Rule 1 (Blocker): Revoked Customer Authorization
  if (tier.tier === 'REVOKED') {
    return {
      id: 'action_resolve_revoked',
      title: 'مراجعة سبب سحب التفويض المؤسسي في BD-CONNECT',
      reason: 'قام مسؤول المنظمة برفض أو سحب تفويض الوصول للنظام المؤسسي. لا يمكن تشغيل أو اختبار أي قدرة تعتمد على بيانات المؤسسة.',
      evidence: `حالة التفويض: REVOKED · السبب المسجل: ${tier.description}`,
      environment: env,
      priority: 'BLOCKER',
      blocking: true,
      targetPillar: 'INTEGRATION',
      targetSubTab: 'CONNECTIONS',
      actionLabel: 'مراجعة لوحة اتصالات BD-CONNECT →',
      badgeText: '🚫 تفويض مسحوب (حاجز أمني)',
    };
  }

  // Rule 2 (Blocker): Pending Customer Authorization
  if (tier.tier === 'PENDING_APPROVAL' || project.integrationStatus === 'WAITING_APPROVAL') {
    return {
      id: 'action_await_approval',
      title: 'متابعة طلب اعتماد التفويض في لوحة BD-CONNECT',
      reason: 'تم إنشاء الاتصال وإرسال طلب الاعتماد بنجاح، ولكن مالك النظام لم يمنح التفويض بعد. المشروع معزول في الساندبوكس لحين الموافقة.',
      evidence: `رقم الطلب: ${tier.requestId || 'طلب معلق'} · النظام: ${project.systemType}`,
      environment: env,
      priority: 'BLOCKER',
      blocking: true,
      targetPillar: 'INTEGRATION',
      targetSubTab: 'CONNECTIONS',
      actionLabel: 'فتح صندوق طلبات الاعتماد (/connect) →',
      badgeText: '⏳ بانتظار موافقة العميل',
    };
  }

  // Rule 3 (High): No Integration Configured for Enterprise Project
  const hasSystem = project.systemType && project.systemType !== 'NONE';
  if (!hasSystem && project.integrationStatus === 'PENDING') {
    return {
      id: 'action_setup_integration',
      title: 'تهيئة التكامل المؤسسي (معالج Wizard A)',
      reason: 'المشروع جديد ولا يحتوي على أي موصل أو نظام مربوط. قم بربط النظام المؤسسي للبدء.',
      evidence: 'حالة المشروع: PENDING · نوع النظام: NONE',
      environment: env,
      priority: 'HIGH',
      blocking: false,
      targetPillar: 'INTEGRATION',
      targetSubTab: 'WIZARD_A',
      actionLabel: 'بدء إعداد اتصال جديد (Wizard A) →',
      badgeText: '🔌 إعداد الاتصال الأولي',
    };
  }

  // Rule 4 (High): Explicit Open Capability Gap (e.g. CG-1042)
  if (openGaps.length > 0) {
    const gapId = openGaps[0];
    const hasGapAddressed = capabilities.some(c => c.id.includes('followup') || c.id.includes('po') || c.name.includes(gapId));
    if (!hasGapAddressed) {
      return {
        id: 'action_address_capability_gap',
        title: `بناء قدرة لسد فجوة الأعمال المطلوبة (${gapId})`,
        reason: `توجد فجوة أعمال مفتوحة (${gapId}) مسجلة من نطاق المشتريات المؤسسي بانتظار المواءمة البرمجية.`,
        evidence: `متطلب أعمال مفتوح: ${gapId} · نطاق المنظمة: ${project.organization}`,
        environment: env,
        priority: 'HIGH',
        blocking: false,
        targetPillar: 'BUILD_STUDIO',
        targetSubTab: 'WIZARD_B',
        actionLabel: 'بناء القدرة عبر First Capability Wizard (Wizard B) →',
        badgeText: '🎯 فجوة أعمال مستهدفة',
      };
    }
  }

  // Rule 5 (High): Connected but Zero Capabilities
  if (capabilities.length === 0) {
    return {
      id: 'action_build_first_capability',
      title: 'بناء أول قدرة أو أداة للمشروع (Build Studio)',
      reason: 'تم ربط وتفويض النظام بنجاح، ولكن المشروع لا يتضمن أي مكونات أو أدوات بعد.',
      evidence: `عدد القدرات: 0 · الاتصال: ${project.systemType} (CONNECTED)`,
      environment: env,
      priority: 'HIGH',
      blocking: false,
      targetPillar: 'BUILD_STUDIO',
      targetSubTab: 'BUILD_ALL',
      actionLabel: 'الانتقال إلى استوديو البناء →',
      badgeText: '🧩 مستودع قدرات فارغ',
    };
  }

  // Rule 6 (Medium): Untested Draft Capabilities
  const draftCaps = capabilities.filter(c => c.status === 'DRAFT');
  if (draftCaps.length > 0) {
    return {
      id: 'action_test_drafts',
      title: `تشغيل واختبار ${draftCaps.length} قدرات مسودة في الساندبوكس`,
      reason: 'توجد مكونات برمجية جديدة لم تخضع للفحص والمحاكاة في بيئة C4 Developer Sandbox.',
      evidence: `مكونات مسودة: ${draftCaps.map(c => c.name).slice(0, 2).join('، ')}`,
      environment: env,
      priority: 'MEDIUM',
      blocking: false,
      targetPillar: 'TEST_RELEASE',
      targetSubTab: 'TEST_RUN',
      actionLabel: 'فتح مختبر الفحص (Test Lab) →',
      badgeText: '🧪 مطلوب فحص تشغيلي',
    };
  }

  // Rule 7 (Medium): Tested but Uncertified
  const uncertifiedCaps = capabilities.filter(c => c.status === 'TESTED' && !c.certified);
  if (uncertifiedCaps.length > 0) {
    return {
      id: 'action_certify_capabilities',
      title: `إصدار الشهادة وتأكيد المانيفست لـ ${uncertifiedCaps.length} مكونات`,
      reason: 'اجتازت المكونات فحص الساندبوكس، ولكن تدقيق الشهادة ومطابقة العقود لم يكتمل بعد.',
      evidence: `مكونات جاهزة للشهادة: ${uncertifiedCaps.map(c => c.name).slice(0, 2).join('، ')}`,
      environment: env,
      priority: 'MEDIUM',
      blocking: false,
      targetPillar: 'TEST_RELEASE',
      targetSubTab: 'CERTIFICATION',
      actionLabel: 'الانتقال إلى لوحة الاعتماد والشهادات →',
      badgeText: '🏅 اعتماد الشهادة',
    };
  }

  // Rule 8 (Low): Certified but Unpublished
  const unpublishedCaps = capabilities.filter(c => c.certified && !c.published);
  if (unpublishedCaps.length > 0) {
    return {
      id: 'action_publish_to_marketplace',
      title: `نشر ${unpublishedCaps.length} قدرات معتمدة في سجل المتجر`,
      reason: 'حصلت المكونات على الشهادة وهي مؤهلة الآن للنشر في كتالوج المؤسسة.',
      evidence: `قدرات معتمدة: ${unpublishedCaps.map(c => c.name).slice(0, 2).join('، ')}`,
      environment: env,
      priority: 'LOW',
      blocking: false,
      targetPillar: 'TEST_RELEASE',
      targetSubTab: 'CERTIFICATION',
      actionLabel: 'نشر إلى المتجر (Publish) →',
      badgeText: '🚀 جاهز للنشر',
    };
  }

  // Rule 9 (Low): Project Fully Healthy and Published
  return {
    id: 'action_monitor_and_manage',
    title: 'مراقبة الأداء التشغيلي وسجلات التتبع (Live Traces)',
    reason: 'كافة مكونات المشروع معتمدة ومنشورة وتعمل ضمن السياسات المحددة.',
    evidence: `إجمالي القدرات: ${capabilities.length} · المنشورة: ${capabilities.filter(c => c.published).length}`,
    environment: env,
    priority: 'LOW',
    blocking: false,
    targetPillar: 'TEST_RELEASE',
    targetSubTab: 'TRACES',
    actionLabel: 'استعراض سجلات التتبع الحية →',
    badgeText: '✅ المشروع مكتمل وجاهز',
  };
}

/**
 * 3. Project Workstreams Multiplicity
 * Projects can contain multiple integrations, multiple capabilities, and agents
 * using multiple integrations. Organizes workstreams without imposing a 1:1 constraint.
 */
export function deriveProjectWorkstreams(
  project: ActiveDeveloperProject,
  capabilities: DeveloperCapabilityItem[]
): ProjectWorkstream[] {
  // 1. Integrations Workstream
  const hasSystem = project.systemType && project.systemType !== 'NONE';
  const integrationItems: WorkstreamItem[] = hasSystem
    ? [
        {
          id: `int-${project.id}`,
          name: project.systemType,
          detail: `منظمة: ${project.organization} · بيئة: ${project.environment}`,
          status: project.integrationStatus === 'CONNECTED' ? 'متصل' : 'بانتظار الاعتماد',
          badgeClass: project.integrationStatus === 'CONNECTED'
            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            : 'bg-amber-500/20 text-amber-300 border-amber-500/40',
        },
      ]
    : [];

  const integrationsStream: ProjectWorkstream = {
    id: 'stream_integrations',
    name: 'الموصلات والتكاملات المؤسسية (Integrations)',
    type: 'INTEGRATIONS',
    count: integrationItems.length,
    status: integrationItems.length === 0 ? 'EMPTY' : project.integrationStatus === 'CONNECTED' ? 'ACTIVE' : 'PENDING',
    summary: integrationItems.length > 0 ? `${integrationItems.length} أنظمة مربوطة` : 'لا توجد أنظمة مربوطة',
    items: integrationItems,
  };

  // 2. Capabilities & Tools Workstream
  const toolsAndSkills = capabilities.filter(c => c.type === 'TOOL' || c.type === 'SKILL' || c.type === 'CONNECTOR');
  const capStream: ProjectWorkstream = {
    id: 'stream_capabilities',
    name: 'القدرات والأدوات البرمجية (Capabilities & Tools)',
    type: 'CAPABILITIES',
    count: toolsAndSkills.length,
    status: toolsAndSkills.length === 0 ? 'EMPTY' : 'ACTIVE',
    summary: `${toolsAndSkills.length} أدوات ومهارات معرفة`,
    items: toolsAndSkills.map(c => ({
      id: c.id,
      name: c.name,
      detail: `${c.type} · v${c.version} · مخاطرة: ${c.risk_level}`,
      status: c.status,
      badgeClass: c.certified ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-800 text-slate-300 border-slate-700',
    })),
  };

  // 3. Agents & Swarms Workstream
  const agents = capabilities.filter(c => c.type === 'AGENT' || c.type === 'SWARM_TEAM');
  const agentStream: ProjectWorkstream = {
    id: 'stream_agents',
    name: 'الوكلاء والفرق الذكية (Agents & Swarms)',
    type: 'AGENTS',
    count: agents.length,
    status: agents.length === 0 ? 'EMPTY' : 'ACTIVE',
    summary: `${agents.length} وكيل وسرب ذكي`,
    items: agents.map(a => ({
      id: a.id,
      name: a.name,
      detail: a.type === 'SWARM_TEAM' ? 'سرب متعدد الوكلاء' : 'وكيل تنفيذي تخصصي',
      status: a.status,
      badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    })),
  };

  // 4. Workflows Workstream
  const workflows = capabilities.filter(c => c.type === 'WORKFLOW');
  const workflowStream: ProjectWorkstream = {
    id: 'stream_workflows',
    name: 'سلاسل العمل التلقائية (Workflows)',
    type: 'WORKFLOWS',
    count: workflows.length,
    status: workflows.length === 0 ? 'EMPTY' : 'ACTIVE',
    summary: `${workflows.length} سلاسل عمل`,
    items: workflows.map(w => ({
      id: w.id,
      name: w.name,
      detail: `إصدار: ${w.version} · حوكمة: ${w.status}`,
      status: w.status,
      badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    })),
  };

  // 5. Tests & Evaluations Workstream
  const testedCaps = capabilities.filter(c => c.status === 'TESTED' || c.status === 'CERTIFIED' || c.status === 'PUBLISHED');
  const testStream: ProjectWorkstream = {
    id: 'stream_tests',
    name: 'الفحوصات والمحاكاة (Tests & Evaluations)',
    type: 'TESTS',
    count: testedCaps.length,
    status: capabilities.length === 0 ? 'EMPTY' : testedCaps.length === capabilities.length ? 'ACTIVE' : 'PENDING',
    summary: `${testedCaps.length}/${capabilities.length} مكونات مجازة بالاختبار`,
    items: testedCaps.map(t => ({
      id: `test-${t.id}`,
      name: `فحص: ${t.name}`,
      detail: 'اجتاز محاكاة C4 MicroVM في الساندبوكس',
      status: 'PASSED',
      badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    })),
  };

  // 6. Releases & Marketplace Workstream
  const publishedCaps = capabilities.filter(c => c.published);
  const releaseStream: ProjectWorkstream = {
    id: 'stream_releases',
    name: 'الإصدارات والمتجر (Releases & Marketplace)',
    type: 'RELEASES',
    count: publishedCaps.length,
    status: publishedCaps.length > 0 ? 'ACTIVE' : 'EMPTY',
    summary: `${publishedCaps.length} قدرات منشورة في الكتالوج`,
    items: publishedCaps.map(p => ({
      id: `pub-${p.id}`,
      name: p.name,
      detail: `كتالوج المتجر العام · إصدار ${p.version}`,
      status: 'PUBLISHED',
      badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    })),
  };

  return [
    integrationsStream,
    capStream,
    agentStream,
    workflowStream,
    testStream,
    releaseStream,
  ];
}

/**
 * 4. Recent Activity Log Derivation
 * Constructs scoped timeline events with clear environment labels.
 */
export function deriveRecentActivity(
  project: ActiveDeveloperProject,
  capabilities: DeveloperCapabilityItem[],
  testLogs?: any
): ProjectActivityEvent[] {
  const events: ProjectActivityEvent[] = [];
  const env = project.environment || 'Development Sandbox';

  // 1. Integration event
  if (project.integrationStatus === 'CONNECTED') {
    events.push({
      id: `act-conn-${project.id}`,
      timestamp: project.updated_at || project.created_at,
      title: `اعتماد ربط نظام (${project.systemType})`,
      type: 'AUTHORIZATION',
      environment: env,
      status: 'SUCCESS',
      description: `تم إقرار وتفويض الاتصال بنطاق (${project.approvedScope}) لمؤسسة (${project.organization}).`,
    });
  } else if (project.integrationStatus === 'WAITING_APPROVAL') {
    events.push({
      id: `act-req-${project.id}`,
      timestamp: project.created_at,
      title: `إرسال طلب تفويض ربط (${project.systemType})`,
      type: 'INTEGRATION',
      environment: env,
      status: 'PENDING',
      description: 'الطلب بانتظار مراجعة واعتماد مسؤول المنظمة في لوحة BD-CONNECT.',
    });
  }

  // 2. Capability creation and certification events
  capabilities.forEach(cap => {
    if (cap.published) {
      events.push({
        id: `act-pub-${cap.id}`,
        timestamp: project.updated_at || new Date().toISOString(),
        title: `نشر القدرة (${cap.name}) في المتجر`,
        type: 'RELEASE',
        environment: env,
        status: 'SUCCESS',
        description: `أصبحت القدرة من نوع (${cap.type}) متاحة رسمياً في كتالوج المتجر.`,
      });
    } else if (cap.certified) {
      events.push({
        id: `act-cert-${cap.id}`,
        timestamp: project.updated_at || new Date().toISOString(),
        title: `إصدار الشهادة البرمجية (${cap.name})`,
        type: 'RELEASE',
        environment: env,
        status: 'SUCCESS',
        description: `اجتاز المكون تدقيق المانيفست والتوقيع برقم تجزئة (${cap.manifest_hash || 'معتمد'}).`,
      });
    } else if (cap.status === 'TESTED') {
      events.push({
        id: `act-test-${cap.id}`,
        timestamp: project.updated_at || new Date().toISOString(),
        title: `اجتياز فحص الساندبوكس (${cap.name})`,
        type: 'TEST',
        environment: env,
        status: 'SUCCESS',
        description: `تم تشغيل المكون في بيئة C4 Developer Sandbox بنجاح بنسبة تأخير مثالية.`,
      });
    } else {
      events.push({
        id: `act-draft-${cap.id}`,
        timestamp: project.created_at || new Date().toISOString(),
        title: `إنشاء مسودة مكون (${cap.name})`,
        type: 'BUILD',
        environment: env,
        status: 'INFO',
        description: `تم تسجيل المكون من نوع (${cap.type}) تحت نطاق المشروع الحالي.`,
      });
    }
  });

  // 3. Test execution log event
  if (testLogs && testLogs.request_id) {
    events.push({
      id: `act-exec-${testLogs.request_id}`,
      timestamp: new Date().toISOString(),
      title: `تشغيل تجريبي حديث (${testLogs.capability_id || 'أداة'})`,
      type: 'TEST',
      environment: env,
      status: testLogs.status === 'SUCCESS' ? 'SUCCESS' : 'WARNING',
      description: `تم إنجاز الفحص في بيئة (${testLogs.execution_environment || 'C4_MICROVM'}) بنجاح.`,
    });
  }

  // Fallback for new empty project
  if (events.length === 0) {
    events.push({
      id: `act-init-${project.id}`,
      timestamp: project.created_at,
      title: `تأسيس المشروع (${project.name})`,
      type: 'BUILD',
      environment: env,
      status: 'INFO',
      description: 'تم إنشاء مستودع المشروع الجديد وهو في انتظار تهيئة التكامل وبناء أول قدرة.',
    });
  }

  return events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

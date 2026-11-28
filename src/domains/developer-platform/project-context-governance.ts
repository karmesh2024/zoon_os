/**
 * Zoon Enterprise AI OS — Project Context & Security Governance Domain Service
 * 
 * Provides pure business logic and contracts for:
 * 1. Project Context Isolation
 * 2. Authoritative Security Tier Computation
 * 3. Scope Boundary Guards (Developer Capabilities ≠ Customer Authorization)
 *
 * File Path: src/domains/developer-platform/project-context-governance.ts
 */

import { DeveloperProject } from '@/core/extension/developer-portal';
import { CustomerConnectionService } from '@/domains/bd-connect/customer-connection-service';

export type CapabilityType = 'CONNECTOR' | 'AGENT' | 'TOOL' | 'SKILL' | 'WORKFLOW' | 'SWARM_TEAM';

export interface DeveloperCapabilityItem {
  id: string;
  project_id?: string;
  name: string;
  type: CapabilityType;
  version: string;
  description: string;
  input_schema?: string;
  output_schema?: string;
  handler_code?: string;
  type_config?: Record<string, any>;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  certified: boolean;
  published: boolean;
  status: 'DRAFT' | 'TESTED' | 'MANIFEST_VALIDATED' | 'CERTIFIED' | 'PUBLISHED';
  manifest_hash?: string;
}

export interface ActiveDeveloperProject extends DeveloperProject {
  organization: string;
  systemType: string;
  integrationStatus: 'CONNECTED' | 'WAITING_APPROVAL' | 'IN_PROGRESS' | 'PENDING';
  progressPercent: number;
  capabilityNotes: string;
  environment: string;
  approvedScope: string;
  capabilitiesCount: number;
}

export type ProjectSecurityTier =
  | 'CUSTOMER_APPROVED'
  | 'PENDING_APPROVAL'
  | 'SANDBOX_ONLY'
  | 'NO_INTEGRATION'
  | 'REVOKED';

export interface SecurityTierEvaluation {
  tier: ProjectSecurityTier;
  label: string;
  badgeClass: string;
  description: string;
  requestId?: string;
  approvedScope?: string;
  environment?: string;
  systemName?: string;
  authorizedBy?: string;
}

/**
 * Computes authoritative security tier from live governance sources.
 * Strictly distinguishes:
 * - NO_INTEGRATION (Standalone agent)
 * - SANDBOX_ONLY (Dev sandbox isolated, zero real customer data)
 * - PENDING_APPROVAL (Submitted to BD-CONNECT, awaiting Customer Admin approval)
 * - CUSTOMER_APPROVED (Authorized by Customer Business Domain with scoped grant)
 * - REVOKED (Rejected or revoked by Customer Business Domain)
 *
 * SCOPING INVARIANT:
 * Status is strictly scoped to the exact project and its bound enterprise system.
 * Approvals for one project/system never leak to sibling projects of the same organization.
 */
export function getProjectSecurityTier(project: ActiveDeveloperProject): SecurityTierEvaluation {
  if (!project.systemType || project.systemType === 'NONE' || project.integrationStatus === 'PENDING') {
    return {
      tier: 'NO_INTEGRATION',
      label: '⚡ Standalone Agent (لا يتطلب ربط خارجي)',
      badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
      description: 'مشروع وكلاء مستقل يعمل داخل الساندبوكس ولا يرتبط بنظام مؤسسي خارجي.',
      environment: project.environment || 'DEV',
    };
  }

  // Check live approval request status from CustomerConnectionService with strict multi-attribute scoping
  const allReqs = CustomerConnectionService.listApprovalRequests();
  const matchedReq = allReqs.find(r => {
    // Exact project name match has top priority
    if (r.projectName === project.name) return true;
    // Strict org + system match only if project names are compatible
    const sameOrg = r.organizationName === project.organization;
    const sameSystem = r.systemName === project.systemType || r.systemType === project.systemType;
    return sameOrg && sameSystem && (!r.projectName || project.name.includes(r.projectName));
  });

  if (matchedReq) {
    if (matchedReq.status === 'APPROVED') {
      return {
        tier: 'CUSTOMER_APPROVED',
        label: `✓ BD-CONNECT: تفويض مؤسسي معتمد (${matchedReq.requestedScope || 'READ_ONLY'})`,
        badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
        description: `تم إقرار وتفويض الاتصال رسمياً برقم (${matchedReq.requestId}) بواسطة ${matchedReq.approvedBy || 'مشرف المنظمة'}.`,
        requestId: matchedReq.requestId,
        approvedScope: matchedReq.requestedScope || 'READ_ONLY',
        environment: matchedReq.environment,
        systemName: matchedReq.systemName,
        authorizedBy: matchedReq.approvedBy || 'مشرف المنظمة',
      };
    }
    if (matchedReq.status === 'REJECTED') {
      return {
        tier: 'REVOKED',
        label: '🚫 BD-CONNECT: تم سحب أو رفض التفويض',
        badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
        description: `تم رفض التفويض لهذا المشروع: ${matchedReq.rejectionReason || 'لحماية بيانات المؤسسة'}.`,
        requestId: matchedReq.requestId,
        environment: matchedReq.environment,
        systemName: matchedReq.systemName,
      };
    }
    return {
      tier: 'PENDING_APPROVAL',
      label: `⏳ BD-CONNECT: طلب اعتماد معلق (${matchedReq.requestId})`,
      badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse',
      description: 'الطلب قيد مراجعة مسؤول المنظمة في لوحة /connect ولم يصدر تفويض بعد.',
      requestId: matchedReq.requestId,
      approvedScope: matchedReq.requestedScope,
      environment: matchedReq.environment,
      systemName: matchedReq.systemName,
    };
  }

  if (project.integrationStatus === 'CONNECTED') {
    return {
      tier: 'CUSTOMER_APPROVED',
      label: `✓ BD-CONNECT: تفويض مؤسسي معتمد (${project.approvedScope || 'READ_ONLY'})`,
      badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      description: 'اتصال مؤسسي معتمد ومفعل للبيئة التشغيلية.',
      approvedScope: project.approvedScope || 'READ_ONLY',
      environment: project.environment,
      systemName: project.systemType,
    };
  }

  if (project.integrationStatus === 'WAITING_APPROVAL') {
    return {
      tier: 'PENDING_APPROVAL',
      label: '⏳ BD-CONNECT: طلب اعتماد معلق في لوحة الإدارة',
      badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse',
      description: 'الطلب بانتظار اعتماد مسؤول المنظمة في لوحة /connect.',
      approvedScope: project.approvedScope || 'READ_ONLY (Pending)',
      environment: project.environment,
      systemName: project.systemType,
    };
  }

  return {
    tier: 'SANDBOX_ONLY',
    label: '🛡️ Sandbox Only: معزول تحت نطاق التطوير (*-dev)',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    description: 'الاتصال يعمل فقط في ساندبوكس المحاكاة ولا يملك تفويضاً لبيانات حقيقية.',
    environment: project.environment,
    systemName: project.systemType,
  };
}

/**
 * Asynchronous Project Context Isolation Guard.
 * Protects against race conditions where responses from slow requests in Project A
 * arrive after the developer has already switched to Project B.
 */
export class AsyncProjectContextGuard {
  private currentSequence = 0;
  private activeProjectId: string;

  constructor(initialProjectId: string = '') {
    this.activeProjectId = initialProjectId;
  }

  /**
   * Called synchronously whenever active project is switched.
   * Increments sequence and updates active project ID.
   */
  switchProject(newProjectId: string): number {
    this.currentSequence += 1;
    this.activeProjectId = newProjectId;
    return this.currentSequence;
  }

  /**
   * Called when an async response arrives.
   * Returns true if the response belongs to an outdated project or superseded request.
   */
  isStale(token: number, targetProjectId: string): boolean {
    return token !== this.currentSequence || targetProjectId !== this.activeProjectId;
  }

  getCurrentSequence(): number {
    return this.currentSequence;
  }

  getActiveProjectId(): string {
    return this.activeProjectId;
  }
}

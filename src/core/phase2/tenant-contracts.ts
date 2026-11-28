/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 Core Contracts: Tenant / Company / Domain
 * 📁 src/core/phase2/tenant-contracts.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 FROZEN CONTRACT — Tenant, Company & Domain Model
 *
 * DEFINITIONS (غير قابلة للاستبدال):
 *   Tenant   = حدود الأمان والعزل (Security / Isolation Boundary)
 *   Company  = حدود الملكية التجارية (Business Ownership Boundary)
 *   Domain   = حدود المعرفة (Business Knowledge Boundary)
 *
 * INVARIANT:
 *   كل Repository function تقبل TenantContext كأول argument.
 *   لا يُسمح باستخدام domain_id كبديل عن tenant_id في أي استعلام.
 */

// ── Business Roles (مُصرح لها في المعالجة) ──────────────────────
export type BusinessRole =
  | 'EMPLOYEE'
  | 'HR_MANAGER'
  | 'HR_DIRECTOR'
  | 'DOMAIN_ARCHITECT'
  | 'PLATFORM_ENGINEER';

// ── Tenant ───────────────────────────────────────────────────────
export interface Tenant {
  tenant_id: string;
  name: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
  created_at: string;
}

// ── Company ──────────────────────────────────────────────────────
export interface Company {
  company_id: string;
  tenant_id: string; // FK إلزامي
  name: string;
  status: 'ACTIVE' | 'SUSPENDED';
}

// ── Business Domain ──────────────────────────────────────────────
export type DomainStatus = 'DRAFT' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';

export interface BusinessDomain {
  domain_id: string;
  company_id: string; // FK إلزامي
  tenant_id: string;  // FK إلزامي — لا يُستبدل بـ domain_id في Queries
  name: string;
  description: string;
  status: DomainStatus;
}

// ── Tenant Context ──────────────────────────────────────────────
/**
 * TenantContext: الحاوي الإلزامي الممرَّر لكل عملية أو استعلام في Phase 2.
 * غيابه يسبب استثناء TenantContextMissingError فوراً في Service Layer.
 */
export interface TenantContext {
  tenant_id: string;
  company_id: string;
  domain_id?: string;
  actor_id: string;
  actor_role: BusinessRole;
}

/**
 * Generic Signature لكل Repository Function في Phase 2.
 * تضمن وجود TenantContext كـ Parameter أول دائماً.
 */
export type RepositoryFn<TParams, TResult> = (
  ctx: TenantContext,
  params: TParams
) => Promise<TResult>;

/**
 * UserAuthorizationContext: سياق هوية وتخويل المستخدم الحقيقي المعزز
 * يشتمل على هوية المستأجر، أدوار المستخدم، الصلاحيات المصرح بها، ومصدر التوثيق.
 */
export interface UserAuthorizationContext {
  userId: string;
  tenantId: string;
  roles: string[];
  permissions: string[];
  authSource: string;
}


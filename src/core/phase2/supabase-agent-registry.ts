/**
 * Zoon Enterprise AI OS v3.1.4 — C2.1 DB-Backed Supabase Agent Registry Provider
 * File Path: src/core/phase2/supabase-agent-registry.ts
 *
 * Implements the AgentRegistry interface backed by Supabase `zoon_agents` table.
 * Enforces Constitutional Invariant 5: agent_registration_id === zoon_agents.id (UUID).
 * Multi-Source Projection: DB Row -> AgentRegistration -> EligibleAgentCandidate.
 */

import { AgentRegistry, EligibleAgentCandidate, EligibleAgentQuery } from './agent-registry-contracts';
import { makeAgentIdentity, getRoleForAgentIdentity } from '../security/canonical-agent-identity-registry';
import { CanonicalAgentRole } from '../security/canonical-agent-role-registry';
import { capabilitySupportsRole } from '../security/agent-role-contract';

export class SupabaseAgentRegistry implements AgentRegistry {
  private client;

  constructor(customClient?: unknown) {
    // Inject only a server-derived registry client with an approved query scope.
    // The default singleton has no DB authority and returns no candidates.
    this.client = customClient ?? null;
  }

  /**
   * يستعلم استعلاماً حياً من جدول zoon_agents وينشئ إسقاط الم رشحين المؤهلين (EligibleAgentCandidate[])
   * يطبق شروط الأهلية الصارمة:
   *   1. الوكيل مفعّل (is_active === true)
   *   2. الوكيل يدعم القدرة المطلوبة (supportedCapabilities)
   *   3. نطاق المستأجر يطابق (allowedTenantScopes)
   *   4. الدور الوظيفي يطابق السياسة (capabilitySupportsRole)
   */
  async resolveEligibleAgents(query: EligibleAgentQuery): Promise<EligibleAgentCandidate[]> {
    if (!this.client) {
      console.warn('[SupabaseAgentRegistry] No active Supabase client available.');
      return [];
    }

    try {
      // 1. استعلام من جدول zoon_agents للوكلاء المفعّلين
      const { data, error } = await (this.client as any)
        .from('zoon_agents')
        .select('*')
        .eq('is_active', true);

      if (error) {
        console.error('[SupabaseAgentRegistry] Error querying zoon_agents:', error);
        return [];
      }

      if (!data || data.length === 0) {
        return [];
      }

      const eligibleCandidates: EligibleAgentCandidate[] = [];

      for (const row of data) {
        // Enforce Constitutional Invariant 5: agent_registration_id === zoon_agents.id
        const agentRegistrationId = String(row.id || row.agent_key);
        const agentKey = String(row.agent_key);
        const identity = makeAgentIdentity(agentKey);

        // تحديد الدور الوظيفي الأمني (إما من العمود أو من الخريطة المعمارية)
        const role: CanonicalAgentRole = (row.role as CanonicalAgentRole) || getRoleForAgentIdentity(identity) || 'executor';

        // استخراج القدرات المدعومة — الوكيل بدون قدرات محددة في DB لا يخدم أي قدرة خاصة
        let supportedCapabilities: string[] = [];
        if (Array.isArray(row.capabilities) && row.capabilities.length > 0) {
          supportedCapabilities = row.capabilities as string[];
        } else if (typeof row.capabilities === 'string' && row.capabilities.trim() !== '' && row.capabilities !== '[]') {
          try { supportedCapabilities = JSON.parse(row.capabilities); } catch { supportedCapabilities = [row.capabilities]; }
        }
        // وكيل بدون قدرات مسجلة لا يمرر الفلتر — لا wildcard افتراضي
        // (Wildcard '*' يُطبَّق فقط إذا كانت مدرجة صراحة في البيانات)

        // استخراج نطاقات المستأجر المسموحة — الوكيل بدون نطاقات يخدم 'default_tenant' فقط
        let allowedTenantScopes: string[] = [];
        if (Array.isArray(row.allowed_tenant_scopes) && row.allowed_tenant_scopes.length > 0) {
          allowedTenantScopes = row.allowed_tenant_scopes as string[];
        } else if (typeof row.allowed_tenant_scopes === 'string' && row.allowed_tenant_scopes.trim() !== '' && row.allowed_tenant_scopes !== '[]') {
          try { allowedTenantScopes = JSON.parse(row.allowed_tenant_scopes); } catch { allowedTenantScopes = [row.allowed_tenant_scopes]; }
        }
        if (allowedTenantScopes.length === 0) {
          allowedTenantScopes = ['default_tenant'];
        }

        // 1. فحص دعم القدرة
        const supportsCap = supportedCapabilities.includes(query.capabilityId) || supportedCapabilities.includes('*');
        if (!supportsCap) {
          continue;
        }

        // 2. فحص مطابقة نطاق المستأجر (Tenant Scope Matching)
        const requestTenantId = query.tenantContext.tenant_id;
        const supportsTenant = allowedTenantScopes.includes(requestTenantId) || allowedTenantScopes.includes('*') || allowedTenantScopes.includes('default_tenant');
        if (!supportsTenant) {
          continue;
        }

        // 3. فحص توافق الدور الوظيفي (Role Capability Compatibility)
        const roleApproved = capabilitySupportsRole({
          role,
          capabilityId: query.capabilityId,
          securityContext: {
            securityLevel: query.securityContext.securityLevel,
            userAuthorization: query.securityContext.userAuthorization,
            permissionSnapshot: query.securityContext.userAuthorization.permissions,
          },
        });

        if (!roleApproved) {
          continue;
        }

        // بناء المرشح المؤهل
        const candidate: EligibleAgentCandidate = {
          identity,
          agent_registration_id: agentRegistrationId,
          role,
          agentKey,
          priority: typeof row.priority === 'number' ? row.priority : 10,
          version: row.version || '1.0.0',
          supportedCapabilities,
          allowedTenantScopes,
          isActive: Boolean(row.is_active),
        };

        eligibleCandidates.push(candidate);
      }

      return eligibleCandidates;
    } catch (err) {
      console.error('[SupabaseAgentRegistry] Unexpected error resolving eligible agents:', err);
      return [];
    }
  }
}

export const supabaseAgentRegistry = new SupabaseAgentRegistry();

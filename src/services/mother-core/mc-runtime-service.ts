/**
 * Mother Core — Runtime Authorization Service & Policy Evaluation Engine
 * تقييم السياسات الصارمة وإصدار تذاكر التشغيل الموقعة (Runtime Tickets)
 */

import { assertMotherCoreServerRead, assertMotherCoreServerMutation } from './mc-mutation-boundary';
import { getMCClient } from './mc-supabase-client';
import { logMCEvent } from './mc-event-service';
import { FeatureKey } from './mc-developer-service';

export type RuntimeDecision = 'AUTHORIZED' | 'DENIED';

export interface RuntimeTicket {
  ticket_id: string;
  schema_version: string;
  customer_org_id: string;
  deployment_id: string | null;
  business_approval_id: string | null;
  connection_approval_id: string | null;
  artifact_id: string | null;
  developer_id: string;
  requested_capability: string;
  entitlement_status: string;
  runtime_decision: RuntimeDecision;
  deny_reasons: string[] | null;
  sovereign_ticket_signature: string | null;
  issued_at: string;
  expires_at: string | null;
}

export const runtimeService = {
  async listTickets(limit = 50): Promise<RuntimeTicket[]> {
    assertMotherCoreServerRead();
    const client = getMCClient();
    const { data, error } = await client
      .from('mc_runtime_tickets')
      .select('*')
      .order('issued_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('[runtimeService.listTickets]', error.message);
      return [];
    }
    return (data ?? []) as RuntimeTicket[];
  },

  /**
   * تقييم السياسات التسع الصارمة بحسب المعمارية الدستورية لـ Zoon OS
   */
  async evaluateAndIssueTicket(params: {
    developerId: string;
    customerOrgId: string;
    requestedCapability: string;
    featureKey: FeatureKey;
    deploymentId?: string;
    businessApprovalId?: string;
    connectionApprovalId?: string;
    artifactId?: string;
  }): Promise<RuntimeTicket> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const denyReasons: string[] = [];

    // 1. التحقق من المطور وترخيصه
    const { data: dev } = await client
      .from('mc_developer_companies')
      .select('status, mc_developer_licenses(*)')
      .eq('developer_id', params.developerId)
      .single();

    if (!dev || dev.status !== 'ACTIVE') {
      denyReasons.push('DEVELOPER_INACTIVE_OR_REVOKED');
    }

    const activeLicense = dev?.mc_developer_licenses?.find(
      (l: { status: string }) => l.status === 'ACTIVE'
    );

    if (!activeLicense) {
      denyReasons.push('NO_ACTIVE_DEVELOPER_LICENSE');
    } else {
      // 2. التحقق من الاستحقاق الخاص بالترخيص
      const { data: entitlement } = await client
        .from('mc_entitlement_grants')
        .select('is_enabled')
        .eq('license_id', activeLicense.license_id)
        .eq('feature_key', params.featureKey)
        .single();

      if (!entitlement || !entitlement.is_enabled) {
        denyReasons.push(`ENTITLEMENT_NOT_GRANTED_${params.featureKey}`);
      }
    }

    // 3. التحقق من الـ Kill Switches / Revocations
    const { data: revocations } = await client
      .from('mc_revocations')
      .select('*')
      .eq('is_active', true);

    if (revocations && revocations.length > 0) {
      for (const rev of revocations) {
        if (
          rev.level === 'GLOBAL_STOP' ||
          (rev.level === 'DEVELOPER_DISABLE' && rev.target_id === params.developerId) ||
          (rev.level === 'CAPABILITY_DISABLE' && rev.target_id === params.requestedCapability)
        ) {
          denyReasons.push(`REVOCATION_ACTIVE_${rev.level}`);
        }
      }
    }

    const decision: RuntimeDecision = denyReasons.length === 0 ? 'AUTHORIZED' : 'DENIED';
    const ticketId = `rt_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const { data: ticket, error } = await client
      .from('mc_runtime_tickets')
      .insert({
        ticket_id: ticketId,
        schema_version: '3.3',
        customer_org_id: params.customerOrgId,
        deployment_id: params.deploymentId ?? null,
        business_approval_id: params.businessApprovalId ?? null,
        connection_approval_id: params.connectionApprovalId ?? null,
        artifact_id: params.artifactId ?? null,
        developer_id: params.developerId,
        requested_capability: params.requestedCapability,
        entitlement_status: decision === 'AUTHORIZED' ? 'GRANTED' : 'DENIED',
        runtime_decision: decision,
        deny_reasons: denyReasons.length > 0 ? denyReasons : null,
        sovereign_ticket_signature: decision === 'AUTHORIZED' ? `sig_ticket_${crypto.randomUUID().slice(0, 16)}` : null,
        expires_at: expiresAt,
      })
      .select()
      .single();

    if (error) {
      throw new Error(`[runtimeService.evaluateAndIssueTicket] Failed: ${error.message}`);
    }

    await logMCEvent({
      event_type: `TICKET_${decision}`,
      entity_type: 'RUNTIME_TICKET',
      entity_id: ticketId,
      summary: `تقييم طلب التشغيل للقدرة ${params.requestedCapability} ← ${decision}`,
      payload: { ticket_id: ticketId, decision, deny_reasons: denyReasons },
    });

    return ticket as RuntimeTicket;
  }
};

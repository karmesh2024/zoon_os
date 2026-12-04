/**
 * Mother Core — Approval Service
 * إدارة Dual Approvals (Business Need + Connection Approvals)
 */

import { assertMotherCoreServerRead, assertMotherCoreServerMutation } from './mc-mutation-boundary';
import { getMCClient } from './mc-supabase-client';
import { logMCEvent } from './mc-event-service';

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'REVOKED';
export type ConnectionType = 'READ_ONLY' | 'READ_WRITE' | 'FULL';

export interface BusinessNeedApproval {
  approval_id: string;
  deployment_id: string | null;
  customer_org_id: string;
  business_owner_id: string;
  capability: string;
  status: ApprovalStatus;
  approved_at: string | null;
  expires_at: string | null;
  justification: string | null;
  created_at: string;
}

export interface ConnectionApproval {
  approval_id: string;
  business_approval_id: string | null;
  connection_owner_id: string;
  system_name: string;
  connection_type: ConnectionType | null;
  credential_reference: string | null;
  status: ApprovalStatus;
  approved_at: string | null;
  created_at: string;
}

export const approvalService = {
  async listPendingBusinessNeeds(): Promise<BusinessNeedApproval[]> {
    assertMotherCoreServerRead();
    const client = getMCClient();
    const { data, error } = await client
      .from('mc_business_need_approvals')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[approvalService.listPendingBusinessNeeds]', error.message);
      return [];
    }
    return (data ?? []) as BusinessNeedApproval[];
  },

  async listPendingConnections(): Promise<ConnectionApproval[]> {
    assertMotherCoreServerRead();
    const client = getMCClient();
    const { data, error } = await client
      .from('mc_connection_approvals')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[approvalService.listPendingConnections]', error.message);
      return [];
    }
    return (data ?? []) as ConnectionApproval[];
  },

  async getPendingInboxCount(): Promise<number> {
    assertMotherCoreServerRead();
    const client = getMCClient();
    const [bnRes, connRes] = await Promise.all([
      client.from('mc_business_need_approvals').select('approval_id', { count: 'exact' }).eq('status', 'PENDING'),
      client.from('mc_connection_approvals').select('approval_id', { count: 'exact' }).eq('status', 'PENDING'),
    ]);

    const bnCount = bnRes.count ?? 0;
    const connCount = connRes.count ?? 0;

    return bnCount + connCount;
  },

  async requestBusinessNeed(params: {
    customerOrgId: string;
    businessOwnerId: string;
    capability: string;
    justification?: string;
    deploymentId?: string;
  }): Promise<BusinessNeedApproval> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const approvalId = `bn_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;

    const { data, error } = await client
      .from('mc_business_need_approvals')
      .insert({
        approval_id: approvalId,
        deployment_id: params.deploymentId ?? null,
        customer_org_id: params.customerOrgId,
        business_owner_id: params.businessOwnerId,
        capability: params.capability,
        status: 'PENDING',
        justification: params.justification ?? null,
        expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      })
      .select()
      .single();

    if (error) throw new Error(`[approvalService.requestBusinessNeed] Failed: ${error.message}`);

    await logMCEvent({
      event_type: 'BUSINESS_NEED_REQUESTED',
      entity_type: 'BUSINESS_NEED',
      entity_id: approvalId,
      summary: `طلب احتياج أعمال للقدرة: ${params.capability}`,
      payload: { approval_id: approvalId, capability: params.capability },
    });

    return data as BusinessNeedApproval;
  },

  async updateBusinessNeedStatus(approvalId: string, status: 'APPROVED' | 'REJECTED', actorId: string): Promise<void> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const approvedAt = status === 'APPROVED' ? new Date().toISOString() : null;

    const { error } = await client
      .from('mc_business_need_approvals')
      .update({ status, approved_at: approvedAt })
      .eq('approval_id', approvalId);

    if (error) throw new Error(`[approvalService.updateBusinessNeedStatus] Failed: ${error.message}`);

    await logMCEvent({
      event_type: `BUSINESS_NEED_${status}`,
      entity_type: 'BUSINESS_NEED',
      entity_id: approvalId,
      actor_id: actorId,
      summary: `تم ${status === 'APPROVED' ? 'اعتماد' : 'رفض'} طلب احتياج الأعمال`,
      payload: { approval_id: approvalId, status },
    });
  },

  async requestConnectionApproval(params: {
    businessApprovalId?: string;
    connectionOwnerId: string;
    systemName: string;
    connectionType: ConnectionType;
    credentialReference?: string;
  }): Promise<ConnectionApproval> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const approvalId = `conn_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;

    const { data, error } = await client
      .from('mc_connection_approvals')
      .insert({
        approval_id: approvalId,
        business_approval_id: params.businessApprovalId ?? null,
        connection_owner_id: params.connectionOwnerId,
        system_name: params.systemName,
        connection_type: params.connectionType,
        credential_reference: params.credentialReference ?? null,
        status: 'PENDING',
      })
      .select()
      .single();

    if (error) throw new Error(`[approvalService.requestConnectionApproval] Failed: ${error.message}`);

    await logMCEvent({
      event_type: 'CONNECTION_APPROVAL_REQUESTED',
      entity_type: 'CONNECTION',
      entity_id: approvalId,
      summary: `طلب ربط بالنظام: ${params.systemName} (${params.connectionType})`,
      payload: { approval_id: approvalId, system_name: params.systemName },
    });

    return data as ConnectionApproval;
  },

  async updateConnectionStatus(approvalId: string, status: 'APPROVED' | 'REJECTED' | 'REVOKED', actorId: string): Promise<void> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const approvedAt = status === 'APPROVED' ? new Date().toISOString() : null;

    const { error } = await client
      .from('mc_connection_approvals')
      .update({ status, approved_at: approvedAt })
      .eq('approval_id', approvalId);

    if (error) throw new Error(`[approvalService.updateConnectionStatus] Failed: ${error.message}`);

    await logMCEvent({
      event_type: `CONNECTION_${status}`,
      entity_type: 'CONNECTION',
      entity_id: approvalId,
      actor_id: actorId,
      summary: `تم ${status === 'APPROVED' ? 'اعتماد' : status === 'REJECTED' ? 'رفض' : 'إلغاء'} الربط بالنظام`,
      payload: { approval_id: approvalId, status },
    });
  }
};

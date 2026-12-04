/**
 * Mother Core — Deployment Node Service
 * إدارة عقد التشغيل الموزعة لدى العملاء (Fleet Management)
 */

import { assertMotherCoreServerRead, assertMotherCoreServerMutation } from './mc-mutation-boundary';
import { getMCClient } from './mc-supabase-client';
import { logMCEvent } from './mc-event-service';

export type DeploymentStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'OFFLINE';

export interface DeploymentNode {
  deployment_id: string;
  developer_id: string;
  customer_org_id: string;
  customer_org_name: string;
  artifact_id: string | null;
  status: DeploymentStatus;
  node_region: string;
  last_heartbeat_at: string | null;
  deployed_at: string;
  mc_developer_companies?: {
    company_name: string;
  };
  mc_signed_artifacts?: {
    artifact_urn: string;
    version: string;
  };
}

export const deploymentService = {
  async listAll(): Promise<DeploymentNode[]> {
    assertMotherCoreServerRead();
    const client = getMCClient();
    const { data, error } = await client
      .from('mc_deployment_nodes')
      .select(`
        *,
        mc_developer_companies (
          company_name
        ),
        mc_signed_artifacts (
          artifact_urn,
          version
        )
      `)
      .order('deployed_at', { ascending: false });

    if (error) {
      console.error('[deploymentService.listAll]', error.message);
      return [];
    }
    return (data ?? []) as DeploymentNode[];
  },

  async registerDeployment(params: {
    developerId: string;
    customerOrgId: string;
    customerOrgName: string;
    artifactId?: string;
    nodeRegion?: string;
  }): Promise<DeploymentNode> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const deploymentId = `dep_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;

    const { data, error } = await client
      .from('mc_deployment_nodes')
      .insert({
        deployment_id: deploymentId,
        developer_id: params.developerId,
        customer_org_id: params.customerOrgId,
        customer_org_name: params.customerOrgName,
        artifact_id: params.artifactId ?? null,
        status: 'ACTIVE',
        node_region: params.nodeRegion ?? 'sa-riyadh',
        last_heartbeat_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      throw new Error(`[deploymentService.registerDeployment] Failed: ${error.message}`);
    }

    await logMCEvent({
      event_type: 'DEPLOYMENT_NODE_REGISTERED',
      entity_type: 'DEPLOYMENT',
      entity_id: deploymentId,
      summary: `تم تسجيل عقدة نشر جديدة للمؤسسة: ${params.customerOrgName}`,
      payload: { deployment_id: deploymentId, customer_org_id: params.customerOrgId },
    });

    return data as DeploymentNode;
  },

  async updateStatus(deploymentId: string, status: DeploymentStatus, reason: string): Promise<void> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const { error } = await client
      .from('mc_deployment_nodes')
      .update({ status })
      .eq('deployment_id', deploymentId);

    if (error) {
      throw new Error(`[deploymentService.updateStatus] Failed: ${error.message}`);
    }

    await logMCEvent({
      event_type: `DEPLOYMENT_${status}`,
      entity_type: 'DEPLOYMENT',
      entity_id: deploymentId,
      summary: `تغيير حالة عقدة التشغيل إلى ${status}`,
      payload: { deployment_id: deploymentId, new_status: status, reason },
    });
  }
};

/**
 * Zoon Enterprise AI OS — Developer Platform Persistence Service (M2)
 *
 * الطبقة السيادية لحفظ وإصدار كائنات بيئة التطوير الخاصة بالمطورين (Projects, Agents, Workflows, Swarms, Exported Artifacts)
 * المربوطة حياً بـ Supabase والمعزولة دستورياً بحراسة EntitlementEnforcementBoundary.
 *
 * File Path: src/services/mother-core/developer-platform-persistence-service.ts
 */

import { getMCClient } from './mc-supabase-client';
import { EntitlementEnforcementBoundary } from '@/core/mother-core/entitlement-enforcement-boundary';
import { RealCryptoEngine } from '@/core/security/real-crypto-engine';
import crypto from 'crypto';

export interface DevProjectRecord {
  project_id: string;
  developer_id: string;
  project_name: string;
  description?: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface DevAgentRecord {
  agent_id: string;
  project_id: string;
  developer_id: string;
  agent_name: string;
  agent_role?: string;
  system_prompt?: string;
  lifecycle_status: string;
  version: string;
  definition: any;
  definition_hash: string;
  customer_tenant_id: null;
  created_at: string;
  updated_at: string;
}

export interface DevWorkflowRecord {
  workflow_id: string;
  project_id: string;
  developer_id: string;
  workflow_name: string;
  description?: string;
  nodes?: any;
  edges?: any;
  lifecycle_status: string;
  version: string;
  definition_hash: string;
  customer_tenant_id: null;
  created_at: string;
  updated_at: string;
}

export interface DevSwarmRecord {
  swarm_id: string;
  project_id: string;
  developer_id: string;
  swarm_name: string;
  topology_type?: string;
  agent_ids?: any;
  governance_rules?: any;
  lifecycle_status: string;
  version: string;
  definition_hash: string;
  customer_tenant_id: null;
  created_at: string;
  updated_at: string;
}

export interface DevExportedArtifactRecord {
  export_id: string;
  project_id: string;
  developer_id: string;
  artifact_urn: string;
  artifact_type: string;
  version: string;
  content_sha256: string;
  dev_sig_value: string;
  manifest_payload: any;
  created_at: string;
}

export class DeveloperPlatformPersistenceService {
  private calculateHash(data: any): string {
    const raw = typeof data === 'string' ? data : JSON.stringify(data);
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  /**
   * 1. إنشاء مشروع مطور جديد
   */
  public async createProject(
    developerId: string,
    projectName: string,
    description?: string
  ): Promise<DevProjectRecord> {
    // تحقق من استحقاق المطور العام
    await EntitlementEnforcementBoundary.assertDeveloperEntitlement({
      developer_id: developerId,
      scope_key: 'AGENT_ENGINE',
      action_name: 'CREATE_DEV_PROJECT',
    });

    const projectId = `proj_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const supabase = getMCClient();

    const { data, error } = await supabase
      .from('dev_projects')
      .insert({
        project_id: projectId,
        developer_id: developerId,
        project_name: projectName,
        description: description || '',
        status: 'ACTIVE',
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`[DEV_PERSISTENCE] Failed to create project: ${error?.message || 'Unknown error'}`);
    }

    return data as DevProjectRecord;
  }

  /**
   * 2. حفظ / تحديث وكيل (Agent) في بيئة المطور مع التثبت الحارس للاستحقاق
   */
  public async saveAgent(
    developerId: string,
    projectId: string,
    payload: {
      agent_id?: string;
      agent_name: string;
      definition: any;
      version?: string;
      agent_role?: string;
      system_prompt?: string;
    }
  ): Promise<DevAgentRecord> {
    // إنفاذ قاسي لحق استخدام محرك الوكلاء AGENT_ENGINE
    await EntitlementEnforcementBoundary.assertDeveloperEntitlement({
      developer_id: developerId,
      scope_key: 'AGENT_ENGINE',
      action_name: 'SAVE_DEV_AGENT',
    });

    const hash = this.calculateHash(payload.definition);
    const version = payload.version || '1.0.0';
    const agentId = payload.agent_id || `agent_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const supabase = getMCClient();

    const record = {
      agent_id: agentId,
      project_id: projectId,
      developer_id: developerId,
      agent_name: payload.agent_name,
      agent_role: payload.agent_role || 'Autonomous Agent',
      system_prompt: payload.system_prompt || '',
      definition: payload.definition,
      version: version,
      definition_hash: hash,
      lifecycle_status: 'DRAFT',
      customer_tenant_id: null, // الحجز الدستوري الصارم
      updated_at: new Date().toISOString(),
    };

    let resultData: any;
    if (payload.agent_id) {
      const { data, error } = await supabase
        .from('dev_agents')
        .update(record)
        .eq('agent_id', payload.agent_id)
        .eq('developer_id', developerId)
        .select()
        .single();
      if (error) throw new Error(`[DEV_PERSISTENCE] Failed to update agent: ${error.message}`);
      resultData = data;
    } else {
      const { data, error } = await supabase
        .from('dev_agents')
        .insert(record)
        .select()
        .single();
      if (error) throw new Error(`[DEV_PERSISTENCE] Failed to insert agent: ${error.message}`);
      resultData = data;
    }

    return resultData as DevAgentRecord;
  }

  /**
   * 3. حفظ / تحديث مسار عمل (Workflow) في بيئة المطور
   */
  public async saveWorkflow(
    developerId: string,
    projectId: string,
    payload: {
      workflow_id?: string;
      workflow_name: string;
      definition: any;
      version?: string;
      description?: string;
    }
  ): Promise<DevWorkflowRecord> {
    // إنفاذ قاسي لحق استخدام محرك مسارات العمل WORKFLOW_ENGINE
    await EntitlementEnforcementBoundary.assertDeveloperEntitlement({
      developer_id: developerId,
      scope_key: 'WORKFLOW_ENGINE',
      action_name: 'SAVE_DEV_WORKFLOW',
    });

    const hash = this.calculateHash(payload.definition);
    const version = payload.version || '1.0.0';
    const workflowId = payload.workflow_id || `wf_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const supabase = getMCClient();

    const record = {
      workflow_id: workflowId,
      project_id: projectId,
      developer_id: developerId,
      workflow_name: payload.workflow_name,
      description: payload.description || '',
      nodes: payload.definition?.nodes || [],
      edges: payload.definition?.edges || [],
      lifecycle_status: 'DRAFT',
      version: version,
      definition_hash: hash,
      customer_tenant_id: null, // الحجز الدستوري الصارم
      updated_at: new Date().toISOString(),
    };

    let resultData: any;
    if (payload.workflow_id) {
      const { data, error } = await supabase
        .from('dev_workflows')
        .update(record)
        .eq('workflow_id', payload.workflow_id)
        .eq('developer_id', developerId)
        .select()
        .single();
      if (error) throw new Error(`[DEV_PERSISTENCE] Failed to update workflow: ${error.message}`);
      resultData = data;
    } else {
      const { data, error } = await supabase
        .from('dev_workflows')
        .insert(record)
        .select()
        .single();
      if (error) throw new Error(`[DEV_PERSISTENCE] Failed to insert workflow: ${error.message}`);
      resultData = data;
    }

    return resultData as DevWorkflowRecord;
  }

  /**
   * 4. حفظ / تحديث سرب ذكاء (Swarm) في بيئة المطور
   */
  public async saveSwarm(
    developerId: string,
    projectId: string,
    payload: {
      swarm_id?: string;
      swarm_name: string;
      definition: any;
      version?: string;
      topology_type?: string;
    }
  ): Promise<DevSwarmRecord> {
    // إنفاذ قاسي لحق استخدام محرك الأسراب SWARM_ENGINE
    await EntitlementEnforcementBoundary.assertDeveloperEntitlement({
      developer_id: developerId,
      scope_key: 'SWARM_ENGINE',
      action_name: 'SAVE_DEV_SWARM',
    });

    const hash = this.calculateHash(payload.definition);
    const version = payload.version || '1.0.0';
    const swarmId = payload.swarm_id || `swarm_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const supabase = getMCClient();

    let rawTopology = payload.topology_type || payload.definition?.strategy || 'HIERARCHIAL';
    rawTopology = rawTopology.toUpperCase();
    if (rawTopology === 'HIERARCHICAL') rawTopology = 'HIERARCHIAL';
    if (!['HIERARCHIAL', 'SEQUENTIAL', 'CONSENSUS_NETWORK', 'HUB_SPOKE'].includes(rawTopology)) {
      rawTopology = 'HIERARCHIAL';
    }

    const record = {
      swarm_id: swarmId,
      project_id: projectId,
      developer_id: developerId,
      swarm_name: payload.swarm_name,
      topology_type: rawTopology,
      agent_ids: payload.definition?.agents || [],
      governance_rules: payload.definition?.rules || {},
      lifecycle_status: 'DRAFT',
      version: version,
      definition_hash: hash,
      customer_tenant_id: null, // الحجز الدستوري الصارم
      updated_at: new Date().toISOString(),
    };

    let resultData: any;
    if (payload.swarm_id) {
      const { data, error } = await supabase
        .from('dev_swarms')
        .update(record)
        .eq('swarm_id', payload.swarm_id)
        .eq('developer_id', developerId)
        .select()
        .single();
      if (error) throw new Error(`[DEV_PERSISTENCE] Failed to update swarm: ${error.message}`);
      resultData = data;
    } else {
      const { data, error } = await supabase
        .from('dev_swarms')
        .insert(record)
        .select()
        .single();
      if (error) throw new Error(`[DEV_PERSISTENCE] Failed to insert swarm: ${error.message}`);
      resultData = data;
    }

    return resultData as DevSwarmRecord;
  }

  /**
   * 5. تصدير حزمة بناء معتمدة (Canonical Artifact Export)
   */
  public async exportCanonicalArtifact(
    developerId: string,
    projectId: string,
    payload: {
      name: string;
      artifact_type: string;
      manifest: any;
      artifact_version?: string;
    }
  ): Promise<DevExportedArtifactRecord> {
    // إنفاذ قاسي لحق التصدير EXPORT_ENGINE
    await EntitlementEnforcementBoundary.assertDeveloperEntitlement({
      developer_id: developerId,
      scope_key: 'EXPORT_ENGINE',
      action_name: 'EXPORT_DEV_ARTIFACT',
    });

    const exportId = `exp_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const artifactVersion = payload.artifact_version || '1.0.0';
    let artifactType = (payload.artifact_type || 'CAPABILITY_PACK').toUpperCase();
    if (!['AGENT', 'WORKFLOW', 'CONNECTOR', 'CAPABILITY_PACK'].includes(artifactType)) {
      artifactType = 'CAPABILITY_PACK';
    }

    const sha256Hash = this.calculateHash(payload.manifest);
    const artifactUrn = `urn:zoon:artifact:${developerId}:${payload.name.toLowerCase().replace(/[^a-z0-9]/gi, '-')}:${artifactVersion}:${crypto.randomUUID().slice(0, 8)}`;

    
    // التوقيع الرقمي السيادي للحزمة عبر Ed25519
    const keyPair = RealCryptoEngine.generateEd25519KeyPair();
    const sigRes = RealCryptoEngine.signEd25519(sha256Hash, keyPair.private_key_pem);
    const signature = sigRes.signatureHex;

    const supabase = getMCClient();
    const { data, error } = await supabase
      .from('dev_exported_artifacts')
      .insert({
        export_id: exportId,
        project_id: projectId,
        developer_id: developerId,
        artifact_urn: artifactUrn,
        artifact_type: artifactType,
        version: artifactVersion,
        content_sha256: sha256Hash,
        dev_sig_value: signature,
        manifest_payload: payload.manifest,
      })
      .select()
      .single();


    if (error || !data) {
      throw new Error(`[DEV_PERSISTENCE] Failed to export artifact: ${error?.message || 'Unknown error'}`);
    }

    return data as DevExportedArtifactRecord;
  }


  /**
   * جلب كافة المشاريع الخاصة بالمطور
   */
  public async getProjects(developerId: string): Promise<DevProjectRecord[]> {
    const supabase = getMCClient();
    const { data, error } = await supabase
      .from('dev_projects')
      .select('*')
      .eq('developer_id', developerId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(`[DEV_PERSISTENCE] Failed to fetch projects: ${error.message}`);
    return (data || []) as DevProjectRecord[];
  }

  /**
   * جلب وكلاء مشروع مطور معين
   */
  public async getAgentsByProject(projectId: string): Promise<DevAgentRecord[]> {
    const supabase = getMCClient();
    const { data, error } = await supabase
      .from('dev_agents')
      .select('*')
      .eq('project_id', projectId);

    if (error) throw new Error(`[DEV_PERSISTENCE] Failed to fetch agents: ${error.message}`);
    return (data || []) as DevAgentRecord[];
  }
}

export const developerPlatformPersistenceService = new DeveloperPlatformPersistenceService();

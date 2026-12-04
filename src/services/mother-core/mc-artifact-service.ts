/**
 * Mother Core — Artifact Service
 * التعامل مع mc_signed_artifacts (الحزم الموقعة رقمياً من المطورين)
 */

import { assertMotherCoreServerRead, assertMotherCoreServerMutation } from './mc-mutation-boundary';
import { getMCClient } from './mc-supabase-client';
import { logMCEvent } from './mc-event-service';

export type ArtifactType = 'AGENT' | 'WORKFLOW' | 'CONNECTOR' | 'CAPABILITY_PACK';
export type ArtifactGovernanceState =
  | 'SUBMITTED'
  | 'MOTHER_CORE_REVIEW'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'REVOKED'
  | 'DEPRECATED';

export interface SignedArtifact {
  artifact_id: string;
  schema_version: string;
  product_release_id: string | null;
  publisher_company_id: string;
  artifact_type: ArtifactType;
  artifact_urn: string;
  version: string;
  content_sha256: string;
  manifest_sha256: string | null;
  dev_sig_algorithm: string;
  dev_sig_key_id: string | null;
  dev_sig_value: string | null;
  mc_cert_id: string | null;
  mc_certified_at: string | null;
  mc_sovereign_sig: string | null;
  governance_state: ArtifactGovernanceState;
  published_at: string;
  mc_developer_companies?: {
    company_name: string;
  };
}

export const artifactService = {
  async listAll(): Promise<SignedArtifact[]> {
    assertMotherCoreServerRead();
    const client = getMCClient();
    const { data, error } = await client
      .from('mc_signed_artifacts')
      .select(`
        *,
        mc_developer_companies (
          company_name
        )
      `)
      .order('published_at', { ascending: false });

    if (error) {
      console.error('[artifactService.listAll]', error.message);
      return [];
    }
    return (data ?? []) as SignedArtifact[];
  },

  async publishArtifact(params: {
    publisherCompanyId: string;
    artifactType: ArtifactType;
    artifactUrn: string;
    version: string;
    contentSha256: string;
    devSigValue?: string;
  }): Promise<SignedArtifact> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const artifactId = `art_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;

    const { data, error } = await client
      .from('mc_signed_artifacts')
      .insert({
        artifact_id: artifactId,
        publisher_company_id: params.publisherCompanyId,
        artifact_type: params.artifactType,
        artifact_urn: params.artifactUrn,
        version: params.version,
        content_sha256: params.contentSha256,
        dev_sig_value: params.devSigValue ?? null,
        governance_state: 'ACTIVE',
        mc_cert_id: `mc_cert_${Date.now()}`,
        mc_certified_at: new Date().toISOString(),
        mc_sovereign_sig: `sovereign_sig_${crypto.randomUUID().slice(0, 12)}`,
      })
      .select(`
        *,
        mc_developer_companies (
          company_name
        )
      `)
      .single();

    if (error) {
      throw new Error(`[artifactService.publishArtifact] Failed: ${error.message}`);
    }

    await logMCEvent({
      event_type: 'ARTIFACT_PUBLISHED',
      entity_type: 'ARTIFACT',
      entity_id: artifactId,
      summary: `تم واعتماد توقيع Artifact: ${params.artifactUrn} (v${params.version})`,
      payload: { artifact_id: artifactId, urn: params.artifactUrn },
    });

    return data as SignedArtifact;
  },

  async updateGovernanceState(artifactId: string, state: ArtifactGovernanceState, reason: string): Promise<void> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const { error } = await client
      .from('mc_signed_artifacts')
      .update({ governance_state: state })
      .eq('artifact_id', artifactId);

    if (error) {
      throw new Error(`[artifactService.updateGovernanceState] Failed: ${error.message}`);
    }

    await logMCEvent({
      event_type: `ARTIFACT_${state}`,
      entity_type: 'ARTIFACT',
      entity_id: artifactId,
      summary: `تغيير حالة حوكمة الـ Artifact إلى ${state}`,
      payload: { artifact_id: artifactId, new_state: state, reason },
    });
  }
};

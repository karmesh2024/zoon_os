/**
 * Mother Core — Release Service
 * التعامل مع mc_product_releases (الإصدارات الرسمية للمنظومة)
 */

import { assertMotherCoreServerRead, assertMotherCoreServerMutation } from './mc-mutation-boundary';
import { getMCClient } from './mc-supabase-client';
import { logMCEvent } from './mc-event-service';

export type ReleaseType = 'STABLE' | 'BETA' | 'LTS';
export type ReleaseGovernanceState = 'DRAFT' | 'VALIDATED' | 'ACTIVE' | 'DEPRECATED' | 'REVOKED';

export interface ProductRelease {
  release_id: string;
  version: string;
  release_type: ReleaseType;
  release_notes: string;
  is_current_lts: boolean;
  governance_state: ReleaseGovernanceState;
  released_at: string;
  released_by: string;
}

export const releaseService = {
  async listAll(): Promise<ProductRelease[]> {
    assertMotherCoreServerRead();
    const client = getMCClient();
    const { data, error } = await client
      .from('mc_product_releases')
      .select('*')
      .order('released_at', { ascending: false });

    if (error) {
      console.error('[releaseService.listAll]', error.message);
      return [];
    }
    return (data ?? []) as ProductRelease[];
  },

  async createRelease(params: {
    version: string;
    releaseType: ReleaseType;
    releaseNotes: string;
    isCurrentLts?: boolean;
  }): Promise<ProductRelease> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const releaseId = `rel_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;

    const { data, error } = await client
      .from('mc_product_releases')
      .insert({
        release_id: releaseId,
        version: params.version,
        release_type: params.releaseType,
        release_notes: params.releaseNotes,
        is_current_lts: params.isCurrentLts ?? false,
        governance_state: 'ACTIVE',
      })
      .select()
      .single();

    if (error) {
      throw new Error(`[releaseService.createRelease] Failed: ${error.message}`);
    }

    await logMCEvent({
      event_type: 'RELEASE_CREATED',
      entity_type: 'RELEASE',
      entity_id: releaseId,
      summary: `تم إنشاء الإصدار ${params.version} (${params.releaseType})`,
      payload: { release_id: releaseId, version: params.version },
    });

    return data as ProductRelease;
  },

  async updateGovernanceState(releaseId: string, state: ReleaseGovernanceState, reason: string): Promise<void> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const { error } = await client
      .from('mc_product_releases')
      .update({ governance_state: state })
      .eq('release_id', releaseId);

    if (error) {
      throw new Error(`[releaseService.updateGovernanceState] Failed: ${error.message}`);
    }

    await logMCEvent({
      event_type: `RELEASE_${state}`,
      entity_type: 'RELEASE',
      entity_id: releaseId,
      summary: `تغيير حالة حوكمة الإصدار إلى ${state}`,
      payload: { release_id: releaseId, new_state: state, reason },
    });
  }
};

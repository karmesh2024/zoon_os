/**
 * Mother Core — Revocation & Kill Switch Service
 * السجل المركزي لتعطيل وسحب التراخيص والمكونات وعقد التشغيل (CRL / Kill Switches)
 */

import { assertMotherCoreServerRead, assertMotherCoreServerMutation } from './mc-mutation-boundary';
import { getMCClient } from './mc-supabase-client';
import { logMCEvent } from './mc-event-service';

export type RevocationLevel =
  | 'GLOBAL_STOP'
  | 'DEVELOPER_DISABLE'
  | 'PRODUCT_DISABLE'
  | 'ARTIFACT_DISABLE'
  | 'CUSTOMER_DEPLOYMENT_DISABLE'
  | 'CONNECTION_DISABLE'
  | 'CAPABILITY_DISABLE'
  | 'MODEL_PROVIDER_DISABLE'
  | 'TENANT_DISABLE';

export interface RevocationRecord {
  revocation_id: string;
  level: RevocationLevel;
  target_id: string;
  target_type: string;
  reason: string;
  actor_id: string;
  actor_signature: string | null;
  is_active: boolean;
  revoked_at: string;
}

export const revocationService = {
  async listActive(): Promise<RevocationRecord[]> {
    assertMotherCoreServerRead();
    const client = getMCClient();
    const { data, error } = await client
      .from('mc_revocations')
      .select('*')
      .order('revoked_at', { ascending: false });

    if (error) {
      console.error('[revocationService.listActive]', error.message);
      return [];
    }
    return (data ?? []) as RevocationRecord[];
  },

  async triggerKillSwitch(params: {
    level: RevocationLevel;
    targetId: string;
    targetType: string;
    reason: string;
    actorId?: string;
  }): Promise<RevocationRecord> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const revocationId = `rev_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;

    const { data, error } = await client
      .from('mc_revocations')
      .insert({
        revocation_id: revocationId,
        level: params.level,
        target_id: params.targetId,
        target_type: params.targetType,
        reason: params.reason,
        actor_id: params.actorId ?? 'MOTHER_CORE_ADMIN',
        actor_signature: `sig_kill_${crypto.randomUUID().slice(0, 16)}`,
        is_active: true,
      })
      .select()
      .single();

    if (error) throw new Error(`[revocationService.triggerKillSwitch] Failed: ${error.message}`);

    await logMCEvent({
      event_type: 'KILL_SWITCH_ACTIVATED',
      entity_type: 'KILL_SWITCH',
      entity_id: revocationId,
      actor_id: params.actorId ?? 'MOTHER_CORE_ADMIN',
      summary: `تفعيل زر التعطيل الفوري (${params.level}) للهدف: ${params.targetId}`,
      payload: { revocation_id: revocationId, level: params.level, reason: params.reason },
    });

    return data as RevocationRecord;
  },

  async deactivateKillSwitch(revocationId: string, actorId?: string): Promise<void> {
    assertMotherCoreServerMutation();
    const client = getMCClient();
    const { error } = await client
      .from('mc_revocations')
      .update({ is_active: false })
      .eq('revocation_id', revocationId);

    if (error) throw new Error(`[revocationService.deactivateKillSwitch] Failed: ${error.message}`);

    await logMCEvent({
      event_type: 'KILL_SWITCH_DEACTIVATED',
      entity_type: 'KILL_SWITCH',
      entity_id: revocationId,
      actor_id: actorId ?? 'MOTHER_CORE_ADMIN',
      summary: `إلغاء تفعيل زر التعطيل ${revocationId}`,
      payload: { revocation_id: revocationId },
    });
  }
};

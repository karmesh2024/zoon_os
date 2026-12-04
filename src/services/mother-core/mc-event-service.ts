/**
 * Mother Core — Event Timeline Service
 * كل حدث في المنظومة يُسجَّل هنا بشكل لا رجعة فيه
 * Append-only — لا يوجد UPDATE أو DELETE
 */

import { assertMotherCoreServerMutation, assertMotherCoreServerRead } from './mc-mutation-boundary';
import { getMCClient } from './mc-supabase-client';

export type MCEntityType =
  | 'DEVELOPER'
  | 'LICENSE'
  | 'ARTIFACT'
  | 'DEPLOYMENT'
  | 'BUSINESS_NEED'
  | 'CONNECTION'
  | 'ENTITLEMENT'
  | 'RUNTIME_TICKET'
  | 'KILL_SWITCH'
  | 'SETTLEMENT'
  | 'RELEASE';

export interface MCEvent {
  event_id?: string;
  event_type: string;
  entity_type: MCEntityType;
  entity_id: string;
  actor_id?: string;
  summary: string;
  payload?: Record<string, unknown>;
  audit_hash?: string;
  created_at?: string;
}

/**
 * يسجل حدثاً جديداً في سجل الأحداث غير القابل للتعديل
 */
export async function logMCEvent(event: Omit<MCEvent, 'event_id' | 'created_at'>): Promise<void> {
  assertMotherCoreServerMutation();
  const client = getMCClient();
  const { error } = await client
    .from('mc_event_timeline')
    .insert({
      event_type: event.event_type,
      entity_type: event.entity_type,
      entity_id: event.entity_id,
      actor_id: event.actor_id ?? 'MOTHER_CORE_ADMIN',
      summary: event.summary,
      payload: event.payload ?? null,
      audit_hash: event.audit_hash ?? null,
    });

  if (error) {
    // لا نوقف العملية إذا فشل تسجيل الحدث — نسجل فقط في console
    console.error('[MC EventService] Failed to log event:', error.message, event);
  }
}

/**
 * يجلب آخر N حدث من Timeline مرتبة بالأحدث أولاً
 */
export async function getMCTimeline(
  limit = 50,
  entityType?: MCEntityType,
  entityId?: string
): Promise<MCEvent[]> {
  assertMotherCoreServerRead();
  const client = getMCClient();

  let query = client
    .from('mc_event_timeline')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (entityType) query = query.eq('entity_type', entityType);
  if (entityId)   query = query.eq('entity_id', entityId);

  const { data, error } = await query;
  if (error) {
    console.error('[MC EventService] Failed to fetch timeline:', error.message);
    return [];
  }
  return data as MCEvent[];
}

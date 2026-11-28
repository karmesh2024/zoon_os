// @ts-nocheck
import { createClient } from '@supabase/supabase-js';

// لا نُصدّر الـ client الخام
const rawServiceClient = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);

// قائمة بيضاء للدوال RPC التي تقبل p_user_id
const RPC_ALLOWLIST = new Set(['traverse_kg_multihop']);

/**
 * getScopedClient: حقن صريح لكل عملية (select/insert/update/delete)، لا عبر اعتراض then.
 */
export function getScopedClient(userId: string) {
  if (!userId || userId.length < 10) {
    throw new Error('[Security] userId missing or invalid');
  }

  return {
    from: (table: string) => {
      const query = rawServiceClient.from(table);

      return {
        // ── القراءة (SELECT) ─────────────────────────────────────────
        select: (...columns: string[]) => {
          return query.select(...columns).eq('user_id', userId);
        },

        // ── الكتابة (INSERT) — نضمن user_id في كل صف مُدرَج ───────────
        insert: (values: any[] | any, options?: { count?: 'exact' | 'planned' | 'estimated' }) => {
          const valuesWithUserId = Array.isArray(values)
            ? values.map(v => ({ ...v, user_id: userId }))
            : { ...values, user_id: userId };
          return query.insert(valuesWithUserId, options);
        },

        // ── الإدراج والتحديث (UPSERT) ────────────────────────────────
        upsert: (values: any[] | any, options?: { onConflict?: string; ignoreDuplicates?: boolean; count?: 'exact' | 'planned' | 'estimated' }) => {
          const valuesWithUserId = Array.isArray(values)
            ? values.map(v => ({ ...v, user_id: userId }))
            : { ...values, user_id: userId };
          return query.upsert(valuesWithUserId, options);
        },

        // ── التحديث (UPDATE) ─────────────────────────────────────────
        update: (values: any, options?: { count?: 'exact' | 'planned' | 'estimated' }) => {
          return query.update(values, options).eq('user_id', userId);
        },

        // ── الحذف (DELETE) ───────────────────────────────────────────
        delete: () => {
          return query.delete().eq('user_id', userId);
        },
      };
    },

    rpc: (fn: string, params: any) => {
      if (!RPC_ALLOWLIST.has(fn)) {
        throw new Error(
          `[Security] RPC "${fn}" غير مُدرَج في RPC_ALLOWLIST — ` +
          `أضفه صراحةً إذا كان يحتاج عزل user_id، أو استخدم rawServiceClient مباشرة إن كان لا يحتاجه`
        );
      }
      return rawServiceClient.rpc(fn, { ...params, p_user_id: userId });
    },
  };
}

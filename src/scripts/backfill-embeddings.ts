/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Knowledge Vault Embedding Backfill Script
 * 📁 src/scripts/backfill-embeddings.ts
 * ═══════════════════════════════════════════════════════════════
 */

import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import { generateEmbedding, embeddingToPostgres } from '@/core/memory/embeddings';

// 1. تحميل متغيرات البيئة قبل تشغيل أي عميل
function loadEnvLocal() {
  try {
    const envPath = path.resolve(process.cwd(), '.env.local');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      content.split('\n').forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx > 0) {
          const key = trimmed.slice(0, eqIdx).trim();
          let val = trimmed.slice(eqIdx + 1).trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }
          if (!process.env[key]) {
            process.env[key] = val;
          }
        }
      });
    }
  } catch (err) {
    console.warn('[Backfill] Could not load .env.local:', err);
  }
}

export async function runKnowledgeBackfill() {
  loadEnvLocal();
  console.log('[Backfill] 🚀 بدء ترحيل وإعادة تضمين البيانات القديمة في knowledge_vault...');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    console.error('[Backfill] ❌ لم يتم العثور على NEXT_PUBLIC_SUPABASE_URL أو SUPABASE_SERVICE_ROLE_KEY');
    return { totalInserted: 0, totalFailed: 0 };
  }

  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let totalInserted = 0;
  let totalFailed = 0;

  // 1. ترحيل المستندات المرفوعة من zoon_agent_knowledge_sources
  try {
    const { data: sources, error: srcErr } = await db
      .from('zoon_agent_knowledge_sources')
      .select('id, agent_id, label, description, source_type')
      .eq('is_active', true);

    if (srcErr) {
      console.warn('[Backfill] Notice: zoon_agent_knowledge_sources query notice:', srcErr.message);
    } else if (sources && sources.length > 0) {
      console.log(`[Backfill] 📑 تم العثور على ${sources.length} مصدر معرفي قديم...`);

      for (const src of sources) {
        const textContent = src.description || src.label;
        if (!textContent || textContent.trim().length < 5) continue;

        try {
          const embedding = await generateEmbedding(textContent.trim(), 'RETRIEVAL_DOCUMENT');
          const pgVectorStr = embeddingToPostgres(embedding);

          const payload = {
            layer: 'role',
            role_key: src.agent_id || 'general',
            title: src.label || 'مستند معرفي',
            content: textContent.trim(),
            file_type: src.source_type || 'md',
            embedding: pgVectorStr,
            chunk_index: 0,
            chunk_total: 1,
            version: 1,
            is_active: true,
            conflict_status: 'clean',
            created_by: 'backfill_script',
          };

          const { error: insErr } = await db.from('knowledge_vault').insert(payload);

          if (insErr) {
            console.error(`[Backfill] ❌ فشل إدراج المستند (${src.label}):`, insErr.message);
            totalFailed++;
          } else {
            totalInserted++;
            console.log(`[Backfill] ✅ تم ترحيل وتضمين: ${src.label}`);
          }
        } catch (err: any) {
          console.error(`[Backfill] ❌ خطأ توليد Embedding للمستند (${src.label}):`, err?.message);
          totalFailed++;
        }
      }
    }
  } catch (err: any) {
    console.warn('[Backfill] Exception during knowledge sources backfill:', err?.message);
  }

  // 2. ترحيل SOPs والتوجيهات من agent_metadata_catalog
  try {
    const { data: catalog, error: catErr } = await db
      .from('agent_metadata_catalog')
      .select('agent_key, display_name, sop, description')
      .eq('is_active', true);

    if (!catErr && catalog && catalog.length > 0) {
      console.log(`[Backfill] 🤖 تم العثور على ${catalog.length} وكيل بـ agent_metadata_catalog...`);

      for (const agent of catalog) {
        const sopText = agent.sop || agent.description;
        if (!sopText || sopText.trim().length < 10) continue;

        try {
          const embedding = await generateEmbedding(sopText.trim(), 'RETRIEVAL_DOCUMENT');
          const pgVectorStr = embeddingToPostgres(embedding);

          const payload = {
            layer: 'role',
            role_key: agent.agent_key,
            title: `SOP — ${agent.display_name}`,
            content: sopText.trim(),
            file_type: 'md',
            embedding: pgVectorStr,
            chunk_index: 0,
            chunk_total: 1,
            version: 1,
            is_active: true,
            conflict_status: 'clean',
            created_by: 'backfill_script',
          };

          const { error: insErr } = await db.from('knowledge_vault').insert(payload);

          if (insErr) {
            console.error(`[Backfill] ❌ فشل إدراج SOP للوكيل (${agent.agent_key}):`, insErr.message);
            totalFailed++;
          } else {
            totalInserted++;
            console.log(`[Backfill] ✅ تم ترحيل وتضمين SOP للوكيل: ${agent.agent_key}`);
          }
        } catch (err: any) {
          console.error(`[Backfill] ❌ خطأ توليد Embedding لـ SOP الوكيل (${agent.agent_key}):`, err?.message);
          totalFailed++;
        }
      }
    }
  } catch (err: any) {
    console.warn('[Backfill] Exception during catalog backfill:', err?.message);
  }

  console.log(`[Backfill] 🏁 مكتمل! تم ترحيل ${totalInserted} عنصر بنجاح، وفشل ${totalFailed} عنصر.`);
  return { totalInserted, totalFailed };
}

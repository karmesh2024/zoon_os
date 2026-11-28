// @ts-nocheck
'use server'

import { createClient } from '@supabase/supabase-js';
import { generateEmbedding } from '../memory/embeddings';

// تهيئة عميل Supabase بـ Service Role للصلاحيات الكاملة في الخادم
const supabase = createClient(
  process.env.ZOON_SUPABASE_URL!,
  process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY!
);

/**
 * Server Action لتسجيل ومزامنة المهارات دلالياً بأمان من جهة الخادم
 */
export async function syncSkillAction(skill: {
  id?: string;
  name: string;
  description: string;
  category: string;
  code_content: string;
  parameters?: any;
  type?: string;
  icon?: string;
  is_active?: boolean;
}) {
  try {
    console.log(`📡 [Server Action] Syncing skill via Supabase: ${skill.name}`);

    // 1. توليد الـ Embedding في بيئة الخادم الآمنة
    const semanticText = `${skill.name}: ${skill.description}\n${skill.code_content}`;
    const embedding = await generateEmbedding(semanticText);

    if (!embedding) {
      throw new Error('فشل توليد البصمة الدلالية (Embedding)');
    }

    // 2. تحديث أو إدراج المهارة في قاعدة البيانات (Supabase Upsert)
    const { data, error } = await supabase
      .from('zoon_skills')
      .upsert({
        name: skill.name,
        description: skill.description,
        category: skill.category,
        code_content: skill.code_content,
        parameters: skill.parameters || {},
        type: skill.type || 'function',
        icon: skill.icon || 'Zap',
        is_active: skill.is_active ?? true,
        embedding: embedding,
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'name'
      })
      .select()
      .single();

    if (error) throw error;

    console.log(`✅ [Server Action] Skill synced successfully: ${skill.name}`);
    return { success: true, data };
  } catch (error: any) {
    console.error('❌ [Server Action] Sync failed:', error.message);
    return { success: false, error: error.message };
  }
}

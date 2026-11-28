// @ts-nocheck
import { createClient } from '../../../lib/supabase/client';
import { generateEmbedding } from '../memory/embeddings';

/**
 * خدمة محرك المهارات الدلالي (Semantic Skills Engine)
 * مسؤولة عن ربط طلبات المستخدم بالمهارات المناسبة عبر البحث الدلالي.
 */
export class SkillsService {
  private static supabase = createClient();

  /**
   * البحث عن مهارة مناسبة باستخدام البحث الدلالي
   */
  static async findRelevantSkill(query: string, category: string = 'all'): Promise<any[]> {
    try {
      // نستخدم نفس الدالة التي تنجح في بقية أجزاء النظام (Local + Cloud Fallback)
      const embedding = await generateEmbedding(query);
      
      if (!embedding) {
         console.warn('⚠️ [SkillsService] No embedding generated.');
         return [];
      }
      
      const { data, error } = await this.supabase.rpc('match_zoon_skills', {
        query_embedding: embedding,
        match_threshold: 0.7, // عتبة التشابه (70%)
        match_count: 5,       // جلب أفضل 5 مهارات
        filter_category: category
      });

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('❌ [SkillsService] Skill lookup failed:', error);
      return [];
    }
  }

  /**
   * تسجيل مهارة جديدة وتوليد الـ Embedding الخاص بها تلقائياً
   */
  static async registerSkill(skill: {
    name: string;
    description: string;
    category: string;
    code_content: string;
    parameters?: any[];
  }) {
    try {
      const embedding = await generateEmbedding(`${skill.name}: ${skill.description}`);
      
      const { data, error } = await this.supabase
        .from('zoon_skills')
        .upsert({
          ...skill,
          embedding
        })
        .select()
        .single();

      if (error) throw error;
      console.log(`✅ [SkillsService] Skill registered: ${skill.name}`);
      return data;
    } catch (error) {
      console.error('❌ [SkillsService] Skill registration failed:', error);
      throw error;
    }
  }
}

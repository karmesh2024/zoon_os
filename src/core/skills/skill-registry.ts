/**
 * Zoon OS Skill Registry v3.1.4 — 100% DB SSOT (NO SILENT FALLBACK)
 * File Path: src/core/skills/skill-registry.ts
 *
 * Reads active skills exclusively from Supabase DB `ai_skills` table.
 * If a skill is inactive (is_active = false) or missing in DB, returns null/throws SKILL_UNAVAILABLE.
 * Strictly ZERO silent fallbacks to local .skill.md files.
 */

import { supabaseAdmin, supabase } from '@/lib/supabase';

export interface SkillMetadata {
  id?: string;
  name: string;
  displayName: string;
  category: string;
  sop: string;
  tools: string[];
  isActive: boolean;
}

export class SkillRegistry {

  private static getClient() {
    return supabaseAdmin || supabase;
  }

  /**
   * Fetch all active skills from Supabase DB (ai_skills table)
   */
  static async getAllSkills(): Promise<SkillMetadata[]> {
    try {
      const client = this.getClient();
      if (!client) {
        console.warn('[SkillRegistry] ⚠️ Supabase client unavailable');
        return [];
      }

      const { data, error } = await (client as any)
        .from('ai_skills')
        .select('*, ai_skill_functions(name)')
        .eq('is_active', true);

      if (error) {
        console.error('[SkillRegistry] ❌ Error fetching skills from DB:', error.message);
        return [];
      }

      return (data || []).map((s: any) => ({
        id: s.id,
        name: s.name,
        displayName: s.name,
        category: s.category || 'general',
        sop: s.description || '',
        tools: (s.ai_skill_functions || []).map((f: any) => f.name),
        isActive: s.is_active ?? true,
      }));
    } catch (err: any) {
      console.error('[SkillRegistry] ❌ Unexpected error in getAllSkills:', err.message);
      return [];
    }
  }

  /**
   * Fetch a specific skill by name from Supabase DB (ai_skills table)
   * 100% DB SSOT — If inactive or missing in DB, returns null (NO .skill.md fallback)
   */
  static async getSkill(name: string): Promise<SkillMetadata | null> {
    try {
      const client = this.getClient();
      if (!client) return null;

      const { data: skill, error } = await (client as any)
        .from('ai_skills')
        .select('*, ai_skill_functions(name)')
        .eq('name', name)
        .single();

      if (error || !skill) {
        console.log(`[SkillRegistry] ℹ️ Skill '${name}' not found in DB`);
        return null;
      }

      // Strict Active Check — Inactive skills are treated as unavailable
      if (!skill.is_active) {
        console.warn(`[SkillRegistry] ⛔ Skill '${name}' is DISABLED (is_active = false) in DB`);
        return null;
      }

      return {
        id: skill.id,
        name: skill.name,
        displayName: skill.name,
        category: skill.category || 'general',
        sop: skill.description || '',
        tools: (skill.ai_skill_functions || []).map((f: any) => f.name),
        isActive: skill.is_active,
      };
    } catch (err: any) {
      console.error(`[SkillRegistry] ❌ Error fetching skill '${name}':`, err.message);
      return null;
    }
  }
}

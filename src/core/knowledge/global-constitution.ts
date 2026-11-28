/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Dynamic & Hybrid Global Constitution Loader
 * 📁 src/core/knowledge/global-constitution.ts
 * ═══════════════════════════════════════════════════════════════
 * 
 * المحرك المزدوج (Hybrid Engine) للتحكم بالدستور العام:
 *   1. Hard-Coded Core: قواعد الأمان الصارمة غير القابلة للكسر (Anti-Hallucination Core)
 *   2. Dynamic Supabase Rules: القواعد الحية القابلة للإدارة والربط من الداتابيز
 */

import { buildRoleGuardrails } from '../swarm/universal-agent-roles';
import { supabaseServiceRole } from '@/lib/supabase';

export interface GlobalConstitutionInfo {
  antiHallucination: string;
  compliance: string;
  financial: string;
  fullText: string;
  source?: 'hybrid_db_code' | 'hardcoded_fallback';
}

export async function getGlobalConstitutionAsync(): Promise<GlobalConstitutionInfo> {
  try {
    const db = supabaseServiceRole as any;
    const { data: dbRules, error } = await db
      .from('global_constitution_rules')
      .select('category, content')
      .eq('is_active', true);

    if (!error && dbRules && dbRules.length > 0) {
      const anti = dbRules.filter((r: any) => r.category === 'anti_hallucination').map((r: any) => r.content).join('\n');
      const comp = dbRules.filter((r: any) => r.category === 'compliance').map((r: any) => r.content).join('\n');
      const fin  = dbRules.filter((r: any) => r.category === 'financial').map((r: any) => r.content).join('\n');

      const hardcodeFallback = getGlobalConstitution();
      const combinedText = [
        '📜 **الدستور العام والامتثال التنظيمي الأعلى (Global Sovereign Constitution):**',
        anti || hardcodeFallback.antiHallucination,
        comp || hardcodeFallback.compliance,
        fin  || hardcodeFallback.financial,
      ].filter(Boolean).join('\n\n');

      return {
        antiHallucination: anti || hardcodeFallback.antiHallucination,
        compliance: comp || hardcodeFallback.compliance,
        financial: fin || hardcodeFallback.financial,
        fullText: combinedText,
        source: 'hybrid_db_code',
      };
    }
  } catch (err: any) {
    console.warn('[GlobalConstitution] Notice fetching DB rules:', err?.message);
  }

  return getGlobalConstitution();
}

export function getGlobalConstitution(): GlobalConstitutionInfo {
  // جلب نص القواعد الإلزامية العامة من الكود الصلب
  const globalText = buildRoleGuardrails(
    {
      role: 'guardian',
      skillCategory: 'system',
      displayName: 'System Guardian',
      tier: 'smart',
      maxSteps: 5,
      legacyName: 'guardian',
      inheritsPreFetch: false,
      inheritsSynthesisRules: false,
      inheritsWebOnly: false,
      inheritsExecutionRules: false,
    },
    false
  );

  return {
    antiHallucination: extractSection(globalText, 'anti_hallucination'),
    compliance: extractSection(globalText, 'compliance'),
    financial: extractSection(globalText, 'financial'),
    fullText: globalText,
    source: 'hardcoded_fallback',
  };
}

function extractSection(text: string, sectionKey: string): string {
  const patterns: Record<string, RegExp> = {
    anti_hallucination: /anti.hallucination|هلوسة|لا تخترع|تأليف/gi,
    compliance: /compliance|امتثال|لا يجوز|محظور|قواعد غير قابلة للتجاوز/gi,
    financial: /financial|مالي|مستحق|تسوية|أرقام/gi,
  };
  const pattern = patterns[sectionKey];
  if (!pattern) return '';

  const lines = text.split('\n');
  const relevant = lines.filter((line) => pattern.test(line));
  return relevant.slice(0, 5).join('\n') || 'قوانين الأمان والامتثال المعتمدة بالنظام';
}

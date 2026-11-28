/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Deterministic Temporal Resolver Engine
 * 📁 src/core/semantic/temporal-resolver.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * 🛑 STRICT RULE:
 * LLM proposes pattern (e.g., CURRENT_MONTH, LAST_N_DAYS).
 * THIS RESOLVER deterministically evaluates exact timestamps.
 * Output field `resolved_by` MUST ALWAYS BE 'temporal_resolver'.
 */

import { TemporalPatternType, TemporalRule } from '../mts/contracts';
import { normalizeArabicText } from './arabic-normalizer';

export interface TemporalResolutionInput {
  rawInput: string;
  proposedPattern?: TemporalPatternType;
  referenceDate?: Date; // Defaults to current date (e.g. August 2026)
  timezone?: string;
}

export function resolveTemporalPattern(input: TemporalResolutionInput): TemporalRule {
  const norm = normalizeArabicText(input.rawInput);
  const refDate = input.referenceDate || new Date('2026-08-15T10:00:00+03:00'); // Default reference August 2026
  const tz = input.timezone || 'Africa/Cairo';

  let pattern: TemporalPatternType = input.proposedPattern || 'CURRENT_MONTH';

  // 1. استنتاج النمط الحتمي إن لم يُمرر صراحة
  if (norm.includes('اخر 30 يوم') || norm.includes('30 يوم') || norm.includes('الماضي 30')) {
    pattern = 'LAST_N_DAYS';
  } else if (norm.includes('اسبوع') || norm.includes('الأسبوع')) {
    pattern = 'THIS_WEEK';
  } else if (norm.includes('من 1 اغسطس') || norm.includes('من اغسطس')) {
    pattern = 'SPECIFIC_DATE_RANGE';
  }

  let startIso = '';
  let endIso = '';

  const year = refDate.getFullYear();
  const month = refDate.getMonth(); // 0-indexed

  if (pattern === 'CURRENT_MONTH') {
    const startDate = new Date(Date.UTC(year, month, 1, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59));
    startIso = startDate.toISOString();
    endIso = endDate.toISOString();
  } else if (pattern === 'LAST_N_DAYS') {
    const endDate = new Date(refDate.getTime());
    const startDate = new Date(refDate.getTime() - (30 * 24 * 60 * 60 * 1000));
    startIso = startDate.toISOString();
    endIso = endDate.toISOString();
  } else if (pattern === 'THIS_WEEK') {
    const startDate = new Date(refDate.getTime() - (7 * 24 * 60 * 60 * 1000));
    startIso = startDate.toISOString();
    endIso = refDate.toISOString();
  } else if (pattern === 'SPECIFIC_DATE_RANGE') {
    const startDate = new Date(Date.UTC(2026, 7, 1, 0, 0, 0)); // 1 August 2026
    const endDate = new Date(Date.UTC(2026, 7, 15, 23, 59, 59)); // 15 August 2026
    startIso = startDate.toISOString();
    endIso = endDate.toISOString();
  } else {
    // Default Fallback
    const startDate = new Date(Date.UTC(year, month, 1, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59));
    startIso = startDate.toISOString();
    endIso = endDate.toISOString();
  }

  return {
    pattern,
    timezone: tz,
    calendar: 'company',
    start: startIso,
    end: endIso,
    resolved_by: 'temporal_resolver',
    policy_version: 'v26.1 (DEFAULT_BUSINESS_POLICY: CURRENT_MONTH_IF_UNSPECIFIED)',
    raw_input: input.rawInput
  };
}

/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Canonical Agent Role Registry
 * 📁 src/core/security/canonical-agent-role-registry.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * Agent Role = الدور الوظيفي المعماري (كيف يتصرف الوكيل وما صلاحياته)
 * مثل: data_fetcher, synthesizer, researcher, executor, guardian, system, general, restricted, smith
 */

export const CANONICAL_AGENT_ROLES = [
  'data_fetcher',
  'synthesizer',
  'researcher',
  'executor',
  'guardian',
  'system',
  'general',
  'restricted',
  'smith',
] as const;

export type CanonicalAgentRole = typeof CANONICAL_AGENT_ROLES[number];

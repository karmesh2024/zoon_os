/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Session Memory Store
 * 📁 src/core/question/session-memory.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * Stores in-memory session answers for runtime query resolution.
 */

const sessionMemoryStore = new Map<string, Map<string, string>>();

export function getSessionMemory(sessionId: string): Map<string, string> {
  if (!sessionMemoryStore.has(sessionId)) {
    sessionMemoryStore.set(sessionId, new Map<string, string>());
  }
  return sessionMemoryStore.get(sessionId)!;
}

export function saveToSessionMemory(sessionId: string, conceptOrQuestionId: string, answer: string): void {
  const mem = getSessionMemory(sessionId);
  mem.set(conceptOrQuestionId, answer);
}

export function clearSessionMemory(sessionId: string): void {
  sessionMemoryStore.delete(sessionId);
}

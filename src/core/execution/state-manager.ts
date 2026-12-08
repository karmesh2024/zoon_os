// @ts-nocheck
/**
 * Zoon OS State Manager v1.0
 * مسؤول عن حفظ واسترجاع حالة السرب من قاعدة البيانات
 */

import { ZoonState, AgentType } from '../types/state';

// Legacy state persistence is intentionally disabled until a scoped,
// server-derived ExecutionContext repository replaces this global service-role client.
// Never restore direct service-role reads based only on caller-supplied session/user IDs.
const supabase: null = null;

export class StateManager {
  /**
   * حفظ الحالة الحالية في Supabase
   */
  static async saveState(state: ZoonState): Promise<{ success: boolean; error?: any }> {
    throw new Error('ZOON_STATE_WRITE_AUTHORITY_REQUIRED');
    try {
      const { error } = await supabase
        .from('zoon_states')
        .upsert({
          session_id: state.sessionId,
          user_id: state.userId,
          team_id: state.teamId,
          active_agent: state.activeAgent,
          state_json: state,
          is_completed: !!state.completedAt,
          updated_at: new Date().toISOString()
        }, {
          onConflict: 'session_id'
        });

      if (error) throw error;
      return { success: true };
    } catch (err) {
      console.error('[StateManager] Failed to save state:', err);
      return { success: false, error: err };
    }
  }

  /**
   * استرجاع حالة سابقة بناءً على معرف الجلسة
   */
  static async loadState(sessionId: string): Promise<ZoonState | null> {
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('zoon_states')
        .select('state_json')
        .eq('session_id', sessionId)
        .single();

      if (error || !data) return null;
      return data.state_json as ZoonState;
    } catch (err) {
      console.error('[StateManager] Failed to load state:', err);
      return null;
    }
  }

  /**
   * استرجاع آخر جلسة نشطة للمستخدم لتقديم سياق مستمر
   */
  static async getLatestSession(userId: string): Promise<ZoonState | null> {
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('zoon_states')
        .select('state_json')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data) return null;
      return data.state_json as ZoonState;
    } catch (err) {
      console.error('[StateManager] Failed to get latest session:', err);
      return null;
    }
  }

  /**
   * تسجيل ملخص نهائي للجلسة في جدول zoon_sessions
   */
  static async finalizeSession(state: ZoonState, summary: string): Promise<void> {
    throw new Error('ZOON_STATE_WRITE_AUTHORITY_REQUIRED');
    try {
      const startTime = state.startedAt ? new Date(state.startedAt).getTime() : Date.now();
      const endTime = state.completedAt ? new Date(state.completedAt).getTime() : Date.now();

      const { error } = await supabase
        .from('zoon_sessions')
        .upsert({
          session_id: state.sessionId,
          user_id: state.userId,
          intent: state.intent,
          summary: summary,
          total_duration_ms: endTime - startTime,
          agent_count: Object.keys(state.agentOutputs).length,
          had_conflicts: state.trace.some(t => t.agent === 'conflict_resolver'),
          was_approved: state.isApproved || !state.pendingApproval,
          created_at: state.startedAt
        }, {
          onConflict: 'session_id'
        });

      if (error) throw error;
    } catch (err) {
      console.error('[StateManager] Failed to finalize session:', err);
    }
  }

  /**
   * تهيئة حالة جديدة لجلسة جديدة
   */
  static createInitialState(userId: string, teamId: string | null, sessionId: string, userInput: string): ZoonState {
    return {
      userId,
      teamId,
      sessionId,
      userInput,
      intent: 'unknown',
      intentConfidence: 0,
      activeAgent: 'orchestrator',
      agentOutputs: {},
      pendingApproval: false,
      iterationCount: 0,
      maxIterations: 10,
      trace: [],
      startedAt: new Date().toISOString()
    };
  }

  /**
   * تحديث جزء من الحالة وحفظها مباشرة
   */
  static async updateAndSave(
    state: ZoonState, 
    updates: Partial<ZoonState>
  ): Promise<ZoonState> {
    throw new Error('ZOON_STATE_WRITE_AUTHORITY_REQUIRED');
    const newState = { ...state, ...updates };
    await this.saveState(newState);
    return newState;
  }
}

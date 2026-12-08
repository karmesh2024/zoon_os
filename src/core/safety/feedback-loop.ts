/**
 * Feedback Loop Service — disabled until governed proposal/approval exists.
 *
 * The previous implementation used a global service-role client to mutate
 * agent routing/SOP configuration automatically. Learning may create a
 * versioned proposal, but must never apply it without independent approval.
 */

export interface FeedbackResult {
  triggered: boolean;
  agentKey: string;
  reason?: string;
  adjustment?: string;
}

export class FeedbackLoopService {
  async checkAndAdjust(agentKey: string): Promise<FeedbackResult> {
    void agentKey;
    throw new Error('ZOON_FEEDBACK_APPROVAL_REQUIRED');
  }

  async checkAllAgents(): Promise<FeedbackResult[]> {
    throw new Error('ZOON_FEEDBACK_APPROVAL_REQUIRED');
  }
}

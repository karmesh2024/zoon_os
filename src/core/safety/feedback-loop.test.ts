import { FeedbackLoopService } from "./feedback-loop";

describe("FeedbackLoopService approval boundary", () => {
  const service = new FeedbackLoopService();

  it("does not auto-adjust an agent without a governed approval", async () => {
    await expect(service.checkAndAdjust("agent-1")).rejects.toThrow(
      "ZOON_FEEDBACK_APPROVAL_REQUIRED"
    );
  });

  it("does not run bulk feedback mutations without a governed approval", async () => {
    await expect(service.checkAllAgents()).rejects.toThrow(
      "ZOON_FEEDBACK_APPROVAL_REQUIRED"
    );
  });
});

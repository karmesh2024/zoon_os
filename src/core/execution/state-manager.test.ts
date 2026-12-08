import { StateManager } from "./state-manager";

describe("legacy StateManager persistence boundary", () => {
  it("fails closed for session reads until trusted execution scope exists", async () => {
    await expect(StateManager.loadState("session-from-caller")).resolves.toBeNull();
    await expect(StateManager.getLatestSession("user-from-caller")).resolves.toBeNull();
  });

  it("keeps in-memory initial state creation available", () => {
    const state = StateManager.createInitialState(
      "user-1",
      null,
      "session-1",
      "hello"
    );

    expect(state.userId).toBe("user-1");
    expect(state.sessionId).toBe("session-1");
    expect(state.userInput).toBe("hello");
  });
});

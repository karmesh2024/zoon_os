import { resolveAgentHandle } from "./agent-handle-resolver";
import { SupabaseAgentRegistry } from "./supabase-agent-registry";

describe("Phase 2 runtime database authority", () => {
  it("refuses to resolve an agent without an injected trusted registry client", async () => {
    await expect(
      resolveAgentHandle(
        { agent_registration_id: "registration-1", agent_key: "agent-1" } as any,
        1000
      )
    ).rejects.toMatchObject({
      code: "AGENT_RUNTIME_HANDLE_NOT_FOUND",
    });
  });

  it("returns no eligible agents when no trusted registry client is injected", async () => {
    const registry = new SupabaseAgentRegistry();
    await expect(registry.resolveEligibleAgents({} as any)).resolves.toEqual([]);
  });
});

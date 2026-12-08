jest.mock("../memory/embeddings", () => ({ generateEmbedding: jest.fn() }));

import { SupabaseMemory } from "./SupabaseMemory";

describe("SMITH memory access boundary", () => {
  it("returns no shared tools until owner-scoped retrieval is available", async () => {
    await expect(SupabaseMemory.getTool("tool-1")).resolves.toBeNull();
    await expect(
      SupabaseMemory.searchToolsRRF({
        queryText: "test",
        queryEmbedding: [0.1, 0.2],
      })
    ).resolves.toEqual([]);
  });

  it("returns no shared episodes until tenant-scoped retrieval is available", async () => {
    await expect(
      SupabaseMemory.findSimilarEpisodes({ embedding: [0.1, 0.2] })
    ).resolves.toEqual([]);
  });

  it("does not expose cross-tenant aggregate metrics", async () => {
    await expect(SupabaseMemory.getMetrics()).resolves.toEqual({
      toolCacheHitRate: 0,
      avgExecutionTimeMs: 0,
      multiPathActivationRate: 0,
      rollbackRate: 0,
    });
  });

  it("keeps memory writes disabled until an authorized writer exists", async () => {
    await expect(
      SupabaseMemory.saveEpisode({
        taskDescription: "test",
        embedding: [0.1, 0.2],
        solutionPath: {},
        success: true,
      })
    ).rejects.toThrow("ZOON_SMITH_MEMORY_WRITE_AUTHORITY_REQUIRED");
  });
});

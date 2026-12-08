import { processQueue } from "./queue-processor";

describe("legacy queue worker boundary", () => {
  it("fails closed until canonical workload authority and fencing exist", async () => {
    await expect(processQueue()).rejects.toThrow("ZOON_QUEUE_AUTHORITY_REQUIRED");
  });
});

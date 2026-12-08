/**
 * Queue Processor — legacy worker intentionally fail-closed.
 *
 * This worker has no canonical workload identity, immutable task authority,
 * tenant-scoped repositories, or atomic lease/fencing protocol. Do not restore
 * queue access or auto-skill writes until those prerequisites are implemented
 * and covered by cross-tenant integration tests.
 */

export async function processQueue(): Promise<{
  processed: number;
  failed: number;
  skipped: number;
}> {
  throw new Error("ZOON_QUEUE_AUTHORITY_REQUIRED");
}

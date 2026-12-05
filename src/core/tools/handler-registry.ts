// @ts-nocheck
/**
 * Legacy handler registry — execution is intentionally disabled.
 *
 * These handlers previously queried shared business tables through a
 * service-role client without a canonical Zoon tenant/task authority.
 * Replace them only with TaskExecutionContext-bound repositories.
 */
const unavailable = async (): Promise<never> => {
  throw new Error('ZOON_TOOL_EXECUTION_AUTHORITY_REQUIRED');
};

export const GLOBAL_HANDLERS: Record<string, (args: any) => Promise<any>> = {
  financial_health: unavailable,
  financialManager: unavailable,
  inventory_audit: unavailable,
  delegate_to_agent: unavailable,
};

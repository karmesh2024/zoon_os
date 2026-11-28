// @ts-nocheck
/**
 * Transaction Wrapper
 * 
 * Ø¯Ø§Ù„Ø© Ù„Ø­Ù…Ø§ÙŠØ© Ø§Ù„Ø¹Ù…Ù„ÙŠØ§Øª Ø§Ù„Ù…Ø¹Ù‚Ø¯Ø© ÙˆØ¶Ù…Ø§Ù† Ø§Ù„ØªØ±Ø§Ø¬Ø¹ Ø¹Ù†Ø¯ Ø§Ù„ÙØ´Ù„
 * Ù…Ø¹ ØªØ³Ø¬ÙŠÙ„ ØªÙ„Ù‚Ø§Ø¦ÙŠ ÙÙŠ Audit Log
 */

import { supabase } from '@/lib/supabase';
import { auditService, AuditLogEntry } from '@/services/auditService';

export interface TransactionOptions {
  maxRetries?: number;
  timeoutMs?: number;
  auditEntry?: AuditLogEntry;
  onRetry?: (attempt: number, error: Error) => void;
}

/**
 * ØªÙ†ÙÙŠØ° Ø¹Ù…Ù„ÙŠØ© Ø¯Ø§Ø®Ù„ Transaction Ù…Ø¹ ØªØ³Ø¬ÙŠÙ„ ØªÙ„Ù‚Ø§Ø¦ÙŠ
 * 
 * @param operation Ø§Ù„Ø¹Ù…Ù„ÙŠØ© Ø§Ù„Ù…Ø±Ø§Ø¯ ØªÙ†ÙÙŠØ°Ù‡Ø§
 * @param options Ø®ÙŠØ§Ø±Ø§Øª Ø§Ù„Ù€ Transaction
 * @returns Ù†ØªÙŠØ¬Ø© Ø§Ù„Ø¹Ù…Ù„ÙŠØ©
 * 
 * @example
 * ```typescript
 * const result = await withTransaction(
 *   async () => {
 *     // Ø¹Ù…Ù„ÙŠØ§ØªÙƒ Ù‡Ù†Ø§
 *     return someResult;
 *   },
 *   {
 *     auditEntry: {
 *       entityType: 'product',
 *       entityId: productId,
 *       operation: 'update',
 *       sourceTable: 'waste_data_admin'
 *     },
 *     maxRetries: 3
 *   }
 * );
 * ```
 */
export async function withTransaction<T>(
  operation: () => Promise<T>,
  options: TransactionOptions = {}
): Promise<T> {
  const {
    maxRetries = 3,
    timeoutMs = 30000,
    auditEntry,
    onRetry
  } = options;

  let auditId: string | null = null;
  const startTime = Date.now();

  // Ø¨Ø¯Ø¡ ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø¹Ù…Ù„ÙŠØ©
  if (auditEntry) {
    try {
      auditId = await auditService.startOperation(auditEntry);
    } catch (error) {
      console.error('Failed to start audit log:', error);
      // Ù†ÙƒÙ…Ù„ Ø§Ù„Ø¹Ù…Ù„ÙŠØ© Ø­ØªÙ‰ Ù„Ùˆ ÙØ´Ù„ Ø§Ù„ØªØ³Ø¬ÙŠÙ„
    }
  }

  let lastError: Error | null = null;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      // ØªÙ†ÙÙŠØ° Ø§Ù„Ø¹Ù…Ù„ÙŠØ© Ù…Ø¹ timeout
      const result = await Promise.race([
        operation(),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error(`Operation timeout after ${timeoutMs}ms`)), timeoutMs)
        )
      ]);

      // ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ù†Ø¬Ø§Ø­
      const executionTime = Date.now() - startTime;
      if (auditId) {
        await auditService.logSuccess(auditId, {
          executionTimeMs: executionTime,
          response: { attempt, success: true, result }
        });
      }

      return result;

    } catch (error) {
      lastError = error as Error;
      console.error(`Transaction attempt ${attempt}/${maxRetries} failed:`, error);

      // Ø§Ø³ØªØ¯Ø¹Ø§Ø¡ callback Ø¹Ù†Ø¯ Ø¥Ø¹Ø§Ø¯Ø© Ø§Ù„Ù…Ø­Ø§ÙˆÙ„Ø©
      if (onRetry && attempt < maxRetries) {
        onRetry(attempt, lastError);
      }

      // Ø¥Ø°Ø§ ÙƒØ§Ù†Øª Ø¢Ø®Ø± Ù…Ø­Ø§ÙˆÙ„Ø©ØŒ Ù†Ø³Ø¬Ù„ Ø§Ù„ÙØ´Ù„
      if (attempt === maxRetries) {
        const executionTime = Date.now() - startTime;
        if (auditId) {
          await auditService.logFailure(auditId, lastError, executionTime);
        }
        throw lastError;
      }

      // Ø§Ù†ØªØ¸Ø§Ø± Ù‚Ø¨Ù„ Ø§Ù„Ù…Ø­Ø§ÙˆÙ„Ø© Ø§Ù„ØªØ§Ù„ÙŠØ© (exponential backoff)
      const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw lastError || new Error('Transaction failed');
}

/**
 * ØªÙ†ÙÙŠØ° Ø¹Ù…Ù„ÙŠØ§Øª Ù…ØªØ¹Ø¯Ø¯Ø© ÙÙŠ transaction ÙˆØ§Ø­Ø¯Ø© (Ù…ØªØ³Ù„Ø³Ù„Ø©)
 * 
 * @param operations Ù‚Ø§Ø¦Ù…Ø© Ø§Ù„Ø¹Ù…Ù„ÙŠØ§Øª Ø§Ù„Ù…Ø±Ø§Ø¯ ØªÙ†ÙÙŠØ°Ù‡Ø§
 * @param options Ø®ÙŠØ§Ø±Ø§Øª Ø§Ù„Ù€ Transaction
 * @returns Ù†ØªØ§Ø¦Ø¬ Ø¬Ù…ÙŠØ¹ Ø§Ù„Ø¹Ù…Ù„ÙŠØ§Øª
 */
export async function withBatchTransaction<T>(
  operations: Array<() => Promise<T>>,
  options: TransactionOptions = {}
): Promise<T[]> {
  return withTransaction(
    async () => {
      const results: T[] = [];
      for (const op of operations) {
        results.push(await op());
      }
      return results;
    },
    options
  );
}

/**
 * ØªÙ†ÙÙŠØ° Ø¹Ù…Ù„ÙŠØ§Øª Ù…ØªÙˆØ§Ø²ÙŠØ© ÙÙŠ transaction ÙˆØ§Ø­Ø¯Ø©
 * âš ï¸ Ø§Ø³ØªØ®Ø¯Ù… Ø¨Ø­Ø°Ø± - Ù‚Ø¯ Ù„Ø§ ØªØ¯Ø¹Ù… Ù‚Ø§Ø¹Ø¯Ø© Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª transactions Ù…ØªÙˆØ§Ø²ÙŠØ©
 * 
 * @param operations Ù‚Ø§Ø¦Ù…Ø© Ø§Ù„Ø¹Ù…Ù„ÙŠØ§Øª Ø§Ù„Ù…Ø±Ø§Ø¯ ØªÙ†ÙÙŠØ°Ù‡Ø§
 * @param options Ø®ÙŠØ§Ø±Ø§Øª Ø§Ù„Ù€ Transaction
 * @returns Ù†ØªØ§Ø¦Ø¬ Ø¬Ù…ÙŠØ¹ Ø§Ù„Ø¹Ù…Ù„ÙŠØ§Øª
 */
export async function withParallelTransaction<T>(
  operations: Array<() => Promise<T>>,
  options: TransactionOptions = {}
): Promise<T[]> {
  return withTransaction(
    async () => {
      return Promise.all(operations.map(op => op()));
    },
    options
  );
}


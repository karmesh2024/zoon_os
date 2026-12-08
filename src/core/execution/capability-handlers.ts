/**
 * Legacy capability dispatcher — deliberately fail-closed.
 *
 * The former implementation mixed caller-provided tenant/JWT fields, a
 * generic Supabase project client, and synthetic customer fixtures. It did
 * not prove database RLS isolation. Re-enable capability execution only
 * after canonical TaskExecutionContext, CustomerSystemConnection authority,
 * connector authorization, and real cross-tenant integration tests exist.
 */

export interface CapabilityExecutionContext {
  capabilityKey: string;
  tenantId: string;
  userRole: string;
  bindingId: string;
  serviceName: string;
  userJwt?: string;
}

export interface CapabilityExecutionResponse {
  success: boolean;
  capabilityKey: string;
  tenantId: string;
  executionSource: 'SUPABASE_CUSTOMER_DB_RLS' | 'TENANT_ISOLATED_CUSTOMER_DATA';
  rlsEnforcementMode: 'POSTGRES_USER_SCOPED_CLIENT_RLS' | 'SERVER_DERIVED_TENANT_FILTER';
  executedAt: string;
  data: any;
  error?: string;
}

export class CapabilityHandlersDispatcher {
  constructor(_customClient?: unknown) {}

  /**
   * No generic/global Supabase client may be created from a caller JWT here.
   * Customer connections must come from the trusted CustomerSystemConnection
   * registry and its dedicated connector authorization path.
   */
  public createUserScopedClient(_verifiedUserJwt?: string): null {
    return null;
  }

  /**
   * This legacy helper never queried PostgreSQL and was only comparing
   * synthetic fixtures. It must not be treated as an RLS verification.
   */
  public verifyCrossTenantIsolation(
    _requestingTenantId: string,
    _forbiddenTenantId: string
  ): boolean {
    return false;
  }

  public async executeCapability(
    _context: CapabilityExecutionContext
  ): Promise<CapabilityExecutionResponse> {
    throw new Error('ZOON_CAPABILITY_AUTHORITY_REQUIRED');
  }
}

export const capabilityHandlersDispatcher = new CapabilityHandlersDispatcher();

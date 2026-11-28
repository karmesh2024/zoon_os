/**
 * Zoon Enterprise AI OS v3.1.4 — Trace Privacy & Secrets Boundary Engine
 * File Path: src/core/governance/trace-privacy-engine.ts
 *
 * ARCHITECTURAL MANDATE:
 *   P0.6: Trace Privacy Governance — Shield Customer Data & Secrets from Developers
 *   P0.7: Secrets Boundary — Zero Secrets in UI, Logs, Trace, Client Code
 */

export type ViewRole = 'business_user' | 'business_admin' | 'developer' | 'platform_security';

export interface DecisionTracePayload {
  request_id: string;
  trace_id: string;
  tenant_id: string;
  user_prompt: string;
  capability_id: string;
  agent_id: string;
  binding_id: string;
  policy_outcome: string;
  execution_outcome: string;
  customer_raw_payload?: Record<string, any>;
  customer_pii?: Record<string, any>;
  tool_results?: any[];
  extension_diagnostics?: {
    latency_ms: number;
    status_code: number;
    handler_version: string;
    error_type?: string;
  };
  secret_credentials_used?: string[];
}

const SENSITIVE_PATTERNS = [
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, // Email
  /\b(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g, // Phone
  /bearer\s+[A-Za-z0-9\-\._~\+\/]+=*/gi, // Bearer Auth
  /password\s*[:=]\s*[^\s,]+/gi, // Password
  /token\s*[:=]\s*[^\s,]+/gi, // Token
  /secret\s*[:=]\s*[^\s,]+/gi, // Secret
];

/**
 * Redacts PII, Tokens, and Customer Secrets from strings
 */
export function redactSensitiveText(text: string): string {
  if (!text) return text;
  let sanitized = text;
  for (const pattern of SENSITIVE_PATTERNS) {
    sanitized = sanitized.replace(pattern, '[REDACTED]');
  }
  return sanitized;
}

/**
 * Recursively redacts sensitive keys from objects
 */
export function redactSensitiveObject<T extends Record<string, any>>(obj: T): T {
  if (!obj || typeof obj !== 'object') return obj;
  const copy: any = Array.isArray(obj) ? [] : {};
  const SENSITIVE_KEYS = ['password', 'token', 'secret', 'credential', 'auth', 'ssn', 'credit_card', 'customer_secret', 'api_key', 'private_key'];

  for (const [k, v] of Object.entries(obj)) {
    const isSensitive = SENSITIVE_KEYS.some(sk => k.toLowerCase() === sk || k.toLowerCase().endsWith('_key') || k.toLowerCase().endsWith('_secret') || k.toLowerCase().endsWith('_token') || k.toLowerCase().endsWith('_password'));
    if (isSensitive) {
      copy[k] = '[REDACTED_SECRET]';
    } else if (typeof v === 'string') {
      copy[k] = redactSensitiveText(v);
    } else if (typeof v === 'object' && v !== null) {
      copy[k] = redactSensitiveObject(v);
    } else {
      copy[k] = v;
    }
  }

  return copy;
}

/**
 * Filters Decision Trace based on Viewer Role (P0.6 Requirement)
 */
export function filterTraceByViewRole(
  fullTrace: DecisionTracePayload,
  viewerRole: ViewRole
): Partial<DecisionTracePayload> {

  if (viewerRole === 'platform_security') {
    // Full Governed Audit View
    return redactSensitiveObject(fullTrace);
  }

  if (viewerRole === 'business_user') {
    // Business User sees Answer, Evidence, Approval State, Business Trace (No diagnostics/secrets)
    return {
      request_id: fullTrace.request_id,
      trace_id: fullTrace.trace_id,
      tenant_id: fullTrace.tenant_id,
      capability_id: fullTrace.capability_id,
      agent_id: fullTrace.agent_id,
      execution_outcome: fullTrace.execution_outcome,
    };
  }

  if (viewerRole === 'business_admin') {
    // Business Admin sees Business Trace, Policy Outcome, Execution Outcome
    return {
      request_id: fullTrace.request_id,
      trace_id: fullTrace.trace_id,
      tenant_id: fullTrace.tenant_id,
      capability_id: fullTrace.capability_id,
      agent_id: fullTrace.agent_id,
      binding_id: fullTrace.binding_id,
      policy_outcome: fullTrace.policy_outcome,
      execution_outcome: fullTrace.execution_outcome,
    };
  }

  if (viewerRole === 'developer') {
    // Developer sees Extension Diagnostics ONLY (Zero Customer Raw Data, Zero PII, Zero Secrets)
    return {
      request_id: fullTrace.request_id,
      trace_id: fullTrace.trace_id,
      capability_id: fullTrace.capability_id,
      user_prompt: '[REDACTED_CUSTOMER_PROMPT]',
      customer_raw_payload: { status: '[REDACTED_CUSTOMER_DATA]' },
      customer_pii: { status: '[REDACTED_PII]' },
      extension_diagnostics: fullTrace.extension_diagnostics || {
        latency_ms: 0,
        status_code: 200,
        handler_version: '1.0.0',
      },
    };
  }

  // Default Fail-Closed: Minimal view
  return {
    request_id: fullTrace.request_id,
    trace_id: fullTrace.trace_id,
  };
}

/**
 * Credential Broker Service (P0.7 Requirement)
 * Encapsulates resolution of external credentials without leaking secrets
 */
export class CredentialBroker {
  private static mockVault: Record<string, string> = {
    'connector:sap_erp': 'sec_live_sap_88391049281',
    'connector:stripe_procurement': 'sk_live_procure_992014912',
  };

  /**
   * Resolves credentials strictly server-side for internal connector execution
   */
  public static getCredentialForConnector(connectorId: string, callingRole: string): {
    success: boolean;
    secretKey?: string;
    error?: string;
  } {
    // Strict Server-Side check: Only trusted internal runtime can request credentials
    if (callingRole !== 'server_runtime' && callingRole !== 'credential_broker') {
      console.warn(`⛔ [CredentialBroker] Unauthorized client '${callingRole}' attempted to request secret for '${connectorId}'`);
      return { success: false, error: 'SECRETS_BOUNDARY_VIOLATION: Secret credentials cannot be requested directly by client roles.' };
    }

    const secretKey = this.mockVault[connectorId];
    if (!secretKey) {
      return { success: false, error: 'CREDENTIAL_NOT_FOUND' };
    }

    return { success: true, secretKey };
  }
}

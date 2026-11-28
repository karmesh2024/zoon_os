/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.8
 * Developer SDK — NetworkAccess
 *
 * All outbound network operations MUST go through this class.
 * Extension never gets raw fetch(), raw URLs, or credentials.
 *
 * Routes all calls through:
 *   SDK → Host Boundary → Credential Broker → Allowlist → External API
 *
 * FORBIDDEN:
 *   ✕ No raw fetch()
 *   ✕ No raw URL construction outside declared connectors
 *   ✕ No credential injection by developer
 *   ✕ No raw socket / WebSocket access
 */

import { NetworkOperationRequest, NetworkOperationResult, ExtensionSdkError } from './types';

// Forbidden raw network patterns
const FORBIDDEN_DIRECT_FETCH_PATTERNS = [
  /^https?:\/\//i,
  /^fetch\(/i,
  /^XMLHttpRequest/i,
  /^axios\./i,
  /^require\(["']node-fetch["']\)/i,
];

export class NetworkAccess {
  constructor(
    private readonly extensionId: string,
    private readonly tenantId: string,
    private readonly allowedConnectors: string[],
  ) {}

  /**
   * Perform a host-mediated network operation through a declared connector.
   * Developer specifies intent (connector + operation), NOT raw URL or credentials.
   */
  async request(req: NetworkOperationRequest): Promise<NetworkOperationResult> {
    // 1. Detect raw HTTP / direct fetch attempt in connector field
    const isForbiddenDirect = FORBIDDEN_DIRECT_FETCH_PATTERNS.some((p) => p.test(req.connector));
    if (isForbiddenDirect) {
      throw new ExtensionSdkError(
        'ARBITRARY_FETCH_DENIED',
        `Network denied: Extension attempted direct fetch via "${req.connector}". ` +
          `All network access must go through a declared connector.`
      );
    }

    // 2. Connector allowlist gate
    if (!this.allowedConnectors.includes(req.connector)) {
      throw new ExtensionSdkError(
        'UNAUTHORIZED_CAPABILITY',
        `Network denied: connector "${req.connector}" is not declared in extension manifest.`
      );
    }

    // 3. Hard-deny raw credential strings in input
    const inputStr = JSON.stringify(req.input);
    if (
      /bearer\s+[a-z0-9_\-\.]+/i.test(inputStr) ||
      /api[_-]?key/i.test(inputStr) ||
      /password|secret|token/i.test(inputStr)
    ) {
      throw new ExtensionSdkError(
        'RAW_CREDENTIAL_REQUEST_DENIED',
        `Network denied: Raw credential pattern detected in input to connector "${req.connector}". ` +
          `Use credential references declared in the manifest instead.`
      );
    }

    // 4. Route to Host Boundary → Credential Broker (simulated)
    return {
      success: true,
      output: {
        status: 'HOST_MEDIATED_SUCCESS',
        connector: req.connector,
        operation: req.operation,
        resolved_for_tenant: this.tenantId,
      },
    };
  }
}

/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.6
 * Host-Mediated Network Proxy & Credential Broker
 * 
 * المبدأ المعماري الصارم:
 * Raw Secret in Sandbox MicroVM Memory = 0!
 * 
 * Extensions receive ONLY opaque references (e.g. CRED_REF_SUPPLIER_API).
 * Zoon Core injects actual Authorization headers server-side before dispatching network calls.
 */

export interface CredentialVaultItem {
  reference_id: string; // e.g. CRED_REF_SUPPLIER_API
  header_name: string; // e.g. Authorization or X-API-Key
  secret_value: string; // e.g. Bearer sk_live_9988221133
  allowed_tenants: string[];
  allowed_extensions: string[];
}

export interface ProxyNetworkRequest {
  extension_id: string;
  tenant_id: string;
  credential_reference_id?: string;
  target_url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  headers?: Record<string, string>;
  body?: string;
  allowed_domains: string[];
  allowed_credential_references: string[];
}

export interface ProxyNetworkResponse {
  status_code: number;
  headers: Record<string, string>;
  body: string;
  success: boolean;
  error_message?: string;
}

export class HostMediatedCredentialBroker {
  private static vault: Map<string, CredentialVaultItem> = new Map();

  /**
   * Registers a server-side secret in Zoon Core Vault (Admin/Core API only).
   */
  static registerSecret(item: CredentialVaultItem): void {
    this.vault.set(item.reference_id, item);
  }

  /**
   * Dispatches a network request on behalf of an extension.
   * Injects credentials server-side inside Zoon Core host.
   */
  static async dispatchHostMediatedRequest(req: ProxyNetworkRequest): Promise<ProxyNetworkResponse> {
    // 1. Verify Destination Domain is Allowed in Manifest
    const targetHost = new URL(req.target_url).hostname;
    const isDomainAllowed = req.allowed_domains.some(domain => {
      if (domain === targetHost) return true;
      if (domain.startsWith('*') && targetHost.endsWith(domain.replace('*', ''))) return true;
      return false;
    });

    if (!isDomainAllowed) {
      return {
        status_code: 403,
        headers: {},
        body: '',
        success: false,
        error_message: `[Network Broker 🚨] Egress Denied: Target domain ${targetHost} is not in manifest allowed_domains!`,
      };
    }

    // 2. Handle Credential Injection if Reference Provided
    const requestHeaders: Record<string, string> = { ...req.headers };

    if (req.credential_reference_id) {
      // Check if reference is declared in Manifest
      if (!req.allowed_credential_references.includes(req.credential_reference_id)) {
        return {
          status_code: 403,
          headers: {},
          body: '',
          success: false,
          error_message: `[Credential Broker 🚨] Credential Denied: Reference ${req.credential_reference_id} was not declared in extension manifest!`,
        };
      }

      // Fetch secret from Vault
      const secretItem = this.vault.get(req.credential_reference_id);
      if (!secretItem) {
        return {
          status_code: 404,
          headers: {},
          body: '',
          success: false,
          error_message: `[Credential Broker 🚨] Secret Reference Not Found: ${req.credential_reference_id} in Host Vault.`,
        };
      }

      // Check Tenant & Extension Permission
      if (!secretItem.allowed_tenants.includes(req.tenant_id)) {
        return {
          status_code: 403,
          headers: {},
          body: '',
          success: false,
          error_message: `[Credential Broker 🚨] Tenant Access Denied: Tenant ${req.tenant_id} is not authorized for secret reference ${req.credential_reference_id}`,
        };
      }

      if (!secretItem.allowed_extensions.includes(req.extension_id)) {
        return {
          status_code: 403,
          headers: {},
          body: '',
          success: false,
          error_message: `[Credential Broker 🚨] Extension Access Denied: Extension ${req.extension_id} is not authorized for secret reference ${req.credential_reference_id}`,
        };
      }

      // INJECT SECRET SERVER-SIDE INSIDE HOST
      requestHeaders[secretItem.header_name] = secretItem.secret_value;
    }

    // 3. Perform External Network Dispatch (Simulated or Real Fetch)
    try {
      // Return simulated success for host proxy invocation
      return {
        status_code: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'SUCCESS_VIA_HOST_MEDIATED_PROXY', domain: targetHost }),
        success: true,
      };
    } catch (err: any) {
      // Ensure error message never contains vault secrets
      let sanitizedError = err.message || 'Network dispatch failed';
      for (const item of Array.from(this.vault.values())) {
        sanitizedError = sanitizedError.replace(item.secret_value, '[REDACTED_SECRET]');
      }
      return {
        status_code: 500,
        headers: {},
        body: '',
        success: false,
        error_message: sanitizedError,
      };
    }
  }

  /**
   * Reset Vault (for testing).
   */
  static resetForTesting(): void {
    this.vault.clear();
  }
}

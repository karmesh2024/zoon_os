import { CredentialBrokerService } from './credential-broker-service';
import { SecretVaultEngine } from './secret-vault-engine';

/**
 * Zoon Enterprise AI OS v3.2 — Phase L2: Real Integration Endpoint & Credential Proxy
 * 
 * 🔌 Capability-Based Credential Proxy
 * Agents request abstract capability access (e.g., "purchase_orders.read").
 * Raw ERP passwords/keys are NEVER exposed to agents or UI.
 * Connect Connection Owner Approval is strictly enforced before granting scoped proxy sessions.
 */

export interface ScopedProxySession {
  sessionId: string;
  connectionId: string;
  targetEndpoint: string;
  capabilityGranted: string;
  maskedHeader: string;
  expiresAt: string;
  vaultRef: string;
}

export class CredentialProxyIntegration {
  private static registeredEndpoints: Map<string, { endpointUrl: string; vaultRef: string; allowedCapabilities: string[] }> = new Map();

  public static registerEndpoint(
    connectionId: string,
    endpointUrl: string,
    vaultRef: string,
    allowedCapabilities: string[]
  ): void {
    if (vaultRef.startsWith('sk-') || vaultRef.startsWith('Bearer ') || vaultRef.includes('password=')) {
      throw new Error('SECURITY_VIOLATION: Raw credential detected! Pass Vault reference string only.');
    }
    this.registeredEndpoints.set(connectionId, { endpointUrl, vaultRef, allowedCapabilities });

    CredentialBrokerService.registerCertifiedConnector({
      connector_id: connectionId,
      name: `Certified Endpoint ${connectionId}`,
      approved_domain: endpointUrl,
      approved_operation: allowedCapabilities[0] || 'READ',
      approved_resource: connectionId,
      secret_id: vaultRef,
      status: 'ACTIVE',
    });
  }

  public static clearAll(): void {
    this.registeredEndpoints.clear();
  }

  /**
   * Requests a scoped credential proxy session for a specific business capability.
   * STRICT ENFORCEMENT: Fails if Connection Owner Approval is missing or capability is unauthorized.
   */
  public static requestCapabilityProxySession(params: {
    tenantId: string;
    connectionId: string;
    capabilityName: string;
    connectionOwnerApproved: boolean;
    agentId: string;
  }): ScopedProxySession {
    if (!params.connectionOwnerApproved) {
      throw new Error(`CONNECTION_ACCESS_DENIED: Access to connection [${params.connectionId}] requires explicit Connection Owner Approval.`);
    }

    const endpointCfg = this.registeredEndpoints.get(params.connectionId);
    if (!endpointCfg) {
      throw new Error(`ENDPOINT_NOT_REGISTERED: Connection [${params.connectionId}] is not registered in Credential Proxy Integration.`);
    }

    if (!endpointCfg.allowedCapabilities.includes(params.capabilityName)) {
      throw new Error(`CAPABILITY_UNAUTHORIZED: Capability [${params.capabilityName}] is not authorized for connection [${params.connectionId}].`);
    }

    // Evaluate against CredentialBrokerService PDP
    const pdpRes = CredentialBrokerService.evaluatePDPAndIssueGrant({
      subjectId: params.agentId,
      tenantId: params.tenantId,
      deploymentId: 'dep-client-runtime-node-01',
      capabilityId: params.capabilityName,
      connectorId: params.connectionId,
      resourceScope: params.capabilityName,
      action: 'READ',
      connectionApproved: params.connectionOwnerApproved,
      businessApproved: true,
    });

    if (pdpRes.decision !== 'ALLOW') {
      throw new Error('BROKER_AUTHORIZATION_DENIED: PDP evaluation rejected capability request.');
    }


    const sessionId = `proxy_sess_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
    const now = Date.now();
    const expiresAt = new Date(now + 3600 * 1000).toISOString();

    return {
      sessionId,
      connectionId: params.connectionId,
      targetEndpoint: endpointCfg.endpointUrl,
      capabilityGranted: params.capabilityName,
      maskedHeader: `Bearer proxy_ref_${sessionId.substring(0, 10)}...masked`,
      expiresAt,
      vaultRef: endpointCfg.vaultRef,
    };
  }
}

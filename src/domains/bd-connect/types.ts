/**
 * Zoon Enterprise AI OS v3.1.4 — Phase P3: BD-CONNECT
 * Customer System Connection & Authorization Boundary Types
 *
 * المبادئ الدستورية الحاكمة (Constitutional Rules):
 * 1. Developer builds, registers, certifies and publishes ConnectorDefinition — and NEVER grants Customer Authorization.
 * 2. Customer Business Domain creates, scopes, authorizes and revokes CustomerSystemConnection.
 * 3. Certified Capability ≠ Customer Authorization.
 * 4. Connector Registration ≠ Customer Connection Authority.
 * 5. CapabilityDefinition remains an abstract business contract, distinct from technical implementation artifacts.
 */

export type EnterpriseSystemType = 'SAP_S4HANA' | 'WORKDAY' | 'ORACLE_EBS' | 'POSTGRESQL' | 'ODOO' | 'CUSTOM_CERTIFIED';
export type ConnectionStatus = 'ACTIVE' | 'PAUSED' | 'REVOKED' | 'EXPIRED';
export type AuthenticationSchemeType = 'OAUTH2' | 'API_KEY' | 'ODOO_RPC' | 'DATABASE_DSN' | 'PRIVATE_AGENT';

/**
 * Technical Artifact provided by Developer Plane
 */
export interface ConnectorDefinition {
  connector_id: string;
  connector_name: string;
  developer_org_id: string;
  developer_name: string;
  system_type: EnterpriseSystemType;
  version: string;
  certified: boolean;
  certification_date: string;
  supported_entities: string[];
  published_at: string;
}

/**
 * Customer System Connection owned strictly by Customer Business Domain (Tenant)
 */
export interface CustomerSystemConnection {
  connection_id: string;
  tenant_id: string;
  domain_id: string;
  connection_name: string;
  system_type: EnterpriseSystemType;
  connector_id: string;
  connector_version: string;
  endpoint_url: string;
  allowed_entity_scopes: string[];
  connection_status: ConnectionStatus;
  access_mode?: 'READ_ONLY' | 'READ_WRITE';
  auth_type?: AuthenticationSchemeType;
  auth_config_masked?: Record<string, string>;

  // Governance & Lineage
  connection_contract_version: string;
  mapping_version: string;
  authorization_version: number;

  // Authorization Grant & Revocation
  source_authorization_ref: string;
  authorized_by_owner_id: string;
  authorized_at: string;
  authorization_expires_at: string;
  revoked_at?: string;
  revoked_by?: string;
  revocation_reason?: string;

  created_at: string;
  updated_at: string;
}

/**
 * Granular Authorization Grant issued by Business Owner
 */
export interface AuthorizationGrant {
  grant_id: string;
  connection_id: string;
  tenant_id: string;
  issuer_role: string;
  grantee_agent_or_capability: string;
  allowed_entities: string[];
  issued_at: string;
  expires_at: string;
  is_revoked: boolean;
}

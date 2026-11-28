/**
 * Zoon Enterprise AI OS v3.1.4 — Phase P3: BD-CONNECT
 * Customer System Connection & Authorization Governance Service
 */

import {
  ConnectorDefinition,
  CustomerSystemConnection,
  EnterpriseSystemType,
  ConnectionStatus,
  AuthorizationGrant,
} from './types';

// Preset Registered Connectors from Certified Developer Plane
const REGISTERED_CONNECTORS: ConnectorDefinition[] = [
  {
    connector_id: 'conn-dev-sap-hr-v2',
    connector_name: 'SAP S/4HANA Enterprise HR & Payroll Connector',
    developer_org_id: 'dev-org-sap-partners-gmbh',
    developer_name: 'SAP Certified Extension Team',
    system_type: 'SAP_S4HANA',
    version: 'v2.1.0',
    certified: true,
    certification_date: '2026-08-15T00:00:00Z',
    supported_entities: ['A_Employee', 'A_BusinessPartner', 'A_WorkSchedule', 'A_PayrollRecord'],
    published_at: '2026-08-20T00:00:00Z',
  },
  {
    connector_id: 'conn-dev-workday-hcm-v1',
    connector_name: 'Workday HCM Cloud Integration Adapter',
    developer_org_id: 'dev-org-cloud-integrators',
    developer_name: 'Enterprise Cloud Integrations Inc.',
    system_type: 'WORKDAY',
    version: 'v1.4.2',
    certified: true,
    certification_date: '2026-08-28T00:00:00Z',
    supported_entities: ['Workers', 'Organizations', 'TimeOffRequests', 'CompensationData'],
    published_at: '2026-09-01T00:00:00Z',
  },
  {
    connector_id: 'conn-dev-oracle-ebs-v3',
    connector_name: 'Oracle EBS R12 / Fusion Supply Chain Connector',
    developer_org_id: 'dev-org-oracle-partners',
    developer_name: 'Oracle Solutions Group',
    system_type: 'ORACLE_EBS',
    version: 'v3.0.1',
    certified: true,
    certification_date: '2026-09-05T00:00:00Z',
    supported_entities: ['PO_HEADERS_ALL', 'PO_LINES_ALL', 'PO_VENDORS', 'PO_RECEIPTS'],
    published_at: '2026-09-07T00:00:00Z',
  },
  {
    connector_id: 'conn-dev-postgres-neon-v1',
    connector_name: 'PostgreSQL Cloud Database Integration Adapter (Neon / Read-Only DSN)',
    developer_org_id: 'dev-org-postgres-certified',
    developer_name: 'PostgreSQL Extension & Data Governance Group',
    system_type: 'POSTGRESQL',
    version: 'v1.2.0',
    certified: true,
    certification_date: '2026-09-10T00:00:00Z',
    supported_entities: ['purchase_orders', 'suppliers', 'delivery_logs', 'inventory_items', 'financial_records'],
    published_at: '2026-09-12T00:00:00Z',
  },
  {
    connector_id: 'conn-dev-odoo-jsonrpc-v1',
    connector_name: 'Odoo Community & Enterprise ERP Connector (JSON-RPC)',
    developer_org_id: 'dev-org-odoo-certified',
    developer_name: 'Odoo MENA Integration & Governance Group',
    system_type: 'ODOO',
    version: 'v1.0.0',
    certified: true,
    certification_date: '2026-10-01T00:00:00Z',
    supported_entities: ['res.partner', 'purchase.order', 'account.move', 'hr.employee', 'stock.picking', 'product.product'],
    published_at: '2026-10-05T00:00:00Z',
  },
];

export interface IntegrationApprovalRequest {
  requestId: string;
  projectName: string;
  organizationName: string;
  systemName: string;
  systemType: string;
  requestedScope: string;
  developerId: string;
  environment: string;
  status: 'WAITING_APPROVAL' | 'APPROVED' | 'REJECTED';
  submittedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectionReason?: string;
  // ── Notification Tracking ─────────────────────────────────
  notificationsCount?: number;       // Total reminders sent
  firstReminderSentAt?: string;      // ISO timestamp of first reminder
  lastReminderSentAt?: string;       // ISO timestamp of most recent reminder
  nextReminderAt?: string;           // ISO timestamp of next scheduled reminder (every 6h)
}

type ServiceListener = () => void;

export class CustomerConnectionService {
  private static connections: Map<string, CustomerSystemConnection> = new Map();
  private static grants: Map<string, AuthorizationGrant[]> = new Map();
  private static approvalRequests: Map<string, IntegrationApprovalRequest> = new Map();
  private static listeners: Set<ServiceListener> = new Set();

  static subscribe(listener: ServiceListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private static notify() {
    this.listeners.forEach(l => {
      try {
        l();
      } catch {
        // ignore errors in listeners
      }
    });
  }

  /**
   * Cross-tab change handler: called when another tab writes to localStorage.
   * Syncs in-memory state and notifies all listeners in THIS tab.
   */
  static handleCrossTabStorageChange(key: string) {
    if (
      key === 'zoon_bd_connect_approval_requests' ||
      key === 'zoon_bd_connect_connections'
    ) {
      this.syncFromLocalStorage();
      this.notify();
    }
  }

  private static syncToLocalStorage() {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const reqsArr = Array.from(this.approvalRequests.values());
        window.localStorage.setItem('zoon_bd_connect_approval_requests', JSON.stringify(reqsArr));
        const connArr = Array.from(this.connections.values());
        window.localStorage.setItem('zoon_bd_connect_connections', JSON.stringify(connArr));
      } catch {
        // ignore localStorage errors
      }
    }
  }

  private static syncFromLocalStorage() {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const storedReqs = window.localStorage.getItem('zoon_bd_connect_approval_requests');
        if (storedReqs) {
          const reqs: IntegrationApprovalRequest[] = JSON.parse(storedReqs);
          reqs.forEach(r => this.approvalRequests.set(r.requestId, r));
        }
        const storedConns = window.localStorage.getItem('zoon_bd_connect_connections');
        if (storedConns) {
          const conns: CustomerSystemConnection[] = JSON.parse(storedConns);
          conns.forEach(c => this.connections.set(c.connection_id, c));
        }
      } catch {
        // ignore localStorage errors
      }
    }
  }

  static {
    // Seed initial active connection for real tenant demo
    const seedConnection: CustomerSystemConnection = {
      connection_id: 'conn-alnoor-sap-prod',
      tenant_id: 'cmp-alnoor-hospital',
      domain_id: 'domain-hr-01',
      connection_name: 'شركة بابو تاتو لايت للمقاولات — Neon DB',
      system_type: 'POSTGRESQL',
      connector_id: 'conn-dev-postgres-neon-v1',
      connector_version: 'v1.2.0',
      endpoint_url: 'managed://neon_test_db',
      allowed_entity_scopes: ['suppliers', 'purchase_orders', 'purchase_order_items', 'products', 'pending_reviews', 'invoices', 'invoice_items', 'customers'],
      connection_status: 'ACTIVE',
      access_mode: 'READ_ONLY',
      connection_contract_version: 'v1.0.0',
      mapping_version: 'v1.2.0',
      authorization_version: 1,
      source_authorization_ref: 'AUTH-GRANT-BABOTATO-NEON-001',
      authorized_by_owner_id: 'owner-dr-almansour',
      authorized_at: '2026-09-01T08:00:00Z',
      authorization_expires_at: '2027-10-05T08:00:00Z',
      created_at: '2026-09-01T08:00:00Z',
      updated_at: '2026-09-01T08:00:00Z',
    };
    this.connections.set(seedConnection.connection_id, seedConnection);

    // Seed an initial pending request for demonstration
    const seedRequest: IntegrationApprovalRequest = {
      requestId: '#CONN-REQ-8070',
      projectName: 'شركة العالم - BU/INTEGRATION01',
      organizationName: 'شركة العالم للمقاولات',
      systemName: 'Neon Test DB — Sales & Purchasing',
      systemType: 'POSTGRESQL',
      requestedScope: 'READ_ONLY',
      developerId: 'dev_alpha_101',
      environment: 'Dev / Sandbox',
      status: 'WAITING_APPROVAL',
      submittedAt: new Date().toISOString(),
    };
    this.approvalRequests.set(seedRequest.requestId, seedRequest);

    this.syncFromLocalStorage();
  }

  /**
   * Returns certified registered connectors from Developer Plane
   */
  static listAvailableConnectors(): ConnectorDefinition[] {
    return REGISTERED_CONNECTORS;
  }

  /**
   * Creates a new connection owned by Customer Business Domain
   */
  static createConnection({
    tenantId,
    domainId,
    connectionName,
    connectorId,
    endpointUrl,
    allowedEntityScopes,
    authorizedByOwnerId,
    durationDays = 365,
    accessMode = 'READ_ONLY',
    authType,
    authConfigMasked,
  }: {
    tenantId: string;
    domainId: string;
    connectionName: string;
    connectorId: string;
    endpointUrl: string;
    allowedEntityScopes: string[];
    authorizedByOwnerId: string;
    durationDays?: number;
    accessMode?: 'READ_ONLY' | 'READ_WRITE';
    authType?: any;
    authConfigMasked?: Record<string, string>;
  }): CustomerSystemConnection {
    const connector = REGISTERED_CONNECTORS.find(c => c.connector_id === connectorId);
    if (!connector) {
      throw new Error(`INVALID_CONNECTOR_REF: Certified connector '${connectorId}' not found in registry.`);
    }

    const now = new Date();
    const expires = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
    const connectionId = `conn-${tenantId.substring(0, 8)}-${Date.now().toString(36)}`;

    const connection: CustomerSystemConnection = {
      connection_id: connectionId,
      tenant_id: tenantId,
      domain_id: domainId,
      connection_name: connectionName,
      system_type: connector.system_type,
      connector_id: connector.connector_id,
      connector_version: connector.version,
      endpoint_url: endpointUrl,
      allowed_entity_scopes: allowedEntityScopes,
      connection_status: 'ACTIVE',
      access_mode: accessMode,
      auth_type: authType,
      auth_config_masked: authConfigMasked,
      connection_contract_version: 'v1.0.0',
      mapping_version: 'v1.0.0',
      authorization_version: 1,
      source_authorization_ref: `AUTH-GRANT-${connectionId.toUpperCase()}`,
      authorized_by_owner_id: authorizedByOwnerId,
      authorized_at: now.toISOString(),
      authorization_expires_at: expires.toISOString(),
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    };

    this.connections.set(connectionId, connection);
    this.syncToLocalStorage();
    this.notify();
    return connection;
  }

  /**
   * Instantly Revokes a Customer Connection — Terminating Access in < 1 Second
   */
  static revokeConnection({
    connectionId,
    tenantId,
    revokedByOwnerId,
    reason,
  }: {
    connectionId: string;
    tenantId: string;
    revokedByOwnerId: string;
    reason: string;
  }): CustomerSystemConnection {
    const conn = this.connections.get(connectionId);
    if (!conn) {
      throw new Error(`CONNECTION_NOT_FOUND: Customer connection '${connectionId}' does not exist.`);
    }
    if (conn.tenant_id !== tenantId) {
      throw new Error(`TENANT_ACCESS_VIOLATION: Tenant '${tenantId}' cannot mutate connection belonging to '${conn.tenant_id}'.`);
    }

    const now = new Date().toISOString();
    conn.connection_status = 'REVOKED';
    conn.revoked_at = now;
    conn.revoked_by = revokedByOwnerId;
    conn.revocation_reason = reason;
    conn.updated_at = now;

    this.connections.set(connectionId, conn);
    this.syncToLocalStorage();
    this.notify();
    return conn;
  }

  /**
   * Updates an existing Customer Connection
   */
  static updateConnection({
    connectionId,
    tenantId,
    connectionName,
    endpointUrl,
    allowedEntityScopes,
    accessMode,
  }: {
    connectionId: string;
    tenantId: string;
    connectionName?: string;
    endpointUrl?: string;
    allowedEntityScopes?: string[];
    accessMode?: 'READ_ONLY' | 'READ_WRITE';
  }): CustomerSystemConnection {
    this.syncFromLocalStorage();
    const conn = this.connections.get(connectionId);
    if (!conn) {
      throw new Error(`CONNECTION_NOT_FOUND: Customer connection '${connectionId}' does not exist.`);
    }

    if (connectionName) conn.connection_name = connectionName;
    if (endpointUrl) conn.endpoint_url = endpointUrl;
    if (allowedEntityScopes) conn.allowed_entity_scopes = allowedEntityScopes;
    if (accessMode) conn.access_mode = accessMode;
    conn.updated_at = new Date().toISOString();

    this.connections.set(connectionId, conn);
    this.syncToLocalStorage();
    this.notify();
    return conn;
  }

  /**
   * Deletes a Customer Connection completely
   */
  static deleteConnection(connectionId: string): void {
    this.syncFromLocalStorage();
    this.connections.delete(connectionId);
    this.syncToLocalStorage();
    this.notify();
  }

  /**
   * Enforces Constitutional Boundary: Developer is NEVER allowed access to Customer Data or Connection
   */
  static assertDeveloperAccessDenied(connectionId: string, actorId: string): void {
    const conn = this.connections.get(connectionId);
    if (!conn) return;

    // Check if actor belongs to developer organization
    const connector = REGISTERED_CONNECTORS.find(c => c.connector_id === conn.connector_id);
    if (connector && (actorId.includes('dev-') || actorId === connector.developer_org_id)) {
      throw new Error(`CONSTITUTIONAL_VIOLATION: Developer '${actorId}' is strictly prohibited from accessing Customer System Connection '${connectionId}' or Customer Data.`);
    }
  }

  /**
   * Validates if a Customer Connection is currently active and authorized
   */
  static validateConnectionActive(connectionId: string, tenantId: string): { isValid: boolean; reason?: string } {
    const conn = this.connections.get(connectionId);
    if (!conn) {
      return { isValid: false, reason: 'CONNECTION_NOT_FOUND' };
    }
    if (conn.tenant_id !== tenantId) {
      return { isValid: false, reason: 'TENANT_MISMATCH' };
    }
    if (conn.connection_status !== 'ACTIVE') {
      return { isValid: false, reason: `CONNECTION_STATUS_${conn.connection_status}` };
    }
    if (new Date(conn.authorization_expires_at).getTime() < Date.now()) {
      return { isValid: false, reason: 'AUTHORIZATION_EXPIRED' };
    }
    return { isValid: true };
  }

  /**
   * Lists connections for a given tenant
   */
  static listConnectionsByTenant(tenantId: string): CustomerSystemConnection[] {
    return Array.from(this.connections.values()).filter(c => c.tenant_id === tenantId);
  }

  /**
   * Alias for listConnectionsByTenant
   */
  static listCustomerConnections(tenantId: string): CustomerSystemConnection[] {
    return this.listConnectionsByTenant(tenantId);
  }

  // ── APPROVAL REQUEST WORKFLOW ENGINE ──────────────────────────

  /**
   * Submits a new integration connection approval request from Developer Wizard A
   */
  static submitApprovalRequest(req: Omit<IntegrationApprovalRequest, 'status' | 'submittedAt'>): IntegrationApprovalRequest {
    this.syncFromLocalStorage();
    const newReq: IntegrationApprovalRequest = {
      ...req,
      status: 'WAITING_APPROVAL',
      submittedAt: new Date().toISOString(),
    };
    this.approvalRequests.set(newReq.requestId, newReq);
    this.syncToLocalStorage();
    this.notify();
    return newReq;
  }

  /**
   * Gets a single approval request by ID
   */
  static getApprovalRequest(requestId: string): IntegrationApprovalRequest | undefined {
    this.syncFromLocalStorage();
    return this.approvalRequests.get(requestId);
  }

  /**
   * Lists all connection approval requests for Organization Admin Inbox
   */
  static listApprovalRequests(): IntegrationApprovalRequest[] {
    this.syncFromLocalStorage();
    return Array.from(this.approvalRequests.values()).sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
  }

  /**
   * Approves a pending connection request by Organization Admin
   */
  static approveRequest(requestId: string, approverId: string = 'Organization Admin (BD-CONNECT Governance)'): IntegrationApprovalRequest {
    this.syncFromLocalStorage();
    const req = this.approvalRequests.get(requestId);
    if (!req) {
      throw new Error(`APPROVAL_REQ_NOT_FOUND: Request '${requestId}' not found.`);
    }
    req.status = 'APPROVED';
    req.approvedAt = new Date().toISOString();
    req.approvedBy = approverId;
    this.approvalRequests.set(requestId, req);

    // Automatically provision active CustomerSystemConnection
    const newConnId = `conn-auto-${Date.now().toString(36)}`;
    const newConn: CustomerSystemConnection = {
      connection_id: newConnId,
      tenant_id: 'cmp-alnoor-hospital',
      domain_id: 'domain-hr-01',
      connection_name: req.systemName,
      system_type: req.systemType as any,
      connector_id: 'conn-dev-sap-hr-v2',
      connector_version: 'v1.0.0',
      endpoint_url: 'https://sandbox.dev.internal/api/v1',
      allowed_entity_scopes: [req.requestedScope],
      connection_status: 'ACTIVE',
      connection_contract_version: 'v1.0.0',
      mapping_version: 'v1.0.0',
      authorization_version: 1,
      source_authorization_ref: `AUTH-GRANT-${req.requestId.replace('#', '')}`,
      authorized_by_owner_id: approverId,
      authorized_at: new Date().toISOString(),
      authorization_expires_at: new Date(Date.now() + 365 * 86400000).toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    this.connections.set(newConnId, newConn);
    this.syncToLocalStorage();
    this.notify();

    return req;
  }

  /**
   * Records a reminder notification for a pending approval request.
   * Called every 6 hours by the scheduler in the UI layer.
   */
  static sendReminder(requestId: string): IntegrationApprovalRequest | undefined {
    this.syncFromLocalStorage();
    const req = this.approvalRequests.get(requestId);
    if (!req || req.status !== 'WAITING_APPROVAL') return req;

    const now = new Date().toISOString();
    req.notificationsCount = (req.notificationsCount || 0) + 1;
    if (!req.firstReminderSentAt) req.firstReminderSentAt = now;
    req.lastReminderSentAt = now;
    // Next reminder in 6 hours
    req.nextReminderAt = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
    this.approvalRequests.set(requestId, req);
    this.syncToLocalStorage();
    this.notify();
    return req;
  }

  /**
   * Initializes the reminder timer for a newly-submitted request.
   * Sets firstReminderSentAt = now and notificationsCount = 1.
   */
  static initializeFirstReminder(requestId: string): void {
    this.syncFromLocalStorage();
    const req = this.approvalRequests.get(requestId);
    if (!req) return;
    if (req.notificationsCount) return; // already initialized
    const now = new Date().toISOString();
    req.notificationsCount = 1;
    req.firstReminderSentAt = now;
    req.lastReminderSentAt = now;
    req.nextReminderAt = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
    this.approvalRequests.set(requestId, req);
    this.syncToLocalStorage();
    this.notify();
  }

  /**
   * Returns human-readable notification stats for a request.
   */
  static getNotificationStats(requestId: string): {
    count: number;
    firstSentAt: string | null;
    lastSentAt: string | null;
    nextAt: string | null;
    waitingDurationHours: number;
  } {
    this.syncFromLocalStorage();
    const req = this.approvalRequests.get(requestId);
    if (!req) return { count: 0, firstSentAt: null, lastSentAt: null, nextAt: null, waitingDurationHours: 0 };
    const waitingMs = Date.now() - new Date(req.submittedAt).getTime();
    return {
      count: req.notificationsCount || 0,
      firstSentAt: req.firstReminderSentAt || null,
      lastSentAt: req.lastReminderSentAt || null,
      nextAt: req.nextReminderAt || null,
      waitingDurationHours: Math.round(waitingMs / (1000 * 60 * 60) * 10) / 10,
    };
  }

  /**
   * Rejects a pending connection request by Organization Admin
   */
  static rejectRequest(requestId: string, reason: string = 'Scope or system not authorized'): IntegrationApprovalRequest {
    this.syncFromLocalStorage();
    const req = this.approvalRequests.get(requestId);
    if (!req) {
      throw new Error(`APPROVAL_REQ_NOT_FOUND: Request '${requestId}' not found.`);
    }
    req.status = 'REJECTED';
    req.rejectionReason = reason;
    this.approvalRequests.set(requestId, req);
    this.syncToLocalStorage();
    this.notify();
    return req;
  }

  /**
   * Resets connections map to initial seed data state (for test setup)
   */
  static resetToSeedData() {
    this.connections.clear();
    const seedConnection: CustomerSystemConnection = {
      connection_id: 'conn-alnoor-sap-prod',
      tenant_id: 'cmp-alnoor-hospital',
      domain_id: 'domain-hr-01',
      connection_name: 'اتصال نظام SAP HR — خادم مستشفى النور الرئيسي',
      system_type: 'SAP_S4HANA',
      connector_id: 'conn-dev-sap-hr-v2',
      connector_version: 'v2.1.0',
      endpoint_url: 'https://sap-prd.alnoor-hospital.sa/sap/bc/srt/rfc/sap/',
      allowed_entity_scopes: ['A_Employee', 'A_WorkSchedule'],
      connection_status: 'ACTIVE',
      connection_contract_version: 'v1.0.0',
      mapping_version: 'v1.2.0',
      authorization_version: 1,
      source_authorization_ref: 'AUTH-GRANT-ALNOOR-SAP-001',
      authorized_by_owner_id: 'owner-dr-almansour',
      authorized_at: '2026-09-01T08:00:00Z',
      authorization_expires_at: '2027-09-01T08:00:00Z',
      created_at: '2026-09-01T08:00:00Z',
      updated_at: '2026-09-01T08:00:00Z',
    };
    this.connections.set(seedConnection.connection_id, seedConnection);
  }

  /**
   * Clears state (for test setup)
   */
  static resetForTesting() {
    this.connections.clear();
  }
}

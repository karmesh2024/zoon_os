/**
 * Zoon Enterprise AI OS v3.2 — E1-E4 Sovereign Store Schemas & Boundary Models
 * Defines strict Zod Schemas for Mother Core Sovereign Store, Developer Store,
 * Business Domain Store, and Connect Integration Store (with Secret Vault isolation).
 *
 * Path: src/core/mother-core/sovereign-store-schema.ts
 */

import { z } from 'zod';
import { assertZeroPIIBoundary } from './sovereign-data-ownership-contract';

// ── E1: MOTHER CORE SOVEREIGN STORE SCHEMAS ────────────────────────────

// 1. Developer Company & Identity Record
export const DeveloperCompanyRecordSchema = z.object({
  company_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  company_name: z.string().min(1),
  commercial_registration_no: z.string().optional(),
  country_code: z.string().length(2).default('SA'),
  verified_status: z.enum(['UNVERIFIED', 'PENDING', 'VERIFIED', 'SUSPENDED']),
  created_at: z.string().datetime(),
}).strict();

export type DeveloperCompanyRecord = z.infer<typeof DeveloperCompanyRecordSchema>;

export const DeveloperIdentityRecordSchema = z.object({
  developer_id: z.string().min(1),
  schema_version: z.literal('3.2'),
  company_id: z.string().uuid(),
  email_hash: z.string().min(1), // Pseudonymized hash - zero raw PII
  role: z.enum(['ADMIN', 'LEAD_DEVELOPER', 'DEVELOPER', 'AUDITOR']),
  license_id: z.string().uuid(),
  created_at: z.string().datetime(),
}).strict();

export type DeveloperIdentityRecord = z.infer<typeof DeveloperIdentityRecordSchema>;

// 2. Sovereign Product Registry & Release Records
export const ProductRegistryRecordSchema = z.object({
  product_id: z.string().min(1),
  schema_version: z.literal('3.2'),
  developer_id: z.string().min(1),
  company_id: z.string().uuid(),
  product_name: z.string().min(1),
  category: z.enum(['PROCUREMENT', 'FINANCE', 'LEGAL', 'SUPPLY_CHAIN', 'HR', 'CUSTOM']),
  certification_status: z.enum(['COMMUNITY', 'VERIFIED', 'CERTIFIED', 'ENTERPRISE_CERTIFIED']),
  created_at: z.string().datetime(),
}).strict();

export type ProductRegistryRecord = z.infer<typeof ProductRegistryRecordSchema>;

export const ProductReleaseRecordSchema = z.object({
  release_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  product_id: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  artifact_id: z.string().uuid(),
  content_sha256: z.string().length(64),
  ed25519_signature: z.string().min(1),
  release_channel: z.enum(['STABLE', 'BETA', 'DEV_PREVIEW', 'ENTERPRISE_PRIVATE']),
  minimum_runtime_version: z.string().default('3.2.0'),
  published_at: z.string().datetime(),
  developer_id: z.string().min(1).optional(),
  company_id: z.string().uuid().optional(),
}).strict();

export type ProductReleaseRecord = z.infer<typeof ProductReleaseRecordSchema>;

// 3. Customer Organization & Deployment Authority
export const CustomerOrganizationRecordSchema = z.object({
  customer_org_id: z.string().min(1), // Anonymous PII-free ID e.g. cust_org_acme_99
  schema_version: z.literal('3.2'),
  tenant_id: z.string().min(1),
  organization_type: z.enum(['ENTERPRISE', 'GOVERNMENT', 'SMB', 'STARTUP']),
  status: z.enum(['ACTIVE', 'TRIAL', 'SUSPENDED', 'EXPIRED']),
  created_at: z.string().datetime(),
}).strict();

export type CustomerOrganizationRecord = z.infer<typeof CustomerOrganizationRecordSchema>;

export const CustomerDeploymentAuthoritySchema = z.object({
  deployment_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  customer_org_id: z.string().min(1),
  tenant_id: z.string().min(1),
  product_id: z.string().min(1),
  release_id: z.string().uuid(),
  artifact_id: z.string().uuid(),
  environment: z.enum(['PRODUCTION', 'STAGING', 'SANDBOX']),
  commercial_status: z.enum(['ACTIVE', 'GRACE', 'SUSPENDED', 'EXPIRED']),
  security_status: z.enum(['CLEAR', 'FLAGGED', 'REVOKED']),
  expires_at: z.string().datetime(),
  mother_core_signature: z.string().min(1),
}).strict();

export type CustomerDeploymentAuthority = z.infer<typeof CustomerDeploymentAuthoritySchema>;

// ── E4: CONNECT INTEGRATION STORE SCHEMAS (SECRET ISOLATION) ─────────

// Strict Connection Schema - Rejects raw passwords, API keys, or raw tokens
export const ConnectionStoreRecordSchema = z.object({
  connection_id: z.string().uuid(),
  schema_version: z.literal('3.2'),
  customer_org_id: z.string().min(1),
  tenant_id: z.string().min(1),
  connection_name: z.string().min(1),
  integration_method: z.enum(['REST_API', 'SOAP_WS', 'POSTGRES_DB', 'SAP_RFC', 'SFTP_SSH']),
  endpoint_url: z.string().url(),
  scope: z.array(z.string()),
  // CRITICAL SECRET VAULT ISOLATION RULE:
  // Must store credential_reference ONLY (e.g. 'cred_ref_vault_9981').
  // Direct raw secrets (password, api_key) are REJECTED!
  credential_reference: z.string().regex(/^cred_ref_[a-zA-Z0-9_-]+$/, {
    message: 'credential_reference must be a valid Vault reference ID starting with cred_ref_',
  }),
  status: z.enum(['AUTHORIZED', 'PENDING_APPROVAL', 'SUSPENDED', 'REVOKED']),
  created_by: z.string().min(1),
  approved_by: z.string().min(1),
  approved_at: z.string().datetime(),
}).strict();

export type ConnectionStoreRecord = z.infer<typeof ConnectionStoreRecordSchema>;

// ── STORE VALIDATION & SECRET ISOLATION HELPERS ──────────────────────

export function validateConnectionStoreRecord(input: unknown): {
  success: boolean;
  data?: ConnectionStoreRecord;
  error?: string;
} {
  // 1. Check Zero-PII & Secret Isolation boundary
  const piiCheck = assertZeroPIIBoundary(input);
  if (!piiCheck.allowed) {
    return { success: false, error: piiCheck.violationReason };
  }

  // 2. Parse strict Zod Schema
  const res = ConnectionStoreRecordSchema.safeParse(input);
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
}

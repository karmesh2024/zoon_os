/**
 * Zoon Enterprise AI OS v3.2 — E0 Sovereign Data Constitution & Ownership Contract
 * Constitutional Law & Zero-PII Boundary Guard for Zoon Ecosystem Layers
 *
 * Rule: Control travels — Data does not.
 * Rule: Mother Core may know that an execution occurred; it must not require the customer's operational payload to decide whether the licensed capability may execute.
 *
 * Path: src/core/mother-core/sovereign-data-ownership-contract.ts
 */

import { z } from 'zod';

// ── 1. SOVEREIGN DATA DOMAINS ─────────────────────────────────────────
export const SovereignDataDomainSchema = z.enum([
  'MOTHER_CORE_SOVEREIGN',
  'DEVELOPER_WORKSPACE',
  'BUSINESS_DOMAIN',
  'CONNECT_INTEGRATION',
  'CUSTOMER_OPERATIONAL',
]);

export type SovereignDataDomain = z.infer<typeof SovereignDataDomainSchema>;

// ── 2. DATA OWNERSHIP CLASSIFICATION ─────────────────────────────────
export const SovereignDataOwnerSchema = z.enum([
  'ZOON_MOTHER_CORE',
  'DEVELOPER',
  'BUSINESS_ORGANIZATION',
  'CUSTOMER',
]);

export type SovereignDataOwner = z.infer<typeof SovereignDataOwnerSchema>;

export const PiiClassificationSchema = z.enum([
  'ZERO_PII',
  'ANONYMIZED_TELEMETRY',
  'STRICT_CUSTOMER_PRIVATE',
  'SECRET_VAULT_ONLY',
]);

export type PiiClassification = z.infer<typeof PiiClassificationSchema>;

export const DataOwnershipRuleSchema = z.object({
  rule_id: z.string().uuid(),
  data_type_key: z.string().min(1),
  domain: SovereignDataDomainSchema,
  owner: SovereignDataOwnerSchema,
  allowed_target_stores: z.array(z.string()),
  pii_classification: PiiClassificationSchema,
  description: z.string(),
}).strict();

export type DataOwnershipRule = z.infer<typeof DataOwnershipRuleSchema>;

// ── 3. CONSTITUTIONAL MATRIX OF DATA BOUNDARIES ──────────────────────
export class SovereignDataConstitution {
  public static readonly CANONICAL_RULES: DataOwnershipRule[] = [

    {
      rule_id: '10000000-0000-0000-0000-000000000001',
      data_type_key: 'SOVEREIGN_LICENSE_IDENTITY',
      domain: 'MOTHER_CORE_SOVEREIGN',
      owner: 'ZOON_MOTHER_CORE',
      allowed_target_stores: ['mother_core_sovereign_store'],
      pii_classification: 'ZERO_PII',
      description: 'الهوية التجارية والتنظيمية للتراخيص والاستحقاقات السيادية',
    },
    {
      rule_id: '10000000-0000-0000-0000-000000000002',
      data_type_key: 'SIGNED_ARTIFACT_METADATA',
      domain: 'MOTHER_CORE_SOVEREIGN',
      owner: 'ZOON_MOTHER_CORE',
      allowed_target_stores: ['mother_core_sovereign_store', 'product_release_registry'],
      pii_classification: 'ZERO_PII',
      description: 'بصمات وسجلات Provenance للحزم الصادرة الموقعة تشفيرياً',
    },
    {
      rule_id: '10000000-0000-0000-0000-000000000003',
      data_type_key: 'DEVELOPER_DRAFT_WORKSPACE',
      domain: 'DEVELOPER_WORKSPACE',
      owner: 'DEVELOPER',
      allowed_target_stores: ['developer_local_repo', 'developer_db'],
      pii_classification: 'ZERO_PII',
      description: 'مسودات وتصاميم الوكلاء والأسراب الخاصة بالمطور',
    },
    {
      rule_id: '10000000-0000-0000-0000-000000000004',
      data_type_key: 'BUSINESS_REQUIREMENT_POLICY',
      domain: 'BUSINESS_DOMAIN',
      owner: 'BUSINESS_ORGANIZATION',
      allowed_target_stores: ['business_domain_db'],
      pii_classification: 'ZERO_PII',
      description: 'احتياجات وسياسات الأعمال المحددة للمؤسسة',
    },
    {
      rule_id: '10000000-0000-0000-0000-000000000005',
      data_type_key: 'CONNECTION_METADATA',
      domain: 'CONNECT_INTEGRATION',
      owner: 'CUSTOMER',
      allowed_target_stores: ['connect_integration_store'],
      pii_classification: 'ZERO_PII',
      description: 'بيانات وصف نقاط الاتصال دون تخزين الأسرار الخام',
    },
    {
      rule_id: '10000000-0000-0000-0000-000000000006',
      data_type_key: 'CONNECTION_RAW_CREDENTIAL',
      domain: 'CONNECT_INTEGRATION',
      owner: 'CUSTOMER',
      allowed_target_stores: ['secret_vault_only'],
      pii_classification: 'SECRET_VAULT_ONLY',
      description: 'مفاتيح وكلمات مرور الاتصال المعزولة داخل Secret Vault',
    },
    {
      rule_id: '10000000-0000-0000-0000-000000000007',
      data_type_key: 'CUSTOMER_OPERATIONAL_TRANSACTION',
      domain: 'CUSTOMER_OPERATIONAL',
      owner: 'CUSTOMER',
      allowed_target_stores: ['customer_erp_db', 'customer_private_runtime'],
      pii_classification: 'STRICT_CUSTOMER_PRIVATE',
      description: 'بيانات المعاملات المالية والمشتريات والملفات والموظفين في بيئة العميل',
    },
  ];
}

// ── 4. FORBIDDEN OPERATIONAL & PII KEYS FOR MOTHER CORE ───────────────
const FORBIDDEN_OPERATIONAL_KEYS = new Set([
  'purchase_order',
  'purchase_orders',
  'po_number',
  'po_amount',
  'invoice_amount',
  'vendor_name',
  'supplier_name',
  'employee_name',
  'employee_salary',
  'payroll_data',
  'customer_password',
  'db_password',
  'api_secret',
  'raw_prompt',
  'chat_content',
  'credit_card',
  'ssn',
  'tax_id',
  'customer_pii',
  'customer_payload',
]);

// ── 5. ZERO-PII BOUNDARY ASSERTS & VERIFICATION ───────────────────────

export interface PiiBoundaryVerificationResult {
  allowed: boolean;
  violationReason?: string;
  detectedForbiddenKeys?: string[];
}

/**
 * Recursively inspects a data record intended for Mother Core Store.
 * Rejects any record containing customer operational transactions, PII, or raw secrets.
 */
export function assertZeroPIIBoundary(record: unknown): PiiBoundaryVerificationResult {
  if (record === null || typeof record !== 'object') {
    return { allowed: true };
  }

  const detectedForbiddenKeys: string[] = [];

  function inspectObject(obj: any, path = '') {
    if (obj === null || typeof obj !== 'object') return;

    for (const key of Object.keys(obj)) {
      const currentPath = path ? `${path}.${key}` : key;
      const lowerKey = key.toLowerCase();

      if (FORBIDDEN_OPERATIONAL_KEYS.has(lowerKey)) {
        detectedForbiddenKeys.push(currentPath);
      }

      // Check nested objects/arrays or serialized JSON string payloads
      const val = obj[key];
      if (typeof val === 'object' && val !== null) {
        inspectObject(val, currentPath);
      } else if (typeof val === 'string' && (val.trim().startsWith('{') || val.trim().startsWith('['))) {
        try {
          const parsed = JSON.parse(val);
          if (typeof parsed === 'object' && parsed !== null) {
            inspectObject(parsed, currentPath);
          }
        } catch {
          // ignore non-json strings
        }
      }
    }
  }

  inspectObject(record);

  if (detectedForbiddenKeys.length > 0) {
    return {
      allowed: false,
      violationReason: `CONSTITUTIONAL_VIOLATION [E0]: Mother Core is strictly forbidden from storing customer operational payloads or secrets. Violation detected at keys: ${detectedForbiddenKeys.join(
        ', '
      )}`,
      detectedForbiddenKeys,
    };
  }

  return { allowed: true };
}

/**
 * Validates whether a data record's domain matches the target store boundary.
 */
export function validateDomainOwnershipBoundary(
  domain: SovereignDataDomain,
  targetStore: string
): { allowed: boolean; reason: string } {
  if (targetStore === 'mother_core_sovereign_store' && domain === 'CUSTOMER_OPERATIONAL') {
    return {
      allowed: false,
      reason: `CONSTITUTIONAL_DENIED [E0]: Customer operational data must NEVER cross into Mother Core store.`,
    };
  }

  if (targetStore === 'mother_core_sovereign_store' && domain !== 'MOTHER_CORE_SOVEREIGN') {
    return {
      allowed: false,
      reason: `BOUNDARY_DENIED: Target store 'mother_core_sovereign_store' only accepts 'MOTHER_CORE_SOVEREIGN' domain records. Received domain: '${domain}'.`,
    };
  }

  return { allowed: true, reason: 'Boundary ownership check passed' };
}


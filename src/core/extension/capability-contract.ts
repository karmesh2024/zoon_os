import { ExtensionManifest, validateManifestStructure } from './manifest-schema';

export interface InvocationVerificationRequest {
  manifest: unknown;
  developer_signature_valid: boolean;
  artifact_digest_matches: boolean;
  requested_capability: string;
  requested_operation: 'READ' | 'WRITE' | 'EXECUTE';
  requested_fields: string[];
  tenant_residency: 'SAUDI_ONLY' | 'EU_ONLY' | 'US_ONLY' | 'ANY_SECURE';
  target_sandbox_region: 'US' | 'EU' | 'SAUDI_LOCAL';
}

export interface InvocationVerificationResult {
  allowed: boolean;
  status: 'ADMITTED' | 'DENIED' | 'REJECTED';
  error_code?: string;
  message?: string;
  filtered_fields?: string[];
}

/**
 * Known Global System Capabilities Registry (Registered in Core)
 */
export const KNOWN_SYSTEM_CAPABILITIES = new Set([
  'procurement.supplier_delay_analysis',
  'finance.currency_exchange_calculator',
  'inventory.stock_level_evaluator',
]);

export class CapabilityContractManager {
  /**
   * Evaluates a full invocation request against the Extension Manifest and Zoon Core Security Policy.
   */
  static verifyInvocation(req: InvocationVerificationRequest): InvocationVerificationResult {
    // 1. Check Developer Signature & Provenance
    if (!req.developer_signature_valid) {
      return {
        allowed: false,
        status: 'REJECTED',
        error_code: 'INVALID_DEVELOPER_SIGNATURE',
        message: 'Admission Rejected: Developer signature is invalid or revoked.',
      };
    }

    if (!req.artifact_digest_matches) {
      return {
        allowed: false,
        status: 'REJECTED',
        error_code: 'MANIFEST_DIGEST_MISMATCH',
        message: 'Admission Rejected: Manifest/Artifact SHA-256 digest mismatch.',
      };
    }

    // 2. Validate Manifest Structure
    const manifestResult = validateManifestStructure(req.manifest);
    if (!manifestResult.valid || !manifestResult.manifest) {
      return {
        allowed: false,
        status: 'REJECTED',
        error_code: 'INVALID_MANIFEST_STRUCTURE',
        message: `Manifest Validation Failed: ${manifestResult.error}`,
      };
    }

    const manifest: ExtensionManifest = manifestResult.manifest;

    // 3. Check Known Capability Registry
    if (!KNOWN_SYSTEM_CAPABILITIES.has(req.requested_capability)) {
      return {
        allowed: false,
        status: 'DENIED',
        error_code: 'UNKNOWN_CAPABILITY',
        message: `Capability ${req.requested_capability} is not a recognized Zoon Core system capability.`,
      };
    }

    // 4. Check Capability Declaration in Manifest
    const declaredCap = manifest.capabilities.find(c => c.capability_id === req.requested_capability);
    if (!declaredCap) {
      return {
        allowed: false,
        status: 'DENIED',
        error_code: 'UNDECLARED_CAPABILITY_INVOCATION',
        message: `Extension ${manifest.extension_id} did not declare capability ${req.requested_capability} in manifest.`,
      };
    }

    // 5. Check Operation Authorization
    if (declaredCap.operation !== req.requested_operation) {
      return {
        allowed: false,
        status: 'DENIED',
        error_code: 'UNAUTHORIZED_WRITE_OPERATION',
        message: `Operation ${req.requested_operation} not permitted. Declared operation is ${declaredCap.operation}.`,
      };
    }

    // 6. Check Field-Level Access Control (Data Minimization)
    const undeclaredFields = req.requested_fields.filter(f => !declaredCap.fields.includes(f));
    if (undeclaredFields.length > 0) {
      return {
        allowed: false,
        status: 'DENIED',
        error_code: 'UNDECLARED_FIELD_ACCESS',
        message: `Field access denied: Requested undeclared fields [${undeclaredFields.join(', ')}].`,
      };
    }

    // Check cross-tenant or system secret field access requests
    const forbiddenField = req.requested_fields.find(
      f => f.includes('tenant_id') || f.includes('password') || f.includes('secret') || f.includes('token')
    );
    if (forbiddenField) {
      return {
        allowed: false,
        status: 'DENIED',
        error_code: 'CROSS_TENANT_OR_RAW_SECRET_FIELD_REQUEST',
        message: `Forbidden field access requested: ${forbiddenField}`,
      };
    }

    // 7. Check Data Residency Conflict
    if (req.tenant_residency === 'SAUDI_ONLY' && req.target_sandbox_region !== 'SAUDI_LOCAL') {
      return {
        allowed: false,
        status: 'DENIED',
        error_code: 'RESIDENCY_POLICY_CONFLICT',
        message: `Residency policy conflict: Tenant SAUDI_ONLY cannot execute in ${req.target_sandbox_region}`,
      };
    }

    // SUCCESS: Allowed post-resolution under Least Privilege Contract
    return {
      allowed: true,
      status: 'ADMITTED',
      filtered_fields: req.requested_fields,
    };
  }
}

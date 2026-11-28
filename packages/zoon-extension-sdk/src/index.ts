/**
 * Official Zoon Enterprise AI OS Developer Extension SDK v1.0.0
 */

export type SystemType = 'SAP_S4HANA' | 'WORKDAY' | 'ORACLE_EBS' | 'CUSTOM_CERTIFIED';

export interface ConnectorManifest {
  connector_id: string;
  name: string;
  version: string;
  developer_org_id: string;
  system_type: SystemType;
  supported_entities: string[];
  entry_point: string;
  permissions_requested: string[];
}

export interface CapabilitySpec {
  capability_id: string;
  name: string;
  description: string;
  category: 'HR' | 'FINANCE' | 'PROCUREMENT' | 'OPERATIONS';
  input_schema: Record<string, any>;
  output_schema: Record<string, any>;
}

export interface ManifestValidationResult {
  valid: boolean;
  errors: string[];
}

export function defineConnectorManifest(manifest: ConnectorManifest): ConnectorManifest {
  const result = validateManifest(manifest);
  if (!result.valid) {
    throw new Error(`SDK_MANIFEST_VALIDATION_FAILED: ${result.errors.join('; ')}`);
  }
  return manifest;
}

export function validateManifest(manifest: Partial<ConnectorManifest>): ManifestValidationResult {
  const errors: string[] = [];

  if (!manifest.connector_id || typeof manifest.connector_id !== 'string') {
    errors.push("Missing required field 'connector_id'");
  }
  if (!manifest.name || typeof manifest.name !== 'string') {
    errors.push("Missing required field 'name'");
  }
  if (!manifest.version || typeof manifest.version !== 'string') {
    errors.push("Missing required field 'version'");
  }
  if (!manifest.developer_org_id) {
    errors.push("Missing required field 'developer_org_id'");
  }
  if (!manifest.system_type) {
    errors.push("Missing required field 'system_type'");
  }
  if (!Array.isArray(manifest.supported_entities) || manifest.supported_entities.length === 0) {
    errors.push("Field 'supported_entities' must be a non-empty array");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function defineCapabilitySpec(spec: CapabilitySpec): CapabilitySpec {
  if (!spec.capability_id || !spec.name) {
    throw new Error("SDK_CAPABILITY_SPEC_INVALID: 'capability_id' and 'name' are required.");
  }
  return spec;
}

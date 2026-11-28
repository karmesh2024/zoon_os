/**
 * Zoon OS — Artifact Safety Scanner Engine (Constitutional Hardening)
 * 📁 src/core/orchestration/artifact-safety-scanner.ts
 *
 * Scans Workflow/Swarm exported JSON artifacts for forbidden deployment bindings,
 * customer credentials, runtime tokens, and secrets.
 * Enforces the constitutional rule:
 * Product Artifacts / Templates MUST ONLY contain *_ref + *_version.
 * Deployment / Runtime ONLY may contain *_binding / bound_*.
 */

export interface ArtifactSafetyScanResult {
  passed: boolean;
  cleanArtifact: boolean;
  violations: Array<{
    path: string;
    forbiddenKeyOrValue: string;
    reason: string;
  }>;
  summary: string;
}

// Semantic Denylist for Product Templates and Exported Artifacts
export const FORBIDDEN_SEMANTIC_KEYS = [
  'bound_agent_key',
  'bound_connection_id',
  'customer_connection_id',
  'customer_credentials',
  'customer_tenant_id',
  'runtime_token',
  'customer_binding',
  'deployment_binding',
  'authorization_grant',
  'customer_secret',
  'customer_specific_resource_id',
  'wildcard_customer_scope',
  'tenant_id',
  'private_key',
  'api_secret',
];

export const FORBIDDEN_SECRET_PREFIXES = ['sk_live_', 'sk_test_', 'ghp_', 'xoxb-', 'eyJhbGciOi'];

export class ArtifactSafetyScanner {
  /**
   * Scans any JSON object or stringified JSON artifact before export or certification.
   */
  static scan(artifact: Record<string, any> | string): ArtifactSafetyScanResult {
    const violations: Array<{ path: string; forbiddenKeyOrValue: string; reason: string }> = [];

    let payload: Record<string, any>;
    if (typeof artifact === 'string') {
      try {
        payload = JSON.parse(artifact);
      } catch (err: any) {
        return {
          passed: false,
          cleanArtifact: false,
          violations: [{ path: 'root', forbiddenKeyOrValue: 'JSON_PARSE_ERROR', reason: 'Failed to parse JSON string.' }],
          summary: 'FAILED: Invalid JSON payload.',
        };
      }
    } else {
      payload = artifact;
    }

    // Recursive Inspection
    function inspect(node: any, currentPath: string) {
      if (!node || typeof node !== 'object') return;

      if (Array.isArray(node)) {
        node.forEach((item, idx) => inspect(item, `${currentPath}[${idx}]`));
        return;
      }

      for (const [key, value] of Object.entries(node)) {
        const fullPath = currentPath ? `${currentPath}.${key}` : key;
        const normalizedKey = key.toLowerCase();

        // 1. Check Key against Semantic Denylist
        for (const forbiddenKey of FORBIDDEN_SEMANTIC_KEYS) {
          if (normalizedKey === forbiddenKey || normalizedKey.includes(forbiddenKey)) {
            violations.push({
              path: fullPath,
              forbiddenKeyOrValue: key,
              reason: `Forbidden semantic field '${key}' detected in template artifact. Runtime/Customer bindings are strictly forbidden in product templates.`,
            });
          }
        }

        // 2. Check Key patterns like bound_* or *_binding
        if (normalizedKey.startsWith('bound_') || normalizedKey.endsWith('_binding')) {
          violations.push({
            path: fullPath,
            forbiddenKeyOrValue: key,
            reason: `Binding field '${key}' detected. Product artifacts must use *_ref and *_version instead of bindings.`,
          });
        }

        // 3. Inspect String Values for Secret Prefixes
        if (typeof value === 'string') {
          for (const prefix of FORBIDDEN_SECRET_PREFIXES) {
            if (value.startsWith(prefix)) {
              violations.push({
                path: fullPath,
                forbiddenKeyOrValue: value.substring(0, 10) + '...',
                reason: `Potential credential/secret value detected matching prefix '${prefix}'.`,
              });
            }
          }
        } else if (typeof value === 'object' && value !== null) {
          inspect(value, fullPath);
        }
      }
    }

    inspect(payload, '');

    const passed = violations.length === 0;

    return {
      passed,
      cleanArtifact: passed,
      violations,
      summary: passed
        ? 'PASSED: Export artifact is clean and strictly contains product definitions without customer bindings or secrets.'
        : `FAILED: Found ${violations.length} safety violation(s) in template artifact.`,
    };
  }
}

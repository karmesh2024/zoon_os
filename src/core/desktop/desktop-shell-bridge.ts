/**
 * Zoon Enterprise AI OS v3.2 — Phase D10: Desktop Shell Bridge (IPC & Native Adapter)
 *
 * File: src/core/desktop/desktop-shell-bridge.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE:
 * - Bridges Native Desktop Shell (Tauri 2 / Electron IPC Main Process) with UI surface.
 * - Enforces zero-PII invariant across IPC boundary.
 * - Handles Golden Loop events: Login Handshake -> License Refresh -> Local Project Persistence -> Sandbox Run -> Artifact Export.
 */

import {
  DesktopApplicationType,
  DesktopLicense,
  DesktopEntitlementToken,
  DesktopOfflineMode,
  DesktopTrustState,
  DesktopConstitutionalContract,
  ZoonProductIdentity,
  DEVELOPER_PROFESSIONAL_ENTITLEMENTS,
} from './desktop-constitutional-contract';
import { MotherCoreAuthBridge, MotherCoreSovereignServiceMock } from './mother-core-auth-bridge';
import { DesktopWorkspaceStorageEngine, DesktopWorkspaceProject, LocalAgentDraft } from './desktop-workspace-storage';
import { DesktopSandboxExecutionEngine, SandboxExecutionResult } from './desktop-sandbox-engine';
import { DesktopArtifactCompiler, CompiledZoonPackage } from './desktop-artifact-compiler';
import { DesktopModelGateway, ModelDispatchResult } from './desktop-model-gateway';
import { DeviceIdentityEngine } from './device-identity-engine';
import { RealCryptoEngine, Ed25519KeyPair } from '../security/real-crypto-engine';

// ============================================================================
// 1. IPC RESPONSE INTERFACES
// ============================================================================

export interface DesktopShellResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: string;
}

export interface DesktopLoginResult {
  device_id: string;
  device_id_hash: string;
  trust_state: DesktopTrustState;
  offline_mode: DesktopOfflineMode;
  token?: DesktopEntitlementToken;
  product_identity: ZoonProductIdentity;
}

export interface LocalRunResult {
  execution_id: string;
  status: SandboxExecutionResult['status'];
  output?: unknown;
  duration_ms: number;
  model_response?: ModelDispatchResult;
}

// ============================================================================
// 2. DESKTOP SHELL BRIDGE ENGINE
// ============================================================================

export class DesktopShellBridge {
  private static activeDeviceId: string | null = null;
  private static activeLicense: DesktopLicense | null = null;
  private static activeIdentity: ZoonProductIdentity | null = null;

  /**
   * 2.1 Initial Launch Handshake: Registers device and authenticates with Mother Core
   */
  public static async handleLaunchHandshake(params: {
    owner_id: string;
    license: DesktopLicense;
    desktop_type: DesktopApplicationType;
    os_platform: 'windows' | 'macos' | 'linux';
  }): Promise<DesktopShellResponse<DesktopLoginResult>> {
    try {
      // 1. Register license in Mother Core simulator/remote
      MotherCoreSovereignServiceMock.registerLicense(params.license);

      // 2. Establish Device Trust
      const trustResult = MotherCoreAuthBridge.establishDeviceTrust({
        owner_id: params.owner_id,
        device_type: params.desktop_type,
        os_platform: params.os_platform,
        runtime_version: '1.0.0-v0.1',
      });

      this.activeDeviceId = trustResult.device_id;
      this.activeLicense = params.license;

      // 3. Sync Entitlements
      const syncResult = MotherCoreAuthBridge.syncEntitlements({
        device_id: trustResult.device_id,
        license: params.license,
        entitlementMatrix: DEVELOPER_PROFESSIONAL_ENTITLEMENTS as unknown as Record<string, unknown>,
      });

      // 4. Construct Product Identity
      const identity: ZoonProductIdentity = {
        product_type: params.desktop_type === 'DEVELOPER_DESKTOP' ? 'DEVELOPER' : 'BUSINESS',
        organization_id: `org_${params.owner_id}`,
        tenant_id: `tenant_${params.owner_id}`,
        device_id: trustResult.device_id,
        license_id: params.license.license_id,
        entitlement_token_id: syncResult.token?.token_id || 'offline_cached_token',
        release_version: '1.0.0-v0.1',
        product_channel: 'STABLE',
        capability_pack_ids: ['cap_agent_builder', 'cap_sandbox_engine'],
        policy_version: 'D10-POLICY-v0.1',
      };

      this.activeIdentity = identity;

      return {
        success: true,
        data: {
          device_id: trustResult.device_id,
          device_id_hash: trustResult.device_id_hash,
          trust_state: trustResult.trust_state,
          offline_mode: syncResult.offline_mode,
          token: syncResult.token,
          product_identity: identity,
        },
        timestamp: new Date().toISOString(),
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        error: errorMsg,
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * 2.2 Local Workspace IPC: Saves or updates a project locally
   */
  public static handleSaveProject(project: DesktopWorkspaceProject): DesktopShellResponse<DesktopWorkspaceProject> {
    try {
      if (!this.activeDeviceId) {
        throw new Error('DEVICE_UNAUTHENTICATED: Must perform launch handshake first.');
      }

      DesktopWorkspaceStorageEngine.saveProject(this.activeDeviceId, project);

      return {
        success: true,
        data: project,
        timestamp: new Date().toISOString(),
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        error: errorMsg,
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * 2.3 Sandbox Run IPC: Executes agent draft inside local sandbox with model gateway dispatch
   */
  public static async handleRunAgentInSandbox(params: {
    projectId: string;
    agentDraft: LocalAgentDraft;
    inputPrompt: string;
    modelId?: string;
  }): Promise<DesktopShellResponse<LocalRunResult>> {
    try {
      if (!this.activeDeviceId) {
        throw new Error('DEVICE_UNAUTHENTICATED: Must perform launch handshake first.');
      }

      // 1. Authorize capability via Mother Core Auth Bridge
      const authDecision = MotherCoreAuthBridge.evaluateCapabilityAccess({
        device_id: this.activeDeviceId,
        capability: 'sandbox_execution',
        isWriteOperation: false,
      });

      if (!authDecision.allowed) {
        throw new Error(`CAPABILITY_DENIED: ${authDecision.reason}`);
      }

      // 2. Dispatch model prompt via Model Gateway if model requested
      let modelRes: ModelDispatchResult | undefined;
      if (params.modelId) {
        modelRes = DesktopModelGateway.dispatch({
          device_id: this.activeDeviceId,
          model_id: params.modelId,
          prompt: params.inputPrompt,
        });
      }

      // 3. Run Agent in Sandbox
      const sandboxRes = DesktopSandboxExecutionEngine.executeSandbox({
        device_id: this.activeDeviceId,
        project_id: params.projectId,
        target_type: 'AGENT',
        target_id: params.agentDraft.id,
        input_prompt: params.inputPrompt,
      });

      return {
        success: sandboxRes.status === 'SUCCESS',
        data: {
          execution_id: sandboxRes.execution_id,
          status: sandboxRes.status,
          output: sandboxRes.output_text,
          duration_ms: sandboxRes.duration_ms,
          model_response: modelRes,
        },
        error: sandboxRes.block_reason,
        timestamp: new Date().toISOString(),
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        error: errorMsg,
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * 2.4 Package & Sign IPC: Compiles project into signed .zoon artifact
   */
  public static handleExportSignedPackage(params: {
    projectId: string;
    artifactName: string;
    version: string;
    developerKeyPair: Ed25519KeyPair;
    exportType?: 'STANDARD' | 'ENTERPRISE';
  }): DesktopShellResponse<CompiledZoonPackage> {
    try {
      if (!this.activeDeviceId) {
        throw new Error('DEVICE_UNAUTHENTICATED: Must perform launch handshake first.');
      }

      // Compile and sign package
      const pkg = DesktopArtifactCompiler.compileAndSignPackage({
        device_id: this.activeDeviceId,
        project_id: params.projectId,
        artifact_name: params.artifactName,
        version: params.version,
        developerKeyPair: params.developerKeyPair,
        exportType: params.exportType,
      });

      return {
        success: true,
        data: pkg,
        timestamp: new Date().toISOString(),
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        error: errorMsg,
        timestamp: new Date().toISOString(),
      };
    }
  }

  public static getActiveState(): { deviceId: string | null; licenseId: string | null; identity: ZoonProductIdentity | null } {
    return {
      deviceId: this.activeDeviceId,
      licenseId: this.activeLicense?.license_id || null,
      identity: this.activeIdentity,
    };
  }

  public static clearState(): void {
    this.activeDeviceId = null;
    this.activeLicense = null;
    this.activeIdentity = null;
  }
}

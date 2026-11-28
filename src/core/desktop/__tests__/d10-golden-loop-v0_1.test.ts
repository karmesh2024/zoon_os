/**
 * Zoon Enterprise AI OS v3.2 — Phase D10: Zoon Developer Desktop v0.1 Golden Loop Test Suite
 *
 * File: src/core/desktop/__tests__/d10-golden-loop-v0_1.test.ts
 */

import crypto from 'node:crypto';
import { DesktopShellBridge } from '../desktop-shell-bridge';
import { DesktopLicense } from '../desktop-constitutional-contract';
import { MotherCoreSovereignServiceMock } from '../mother-core-auth-bridge';
import { RealCryptoEngine } from '../../security/real-crypto-engine';
import { DesktopWorkspaceProject } from '../desktop-workspace-storage';

describe('Zoon Developer Desktop v0.1 — Golden Loop End-to-End Test Suite', () => {

  beforeEach(() => {
    DesktopShellBridge.clearState();
  });

  afterEach(() => {
    DesktopShellBridge.clearState();
  });

  test('Complete Golden Loop Journey (Launch -> Auth -> Save Project -> Sandbox Run -> Export Signed Package)', async () => {
    // 1. Setup Developer Keys & License issued by Mother Core
    const devKeyPair = RealCryptoEngine.generateEd25519KeyPair('dev_key_golden_loop');
    const owner_id = 'dev_acme_innovations';

    const license = MotherCoreSovereignServiceMock.issueSignedLicense({
      owner_id,
      plan: 'PROFESSIONAL',
      desktop_type: 'DEVELOPER_DESKTOP',
    });

    // 2. Step 1: Launch Handshake & Mother Core Auth
    const handshakeResponse = await DesktopShellBridge.handleLaunchHandshake({
      owner_id,
      license,
      desktop_type: 'DEVELOPER_DESKTOP',
      os_platform: 'windows',
    });

    expect(handshakeResponse.success).toBe(true);
    expect(handshakeResponse.data?.trust_state).toBe('TRUSTED');
    expect(handshakeResponse.data?.product_identity.product_type).toBe('DEVELOPER');
    expect(handshakeResponse.data?.product_identity.release_version).toBe('1.0.0-v0.1');

    // 3. Step 2: Local Workspace Project Save
    const project: DesktopWorkspaceProject = {
      project_id: `proj_procurement_bot_${Date.now()}`,
      name: 'Procurement Workflow Bot',
      description: 'Automates purchase order validation and supplier checks.',
      owner_id,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      agents: [
        {
          id: 'agent_po_verifier',
          name: 'PO Verification Agent',
          description: 'Automates PO verification against budget constraints',
          role: 'PO Audit Specialist',
          system_prompt: 'Verify PO amounts against enterprise budget constraints.',
          model_provider: 'openai',
          model_name: 'gpt-4o',
          skills: ['skill_po_audit'],
          tools: ['tool_budget_lookup'],
          temperature: 0.7,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          version: '1.0.0',
        },
      ],
      device_id_hash: RealCryptoEngine.hashSha256('dev_device_1'),
      byok_vault_keys: [],
      workflows: [],
      swarms: [],
      skills: [],
      tools: [],
    };

    const saveResponse = DesktopShellBridge.handleSaveProject(project);
    expect(saveResponse.success).toBe(true);

    // 4. Step 3: Run Agent in Sandbox
    const sandboxResponse = await DesktopShellBridge.handleRunAgentInSandbox({
      projectId: project.project_id,
      agentDraft: project.agents[0],
      inputPrompt: 'Verify Purchase Order #PO-2026-9988 for $45,000.',
    });

    expect(sandboxResponse.success).toBe(true);
    expect(sandboxResponse.data?.status).toBe('SUCCESS');

    // 5. Step 4: Export Signed Package (.zoon)
    const exportResponse = DesktopShellBridge.handleExportSignedPackage({
      projectId: project.project_id,
      artifactName: 'Procurement Workflow Package',
      version: '1.0.0',
      developerKeyPair: devKeyPair,
    });

    expect(exportResponse.success).toBe(true);
    expect(exportResponse.data?.package_id).toBeTruthy();
    expect(exportResponse.data?.manifest.developer_id).toBe(owner_id);
    expect(exportResponse.data?.manifest.signature).toBeTruthy();
  });
});

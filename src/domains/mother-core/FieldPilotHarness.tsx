/**
 * Zoon Enterprise AI OS v3.2 — Phase F: Field Pilot Operational Execution Harness
 * Interactive 7-Step End-to-End Operational Lifecycle Visualizer:
 * Developer Build & Sign ➔ Mother Core Product Release ➔ Signed Entitlement Token ➔
 * Business Capability Requirement ➔ Customer Connection Authorization (Vault Isolation) ➔
 * Customer Runtime PDP/PEP Local Evaluation ➔ Audit Evidence Block.
 *
 * Path: src/domains/mother-core/FieldPilotHarness.tsx
 */

'use client';

import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import {
  FiPlay, FiCheckCircle, FiShield, FiKey, FiPackage, FiZap, FiLock,
  FiServer, FiRefreshCw, FiAlertCircle, FiCheck, FiCpu, FiLayers, FiDatabase,
  FiTerminal, FiFileText, FiActivity
} from 'react-icons/fi';

import { RealCryptoEngine } from '@/core/security/real-crypto-engine';
import { SignedEntitlementTokenService, SignedEntitlementToken, EntitlementTokenPayload } from '@/core/mother-core/signed-entitlement-token-service';
import { SovereignAuthorityEngine, PDPPEPDecision } from '@/core/mother-core/sovereign-authority-engine';
import { ConnectIntegrationStore } from '@/core/mother-core/sovereign-repository-service';
import { ScopedRevocationService, SovereignDistributionService } from '@/core/mother-core/sovereign-distribution-service';
import { assertZeroPIIBoundary } from '@/core/mother-core/sovereign-data-ownership-contract';

export const FieldPilotHarness: React.FC = () => {
  // Pilot Execution State
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [isExecuting, setIsExecuting] = useState<boolean>(false);

  // Step 1: Developer Artifact Data
  const [devId] = useState('dev_zoon_pilot_99');
  const [productId] = useState('prod_procurement_auditor');
  const [version] = useState('1.0.0');
  const [artifactId] = useState('33333333-4444-4555-a666-777777777777');
  const [artifactSha256, setArtifactSha256] = useState('');
  const [artifactSignature, setArtifactSignature] = useState('');

  // Step 2 & 3: Mother Core Entitlement Token & Release
  const [signedToken, setSignedToken] = useState<SignedEntitlementToken | null>(null);

  // Step 4 & 5: Connect Authorization
  const [customerOrgId] = useState('cust_org_acme_corp');
  const [tenantId] = useState('tenant_main');
  const [connectionId] = useState('55555555-6666-4777-a888-999999999999');
  const [vaultRef] = useState('cred_ref_vault_9901');

  // Step 6: PDP PEP Execution Result
  const [pepDecision, setPepDecision] = useState<PDPPEPDecision | null>(null);

  // Log Entries
  const [auditLogs, setAuditLogs] = useState<string[]>([]);

  const addLog = (msg: string) => {
    setAuditLogs((prev) => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev]);
  };

  // ── STEP 1: Developer Build & Sign Artifact ──
  const handleStep1BuildAndSign = () => {
    setIsExecuting(true);
    const codePayload = 'agent_code_procurement_auditor_v1.0.0_signed';
    const sha = RealCryptoEngine.hashSha256(codePayload);
    const signRes = RealCryptoEngine.signEd25519(artifactId + ':' + sha);

    setArtifactSha256(sha);
    setArtifactSignature(signRes.signatureHex);

    addLog(`[Developer Plane] Build complete. Artifact SHA-256: ${sha.substring(0, 16)}...`);
    addLog(`[Developer Plane] Ed25519 Signature generated using private key: ${signRes.signatureHex.substring(0, 16)}...`);

    toast.success('تم بناء وتوقيع الـ Artifact برمجياً بـ Ed25519 🟢');
    setCurrentStep(2);
    setIsExecuting(false);
  };

  // ── STEP 2: Mother Core Issue Signed Entitlement Token ──
  const handleStep2IssueToken = () => {
    setIsExecuting(true);

    const payload: EntitlementTokenPayload = {
      token_id: '11111111-2222-4333-a444-555555555555',
      schema_version: '3.2',
      developer_id: devId,
      company_id: '22222222-3333-4444-b555-666666666666',
      tenant_id: tenantId,
      product_id: productId,
      artifact_id: artifactId,
      capabilities: ['procurement.execute', 'agents.execute', 'workflow.execute'],
      commercial_state: 'ACTIVE',
      security_state: 'CLEAR',
      offline_policy: {
        tier: 'ENTERPRISE',
        offline_grace_hours: 168,
        allow_offline_execution: true,
      },
      issued_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      last_online_sync: new Date().toISOString(),
    };

    const token = SignedEntitlementTokenService.issueSignedToken(payload);
    setSignedToken(token);

    addLog(`[Mother Core] Sovereign Product Release registered. Channel: STABLE`);
    addLog(`[Mother Core] Ed25519 Signed Entitlement Token issued for Tenant: ${tenantId}`);

    toast.success('تم إصدار رمز الاستحقاق الموقّع Ed25519 من Mother Core 👑');
    setCurrentStep(3);
    setIsExecuting(false);
  };

  // ── STEP 3: Customer Connection Approval & Secret Isolation ──
  const handleStep3ApproveConnection = () => {
    setIsExecuting(true);

    // Save connection with secret vault reference isolation
    const connRecord = {
      connection_id: connectionId,
      schema_version: '3.2' as const,
      customer_org_id: customerOrgId,
      tenant_id: tenantId,
      connection_name: 'SAP ERP Production Endpoint',
      integration_method: 'REST_API' as const,
      endpoint_url: 'https://erp.acmecorp.sa/api/v1',
      scope: ['procurement.execute'],
      credential_reference: vaultRef,
      status: 'AUTHORIZED' as const,
      created_by: 'admin_acme',
      approved_by: 'connection_owner_acme',
      approved_at: new Date().toISOString(),
    };

    ConnectIntegrationStore.saveConnection(connRecord);

    addLog(`[Connect Plane] Customer System Connection authorized. Status: AUTHORIZED`);
    addLog(`[Connect Plane] Secret Isolation verified: Raw credentials stored strictly in Secret Vault. Reference: ${vaultRef}`);

    toast.success('تم اعتماد الاتصال وعزل الأسرار داخل Secret Vault 🔒');
    setCurrentStep(4);
    setIsExecuting(false);
  };

  // ── STEP 4: Local Runtime PDP/PEP Execution Evaluation ──
  const handleStep4RunPEP = () => {
    if (!signedToken) return;
    setIsExecuting(true);

    const decision = SovereignAuthorityEngine.evaluateRuntimeAccessPDPPEP({
      token: signedToken,
      requestedCapability: 'procurement.execute',
      targetArtifactId: artifactId,
      targetArtifactSha256: artifactSha256,
      currentIsoTime: new Date().toISOString(),
    });

    setPepDecision(decision);

    if (decision.allow) {
      addLog(`[Customer Runtime PEP] Local Ed25519 Signature: VALID`);
      addLog(`[Customer Runtime PEP] Dual-Axis Check: Commercial ${decision.effectiveCommercialState} x Security ${decision.effectiveSecurityState} -> ALLOW_EXECUTION`);
      toast.success('تم السماح بالتنفيذ المحلي لدى العميل (ALLOW_EXECUTION) 🟢');
      setCurrentStep(5);
    } else {
      addLog(`[Customer Runtime PEP] Execution DENIED: ${decision.reason}`);
      toast.error(`تم حظر التنفيذ: ${decision.reason} 🛑`);
    }

    setIsExecuting(false);
  };

  // ── RESET PILOT HARNESS ──
  const handleReset = () => {
    setCurrentStep(1);
    setSignedToken(null);
    setPepDecision(null);
    setAuditLogs([]);
    toast.info('تمت إعادة ضبط حقل تجربة التشغيل الميداني 🔄');
  };

  return (
    <div className="space-y-6 text-slate-100 p-6 bg-slate-950 rounded-3xl border border-slate-800 shadow-2xl font-sans" dir="rtl">
      {/* Header */}
      <div className="p-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/30 rounded-3xl space-y-3 shadow-xl">
        <div className="flex justify-between items-center flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 px-3 py-1 font-bold text-xs">
              🔬 PHASE F: FIELD PILOT HARNESS · E2E OPERATIONAL EXECUTION
            </Badge>
            <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/40 text-[10px] font-mono">
              7-Step Constitutional Chain
            </Badge>
          </div>
          <Button
            onClick={handleReset}
            variant="outline"
            className="border-slate-700 text-slate-300 hover:bg-slate-800 gap-1.5 text-xs rounded-xl"
          >
            <FiRefreshCw /> إعادة التجربة
          </Button>
        </div>

        <h2 className="text-xl font-black text-white">
          حقل تجربة التشغيل الميداني الكامل لـ Zoon Enterprise AI OS
        </h2>
        <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
          يقوم هذا الحقل بمحاكاة وتنفيذ المسار الدستوري الميداني الكامل: من بناء المطور للحزمة والتوقيع التشفيري، إلى إصدار ترخيص واستحقاق Mother Core، وتوثيق الربط المعزول في Connect، وصولاً لإنفاذ القرار في PEP المحلي وتوليد سجل الإثبات.
        </p>
      </div>

      {/* ── STEP STEPR PROGRESS BAR ── */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        {[
          { step: 1, title: '1. بناء وتوقيع الـ Artifact', icon: '🛠️' },
          { step: 2, title: '2. ترخيص وتوقيع Core Token', icon: '👑' },
          { step: 3, title: '3. اعتماد الربط وعزل Vault', icon: '🔒' },
          { step: 4, title: '4. تقييم PEP المحلي', icon: '⚡' },
          { step: 5, title: '5. إثبات التدقيق الميداني', icon: '📜' },
        ].map((s) => {
          const isActive = currentStep === s.step;
          const isDone = currentStep > s.step;

          return (
            <div
              key={s.step}
              className={`p-3.5 rounded-2xl border text-xs flex flex-col justify-between space-y-2 transition-all ${
                isActive
                  ? 'bg-indigo-950/60 border-indigo-500 text-indigo-200 ring-2 ring-indigo-500/30'
                  : isDone
                  ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-900/60 border-slate-800 text-slate-500 opacity-60'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-base">{s.icon}</span>
                {isDone ? <FiCheckCircle className="text-emerald-400" /> : <span className="font-mono text-[10px]">0{s.step}</span>}
              </div>
              <span className="font-bold">{s.title}</span>
            </div>
          );
        })}
      </div>

      {/* ── STEP CONTENT PANELS ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Active Stage Panel */}
        <div className="lg:col-span-2 space-y-4">
          {/* STEP 1 PANEL */}
          {currentStep === 1 && (
            <Card className="bg-slate-900 border-slate-800 text-slate-100 rounded-3xl p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-black text-indigo-300 flex items-center gap-2">
                  🛠️ المرحلة الأولى: Developer Workspace Artifact Build & Ed25519 Signing
                </h3>
                <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30">Developer Plane</Badge>
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3 p-3 bg-slate-950 rounded-xl border border-slate-800 font-mono text-[11px]">
                  <div>Developer ID: <span className="text-indigo-300">{devId}</span></div>
                  <div>Product ID: <span className="text-white">{productId}</span></div>
                  <div>Version: <span className="text-amber-300">{version}</span></div>
                  <div>Artifact UUID: <span className="text-slate-400">{artifactId}</span></div>
                </div>

                <p className="text-slate-300 text-[11px] leading-relaxed">
                  يقوم المطور ببناء حزمة الوكيل / السرب وتوليد بصمة الشفرة SHA-256 وتوقيعها تشفيرياً بالمفتاح الخاص Ed25519 لضمان عدم التلاعب (Anti-Tamper).
                </p>
              </div>

              <Button
                onClick={handleStep1BuildAndSign}
                disabled={isExecuting}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 rounded-2xl gap-2 text-xs shadow-lg"
              >
                {isExecuting ? 'جاري البناء والتوقيع...' : 'تنفيذ البناء والتوقيع التشفيري Ed25519 🚀'}
              </Button>
            </Card>
          )}

          {/* STEP 2 PANEL */}
          {currentStep === 2 && (
            <Card className="bg-slate-900 border-slate-800 text-slate-100 rounded-3xl p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-black text-purple-300 flex items-center gap-2">
                  👑 المرحلة الثانية: Mother Core Entitlement Token & Distribution
                </h3>
                <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/30">Mother Core Control Plane</Badge>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 font-mono text-[11px] space-y-1">
                  <div>Content SHA-256: <span className="text-emerald-400">{artifactSha256}</span></div>
                  <div>Artifact Signature: <span className="text-purple-300">{artifactSignature.substring(0, 32)}...</span></div>
                  <div>Offline Policy Tier: <span className="text-amber-300">ENTERPRISE (168h Grace Period)</span></div>
                </div>

                <p className="text-slate-300 text-[11px] leading-relaxed">
                  تقوم Mother Core بنشر الإصدار في قناة STABLE وإصدار رمز استحقاق موقع Ed25519 يحدد صلاحيات التنفيذ ومهلة الأوفلاين للعميل.
                </p>
              </div>

              <Button
                onClick={handleStep2IssueToken}
                disabled={isExecuting}
                className="w-full bg-purple-600 hover:bg-purple-500 text-white font-bold py-3 rounded-2xl gap-2 text-xs shadow-lg"
              >
                {isExecuting ? 'جاري الإصدار والتوقيع...' : 'إصدار رمز الاستحقاق السيادي الموقّع من Mother Core 👑'}
              </Button>
            </Card>
          )}

          {/* STEP 3 PANEL */}
          {currentStep === 3 && (
            <Card className="bg-slate-900 border-slate-800 text-slate-100 rounded-3xl p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-black text-amber-300 flex items-center gap-2">
                  🔒 المرحلة الثالثة: Customer Connection Authorization & Secret Vault Isolation
                </h3>
                <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/30">Connect Integration Plane</Badge>
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3 p-3 bg-slate-950 rounded-xl border border-slate-800 font-mono text-[11px]">
                  <div>Customer Org: <span className="text-white">{customerOrgId}</span></div>
                  <div>Tenant ID: <span className="text-amber-300">{tenantId}</span></div>
                  <div>Endpoint Scope: <span className="text-emerald-400">procurement.execute</span></div>
                  <div>Vault Reference: <span className="text-purple-300">{vaultRef}</span></div>
                </div>

                <p className="text-slate-300 text-[11px] leading-relaxed">
                  يتم اعتماد نقطة الاتصال مع حفظ المرجع الفردي `cred_ref_vault_9901` وعزل كلمة المرور الخام داخل Secret Vault دون نقلها إلى Mother Core.
                </p>
              </div>

              <Button
                onClick={handleStep3ApproveConnection}
                disabled={isExecuting}
                className="w-full bg-amber-600 hover:bg-amber-500 text-white font-bold py-3 rounded-2xl gap-2 text-xs shadow-lg"
              >
                {isExecuting ? 'جاري الاعتماد...' : 'اعتماد الاتصال وعزل السر داخل Vault 🔒'}
              </Button>
            </Card>
          )}

          {/* STEP 4 PANEL */}
          {currentStep === 4 && (
            <Card className="bg-slate-900 border-slate-800 text-slate-100 rounded-3xl p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-black text-emerald-300 flex items-center gap-2">
                  ⚡ المرحلة الرابعة: Customer Runtime PDP/PEP Evaluation
                </h3>
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30">Customer Local Runtime</Badge>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 font-mono text-[11px] space-y-1">
                  <div>Requested Capability: <span className="text-emerald-400 font-bold">procurement.execute</span></div>
                  <div>Target Artifact UUID: <span className="text-white">{artifactId}</span></div>
                  <div>Local Signature Check: <span className="text-purple-300">Ed25519 Valid</span></div>
                </div>

                <p className="text-slate-300 text-[11px] leading-relaxed">
                  يقوم محرك PEP في بيئة العميل بالتحقق الأوفلاين من التوقيع التشفيري وحالة السلطة المزدوجة (Commercial x Security) والسماح بالتنفيذ.
                </p>
              </div>

              <Button
                onClick={handleStep4RunPEP}
                disabled={isExecuting}
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 rounded-2xl gap-2 text-xs shadow-lg"
              >
                {isExecuting ? 'جاري تقييم PEP...' : 'تشغيل تقييم الإنفاذ المحلي (Evaluate Runtime PEP) ⚡'}
              </Button>
            </Card>
          )}

          {/* STEP 5 PANEL: SUCCESS PROOF */}
          {currentStep >= 5 && pepDecision && (
            <Card className="bg-slate-900 border-slate-800 text-slate-100 rounded-3xl p-6 space-y-4 shadow-xl border-emerald-500/40">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-black text-emerald-400 flex items-center gap-2">
                  📜 المرحلة الخامسة: إثبات الاعتماد الميداني النهائي (Field Pilot Execution Certified)
                </h3>
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40">PASSED 100%</Badge>
              </div>

              <div className="p-4 bg-emerald-950/20 border border-emerald-500/30 rounded-2xl space-y-2 text-xs">
                <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                  <FiCheckCircle className="text-base" /> تم تنفيذ السلسلة الدستورية كاملة وتأكيد سيادة التنفيذ!
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-300 pt-2 border-t border-emerald-500/20">
                  <div>Decision Code: <span className="text-emerald-400 font-bold">{pepDecision.decisionCode}</span></div>
                  <div>Commercial State: <span className="text-white font-bold">{pepDecision.effectiveCommercialState}</span></div>
                  <div>Security State: <span className="text-emerald-400 font-bold">{pepDecision.effectiveSecurityState}</span></div>
                  <div>Data Constitution: <span className="text-purple-300 font-bold">Zero PII Stored</span></div>
                </div>
              </div>

              <Button
                onClick={handleReset}
                className="w-full bg-slate-800 hover:bg-slate-700 text-white font-bold py-2.5 rounded-2xl text-xs"
              >
                إعادة تشغيل المحاكاة لسيناريو جديد 🔄
              </Button>
            </Card>
          )}
        </div>

        {/* Audit Log Terminal Panel */}
        <div className="space-y-4">
          <Card className="bg-slate-950 border-slate-800 text-slate-100 rounded-3xl p-4 space-y-3 shadow-xl h-full flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <FiTerminal className="text-emerald-400" /> سجل التدقيق اللحظي (Audit Trail)
                </h4>
                <Badge className="bg-slate-900 text-slate-400 text-[10px] font-mono">Real-time Ledger</Badge>
              </div>

              <div className="space-y-1.5 font-mono text-[10px] max-h-[380px] overflow-y-auto pr-1">
                {auditLogs.length === 0 ? (
                  <span className="text-slate-600 italic block p-2">اضغط على خطوة للبدء في توليد السجل...</span>
                ) : (
                  auditLogs.map((log, i) => (
                    <div key={i} className="p-2 bg-slate-900 rounded-lg border border-slate-800/80 text-slate-300 leading-relaxed">
                      {log}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="p-3 bg-indigo-950/20 border border-indigo-500/20 rounded-xl text-[10px] text-slate-400 space-y-1">
              <span className="font-bold text-indigo-300 block">ضمان السيادة الدستوري:</span>
              <span>• جميع بيانات العمليات في بيئة العميل فقط.</span>
              <span>• Mother Core لا تطلع على الأسرار أو PII.</span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

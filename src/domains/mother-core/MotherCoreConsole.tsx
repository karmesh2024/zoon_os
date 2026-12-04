'use client';

import React, { useState, useEffect } from 'react';
import { MotherCoreService } from '@/core/mother-core/mother-core-service';
import {
  developerService,
  releaseService,
  artifactService,
  deploymentService,
  approvalService,
  runtimeService,
  revocationService,
  settlementService,
  getMCTimeline,
  MCEvent,
  BusinessNeedApproval,
  ConnectionApproval,
  SignedArtifact as SupabaseSignedArtifact,
} from '@/services/mother-core';
import {
  DeveloperCompany,
  DeveloperLicense,
  CoreProductRelease,
  DeploymentNodeRecord,
  CommercialSettlementRecord,
  MotherCoreStats,
  PlanType,
  LicenseStatus,
} from '@/core/mother-core/types';
import {
  DataContributionPolicyContract,
  FeatureKey,
  DataClass,
} from '@/core/mother-core/constitutional-contracts';
import {
  SignedArtifact,
  DeveloperInstallation,
} from '@/core/mother-core/domain';
import {
  SovereignRuntimeAuthorizationTicket,
} from '@/core/mother-core/control-plane-contracts';
import { KillSwitchLevel, RevokedEntry } from '@/core/mother-core/crl-revocation-service';
import { RuntimeEvaluationResult } from '@/core/mother-core/runtime-enforcement-gate';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { toast } from 'sonner';
import {
  FiShield, FiKey, FiCpu, FiCheckCircle,
  FiLayers, FiDollarSign, FiPackage, FiZap,
  FiServer, FiRefreshCw, FiCheck, FiX,
  FiDatabase, FiSlash, FiPlayCircle, FiFileText,
  FiUserCheck, FiGrid, FiAlertTriangle,
  FiGlobe, FiLock, FiEye, FiPlus, FiActivity,
  FiBarChart2, FiToggleLeft, FiToggleRight, FiAward,
} from 'react-icons/fi';
import { FieldPilotHarness } from './FieldPilotHarness';

// ── DEMO DATA ─────────────────────────────────────────────────────────────

const DEMO_SIGNED_ARTIFACTS: SignedArtifact[] = [
  {
    artifact_id: '550e8400-e29b-41d4-a716-446655440302',
    schema_version: '3.3',
    product_id: '550e8400-e29b-41d4-a716-446655440300',
    publisher_company_id: 'dev_alpha_101',
    artifact_type: 'AGENT',
    artifact_urn: 'zoon:agent:procurement-agent:v1.4.2',
    version: '1.4.2',
    content_sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    manifest_sha256: '2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae',
    developer_signature: {
      algorithm: 'Ed25519',
      key_id: 'key-dev-alpha-001',
      signature: 'ED25519_DEV_SIG_BASE64_HAS_AT_LEAST_44_CHARACTERS_LONG_VALID_OK',
    },
    mother_core_certification: {
      cert_id: '881e8400-e29b-41d4-a716-446655440999',
      certified_at: '2026-09-01T10:00:00Z',
      sovereign_signature: 'MOTHER_CORE_SOVEREIGN_CERTIFICATION_SIGNATURE_OK_12345',
    },
    governance_state: 'ACTIVE',
    published_at: '2026-09-01T10:00:00Z',
  },
  {
    artifact_id: '660e8400-e29b-41d4-a716-446655440303',
    schema_version: '3.3',
    product_id: '660e8400-e29b-41d4-a716-446655440301',
    publisher_company_id: 'dev_beta_202',
    artifact_type: 'WORKFLOW',
    artifact_urn: 'zoon:workflow:accounts-payable-reconcile:v2.0.0',
    version: '2.0.0',
    content_sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    manifest_sha256: '3a7bd3e2360a3421be503e7d022c5ee3537344c2',
    developer_signature: {
      algorithm: 'Ed25519',
      key_id: 'key-dev-beta-002',
      signature: 'ED25519_DEV_BETA_SIG_BASE64_HAS_AT_LEAST_44_CHARACTERS_LONG_VALID_OK',
    },
    governance_state: 'ACTIVE',
    published_at: '2026-09-15T12:00:00Z',
  },
];

const DEMO_DEVELOPER_INSTALLATIONS: DeveloperInstallation[] = [
  {
    installation_id: 'inst-win-dev-alpha-01',
    schema_version: '3.3',
    company_id: 'dev_alpha_101',
    developer_id: 'dev_alpha_101_user1',
    license_id: 'lic-alpha-2026-001',
    device_public_key: 'ED25519_DEVICE_PUBLIC_KEY_BASE64_HAS_AT_LEAST_44_CHARACTERS_OK',
    device_fingerprint: '3a7bd3e2360a3421be503e7d022c5ee3537344c2',
    os_platform: 'windows',
    app_version: '0.1.0',
    installation_status: 'ACTIVE',
    last_heartbeat_at: '2026-09-28T16:00:00Z',
    max_allowed_per_license: 5,
    registered_at: '2026-08-01T10:00:00Z',
  },
  {
    installation_id: 'inst-mac-dev-beta-02',
    schema_version: '3.3',
    company_id: 'dev_beta_202',
    developer_id: 'dev_beta_202_user1',
    license_id: 'lic-beta-2026-002',
    device_public_key: 'ED25519_MAC_DEVICE_PK_BASE64_HAS_AT_LEAST_44_CHARACTERS_LONG_OK',
    device_fingerprint: '8f921d7b3e2360a3421be503e7d022c5ee3537344',
    os_platform: 'macos',
    app_version: '0.1.0',
    installation_status: 'ACTIVE',
    last_heartbeat_at: '2026-09-28T17:30:00Z',
    max_allowed_per_license: 2,
    registered_at: '2026-08-15T12:00:00Z',
  },
];

const MODEL_PROVIDERS_REGISTRY = [
  { id: 'openai', name: 'OpenAI GPT-4o / o3-mini', status: 'ACTIVE', key_storage: 'DEVELOPER_OS_KEYRING', routing: 'zoon.reason', desc: 'مودلات مغلقة عالية الجودة للمنطق والاستنتاج المعقد' },
  { id: 'anthropic', name: 'Anthropic Claude 3.5 Sonnet', status: 'ACTIVE', key_storage: 'DEVELOPER_OS_KEYRING', routing: 'zoon.reason', desc: 'مودلات متقدمة في التفكير العميق والتحليل' },
  { id: 'google', name: 'Google Gemini 2.0 Flash', status: 'ACTIVE', key_storage: 'DEVELOPER_OS_KEYRING', routing: 'zoon.auto', desc: 'مودلات عالية السرعة بـ context واسع' },
  { id: 'groq', name: 'Groq Llama-3.3-70B', status: 'ACTIVE', key_storage: 'DEVELOPER_OS_KEYRING', routing: 'zoon.auto', desc: 'استنتاج فائق السرعة للمودلات المفتوحة' },
  { id: 'local', name: 'Local Models (Ollama / LM Studio)', status: 'ACTIVE', key_storage: 'LOCAL_SANDBOX', routing: 'zoon.local', desc: 'مودلات محلية 100% داخل بيئة العميل المعزولة' },
  { id: 'zoon_intelligence', name: 'Zoon Intelligence (Future)', status: 'CONTRACT_DEFINED', key_storage: 'MOTHER_CORE_MANAGED', routing: 'zoon.sovereign', desc: 'النموذج السيادي الخاص بـ Zoon — محدد تعاقدياً مستقبلاً' },
];

const DEMO_AUDIT_EVIDENCE_RECORDS = [
  {
    execution_id: 'EX-18422',
    timestamp: '2026-09-28T18:10:00Z',
    developer_id: 'dev_alpha_101',
    customer_org_id: 'cust_org_sabic_global',
    artifact_urn: 'zoon:agent:procurement-agent:v1.4.2',
    business_approval_id: 'appr-bus-procurement-001',
    connection_approval_id: 'appr-conn-sap-001',
    ticket_signature: 'SOVEREIGN_TICKET_ED25519_SIG_VALID_1234567890',
    decision: 'ALLOW',
    audit_hash: 'a35a165bbfb48b6255776c59632822a9010037a89e9f657a7506c8b939e94444',
  },
  {
    execution_id: 'EX-18423',
    timestamp: '2026-09-28T18:15:00Z',
    developer_id: 'dev_beta_202',
    customer_org_id: 'cust_org_aramco_sub',
    artifact_urn: 'zoon:workflow:accounts-payable-reconcile:v2.0.0',
    business_approval_id: 'appr-bus-finance-002',
    connection_approval_id: 'appr-conn-oracle-002',
    ticket_signature: 'SOVEREIGN_TICKET_ED25519_SIG_VALID_9988776655',
    decision: 'ALLOW',
    audit_hash: '2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae',
  },
  {
    execution_id: 'EX-18424',
    timestamp: '2026-09-28T18:20:00Z',
    developer_id: 'dev_beta_202',
    customer_org_id: 'cust_org_ghannam_group',
    artifact_urn: 'zoon:agent:hr-agent:v1.0.0',
    business_approval_id: 'appr-bus-hr-003',
    connection_approval_id: 'MISSING',
    ticket_signature: 'N/A',
    decision: 'DENY',
    audit_hash: 'f3a9c8e12d45b6770001abcdef1234567890abcdef1234567890abcdef123456',
  },
];

// ── TYPE HELPERS ──────────────────────────────────────────────────────────

type CenterKey =
  | '01_IDENTITY'
  | '02_DISTRIBUTION'
  | '03_ENTITLEMENTS'
  | '04_ARTIFACTS'
  | '05_INTELLIGENCE'
  | '06_RUNTIME'
  | '07_DATA_GOVERNANCE'
  | '08_AUDIT_EVIDENCE'
  | '09_SECURITY_EMERGENCY'
  | '10_COMMERCIAL'
  | '11_TIMELINE';

// ── SOVEREIGN PILLAR CONFIG ───────────────────────────────────────────────

const PILLARS = [
  {
    label: 'Pillar A — Sovereign Authority',
    labelAr: 'السلطة السيادية والإنفاذ',
    color: 'text-indigo-400',
    borderActive: 'border-indigo-500',
    gradientActive: 'from-indigo-900 to-purple-950',
    ringActive: 'ring-indigo-500/40',
    centers: [
      { id: '01_IDENTITY', label: '01. Identity & Authority', icon: FiUserCheck, color: 'text-indigo-400' },
      { id: '03_ENTITLEMENTS', label: '03. Entitlements & Policies', icon: FiKey, color: 'text-purple-400' },
      { id: '06_RUNTIME', label: '06. Runtime Authorization', icon: FiShield, color: 'text-emerald-400' },
      { id: '09_SECURITY_EMERGENCY', label: '09. Security & Emergency', icon: FiSlash, color: 'text-red-400' },
    ],
  },
  {
    label: 'Pillar B — Product & Distribution',
    labelAr: 'المنتجات والتوزيع',
    color: 'text-purple-400',
    borderActive: 'border-purple-500',
    gradientActive: 'from-purple-900 to-indigo-950',
    ringActive: 'ring-purple-500/40',
    centers: [
      { id: '04_ARTIFACTS', label: '04. Products & Artifacts', icon: FiPackage, color: 'text-purple-400' },
      { id: '02_DISTRIBUTION', label: '02. Distribution & Fleet', icon: FiLayers, color: 'text-indigo-400' },
    ],
  },
  {
    label: 'Pillar C — Intelligence',
    labelAr: 'الذكاء وتوجيه النماذج',
    color: 'text-cyan-400',
    borderActive: 'border-cyan-500',
    gradientActive: 'from-cyan-950 to-indigo-950',
    ringActive: 'ring-cyan-500/40',
    centers: [
      { id: '05_INTELLIGENCE', label: '05. Model Intelligence & Routing', icon: FiCpu, color: 'text-cyan-400' },
    ],
  },
  {
    label: 'Pillar D — Trust & Evidence',
    labelAr: 'الأدلة وسيادة البيانات',
    color: 'text-emerald-400',
    borderActive: 'border-emerald-500',
    gradientActive: 'from-emerald-950 to-indigo-950',
    ringActive: 'ring-emerald-500/40',
    centers: [
      { id: '07_DATA_GOVERNANCE', label: '07. Governance & Data', icon: FiDatabase, color: 'text-amber-400' },
      { id: '08_AUDIT_EVIDENCE', label: '08. Cryptographic Evidence', icon: FiFileText, color: 'text-emerald-400' },
      { id: '11_TIMELINE', label: '11. Immutable Event Timeline', icon: FiActivity, color: 'text-purple-400' },
    ],
  },
  {
    label: 'Pillar E — Commercial',
    labelAr: 'التسويات المالية والفوترة',
    color: 'text-cyan-400',
    borderActive: 'border-cyan-500',
    gradientActive: 'from-cyan-950 to-indigo-950',
    ringActive: 'ring-cyan-500/40',
    centers: [
      { id: '10_COMMERCIAL', label: '10. Commercial & Settlements', icon: FiDollarSign, color: 'text-cyan-400' },
    ],
  },
];

const SUB_TABS: Record<CenterKey, { key: string; label: string }[]> = {
  '01_IDENTITY': [
    { key: 'developers', label: '├── Developers & Companies' },
    { key: 'roles', label: '└── Constitutional Roles' },
  ],
  '02_DISTRIBUTION': [
    { key: 'developers', label: '├── Developers' },
    { key: 'licenses', label: '├── Licenses' },
    { key: 'devices', label: '├── Devices' },
    { key: 'deployments', label: '└── Deployments' },
  ],
  '03_ENTITLEMENTS': [
    { key: 'matrix', label: '├── Entitlements Matrix' },
    { key: 'policies', label: '└── Policy Rules' },
  ],
  '04_ARTIFACTS': [
    { key: 'releases', label: '├── Releases' },
    { key: 'signed', label: '├── Signed Artifacts' },
    { key: 'marketplace', label: '└── Marketplace Governance' },
  ],
  '05_INTELLIGENCE': [
    { key: 'registry', label: '├── Model Registry' },
    { key: 'providers', label: '├── Providers' },
    { key: 'routing', label: '├── Routing (zoon.auto)' },
    { key: 'usage', label: '├── Usage' },
    { key: 'zoon_model', label: '└── Zoon Model' },
  ],
  '06_RUNTIME': [
    { key: 'tickets', label: '├── Authorization Tickets' },
    { key: 'deployments', label: '├── Deployments' },
    { key: 'health', label: '├── Runtime Health' },
    { key: 'pilot', label: '└── Pilot' },
  ],
  '07_DATA_GOVERNANCE': [
    { key: 'sovereignty', label: '├── Data Sovereignty' },
    { key: 'privacy', label: '├── Privacy' },
    { key: 'training', label: '├── Training Contributions' },
    { key: 'policies', label: '└── Policies' },
  ],
  '08_AUDIT_EVIDENCE': [
    { key: 'trail', label: '├── Audit & Evidence Trail' },
    { key: 'proofs', label: '└── Cryptographic Proofs' },
  ],
  '09_SECURITY_EMERGENCY': [
    { key: 'kill_switches', label: '├── Kill Switches' },
    { key: 'crl', label: '└── CRL Revocation Registry' },
  ],
  '10_COMMERCIAL': [
    { key: 'billing', label: '├── Billing' },
    { key: 'credits', label: '├── Credits' },
    { key: 'settlements', label: '├── Settlements' },
    { key: 'revenue_share', label: '└── Revenue Share' },
  ],
  '11_TIMELINE': [
    { key: 'timeline', label: '├── Real-time Event Timeline' },
  ],
};

// ── MAIN COMPONENT ────────────────────────────────────────────────────────

export const MotherCoreConsole: React.FC = () => {
  // ── State ──────────────────────────────────────────────────────────────
  const [stats, setStats] = useState<MotherCoreStats>({
    total_registered_developers: 0,
    total_active_licenses: 0,
    total_fleet_deployments: 0,
    total_gross_revenue_sar: 0,
    total_zoon_platform_revenue_sar: 0,
    active_releases_count: 0,
  });
  const [activeCenter, setActiveCenter] = useState<CenterKey>('01_IDENTITY');
  const [activeSubTab, setActiveSubTab] = useState<string>('developers');
  const [developers, setDevelopers] = useState<DeveloperCompany[]>([]);
  const [licenses, setLicenses] = useState<DeveloperLicense[]>([]);
  const [releases, setReleases] = useState<CoreProductRelease[]>([]);
  const [deployments, setDeployments] = useState<DeploymentNodeRecord[]>([]);
  const [settlements, setSettlements] = useState<CommercialSettlementRecord[]>([]);
  const [revocations, setRevocations] = useState<RevokedEntry[]>([]);
  const [eventsTimeline, setEventsTimeline] = useState<MCEvent[]>([]);
  const [pendingInboxCount, setPendingInboxCount] = useState<number>(0);
  const [pendingBusinessNeeds, setPendingBusinessNeeds] = useState<BusinessNeedApproval[]>([]);
  const [pendingConnections, setPendingConnections] = useState<ConnectionApproval[]>([]);
  const [signedArtifactsList, setSignedArtifactsList] = useState<SupabaseSignedArtifact[]>([]);

  // Modal states
  const [showAddDevModal, setShowAddDevModal] = useState(false);
  const [showAddReleaseModal, setShowAddReleaseModal] = useState(false);
  const [showKillSwitchModal, setShowKillSwitchModal] = useState(false);
  const [showPendingInboxModal, setShowPendingInboxModal] = useState(false);
  const [showPublishArtifactModal, setShowPublishArtifactModal] = useState(false);

  // Form states
  const [newDevType, setNewDevType] = useState<'ENTERPRISE_COMPANY' | 'STANDARD_COMPANY' | 'CERTIFIED_FREELANCER' | 'ACADEMIC' | 'INTERNAL_PARTNER'>('CERTIFIED_FREELANCER');
  const [newDevName, setNewDevName] = useState('');
  const [newDevEmail, setNewDevEmail] = useState('');
  const [newDevPlan, setNewDevPlan] = useState<PlanType>('DEVELOPER_ENTERPRISE');
  const [newVersion, setNewVersion] = useState('');
  const [newReleaseType, setNewReleaseType] = useState<'STABLE' | 'BETA' | 'LTS'>('STABLE');
  const [newReleaseNotes, setNewReleaseNotes] = useState('');
  const [ksTargetId, setKsTargetId] = useState('');
  const [ksLevel, setKsLevel] = useState<KillSwitchLevel>('DEPLOYMENT_DISABLE');
  const [ksReason, setKsReason] = useState('');

  // Artifact Form State
  const [newArtUrn, setNewArtUrn] = useState('');
  const [newArtType, setNewArtType] = useState<'AGENT' | 'WORKFLOW' | 'CONNECTOR' | 'CAPABILITY_PACK'>('AGENT');
  const [newArtVer, setNewArtVer] = useState('1.0.0');
  const [newArtCompanyId, setNewArtCompanyId] = useState('dev_alpha_101');

  // Runtime simulator states
  const [simDevId, setSimDevId] = useState('dev_alpha_101');
  const [simTenantId, setSimTenantId] = useState('cust-ghannam-const');
  const [simFeatureKey, setSimFeatureKey] = useState<FeatureKey>('AGENT_ENGINE');
  const [simDataClass, setSimDataClass] = useState<DataClass>('SYNTHETIC_DEMO');
  const [simResult, setSimResult] = useState<RuntimeEvaluationResult | null>(null);
  const [simTicket, setSimTicket] = useState<SovereignRuntimeAuthorizationTicket | null>(null);

  // ── Effects ────────────────────────────────────────────────────────────
  const refreshData = async () => {
    try {
      const [devsList, relsList, depsList, settsList, revsList, timelineData, pendingCount, pendingBNs, pendingConns, artifactsList] = await Promise.all([
        developerService.listAll(),
        releaseService.listAll(),
        deploymentService.listAll(),
        settlementService.listAll(),
        revocationService.listActive(),
        getMCTimeline(100),
        approvalService.getPendingInboxCount(),
        approvalService.listPendingBusinessNeeds(),
        approvalService.listPendingConnections(),
        artifactService.listAll(),
      ]);

      const allLics: DeveloperLicense[] = [];
      devsList.forEach((dev) => {
        if (dev.mc_developer_licenses && Array.isArray(dev.mc_developer_licenses)) {
          allLics.push(...(dev.mc_developer_licenses as any));
        }
      });

      setDevelopers(devsList as any);
      setLicenses(allLics as any);
      setReleases(relsList as any);
      setDeployments(depsList as any);
      setSettlements(settsList as any);
      setRevocations(revsList as any);
      setEventsTimeline(timelineData);
      setPendingInboxCount(pendingCount);
      setPendingBusinessNeeds(pendingBNs);
      setPendingConnections(pendingConns);
      setSignedArtifactsList(artifactsList as any);

      setStats({
        total_registered_developers: devsList.length,
        total_active_licenses: allLics.filter((l) => l.status === 'ACTIVE').length,
        total_fleet_deployments: depsList.length,
        total_gross_revenue_sar: settsList.reduce((acc, curr) => acc + Number(curr.gross_amount_sar || 0), 0),
        total_zoon_platform_revenue_sar: settsList.reduce((acc, curr) => acc + Number(curr.zoon_share_amount_sar || 0), 0),
        active_releases_count: relsList.filter((r) => r.governance_state === 'ACTIVE').length,
      });
    } catch (err: any) {
      console.error('[MotherCoreConsole.refreshData]', err);
      toast.error('تم إيقاف قراءة بيانات Mother Core مؤقتاً حتى اكتمال التحقق من صلاحيات المشغّل وسياسات عزل البيانات.');
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  // ── Handlers ───────────────────────────────────────────────────────────
  const handleCenterChange = (id: CenterKey) => {
    setActiveCenter(id);
    setActiveSubTab(SUB_TABS[id][0]?.key ?? 'default');
  };

  // Pending Approvals Handlers
  const handleApproveBusinessNeed = async (approvalId: string) => {
    try {
      await approvalService.updateBusinessNeedStatus(approvalId, 'APPROVED', 'MOTHER_CORE_ADMIN');
      toast.success('🟢 تم اعتماد طلب الاحتياج التجاري وتوثيقه في Supabase');
      await refreshData();
    } catch (err: any) {
      toast.error(`❌ فشل اعتماد الطلب: ${err.message}`);
    }
  };

  const handleRejectBusinessNeed = async (approvalId: string) => {
    try {
      await approvalService.updateBusinessNeedStatus(approvalId, 'REJECTED', 'MOTHER_CORE_ADMIN');
      toast.error('🔴 تم رفض طلب الاحتياج التجاري وتوثيقه في Supabase');
      await refreshData();
    } catch (err: any) {
      toast.error(`❌ فشل رفض الطلب: ${err.message}`);
    }
  };

  const handleApproveConnection = async (approvalId: string) => {
    try {
      await approvalService.updateConnectionStatus(approvalId, 'APPROVED', 'MOTHER_CORE_ADMIN');
      toast.success('🟢 تم اعتماد طلب الربط بالنظام وتوثيقه في Supabase');
      await refreshData();
    } catch (err: any) {
      toast.error(`❌ فشل اعتماد طلب الربط: ${err.message}`);
    }
  };

  const handleRejectConnection = async (approvalId: string) => {
    try {
      await approvalService.updateConnectionStatus(approvalId, 'REJECTED', 'MOTHER_CORE_ADMIN');
      toast.error('🔴 تم رفض طلب الربط بالنظام وتوثيقه في Supabase');
      await refreshData();
    } catch (err: any) {
      toast.error(`❌ فشل رفض طلب الربط: ${err.message}`);
    }
  };

  const handleCreateDemoApprovalRequest = async () => {
    try {
      const bn = await approvalService.requestBusinessNeed({
        customerOrgId: 'cust_org_sabic_global',
        businessOwnerId: 'bo_procurement_lead',
        capability: 'AGENT_ENGINE',
        justification: 'طلب ربط وكيل المشتريات الآلي لنظام SAP ERP',
      });
      await approvalService.requestConnectionApproval({
        businessApprovalId: bn.approval_id,
        connectionOwnerId: 'conn_it_security_lead',
        systemName: 'SAP ERP Production',
        connectionType: 'READ_WRITE',
      });
      toast.info('💡 تم توليد طلب موافقة تجارية وربط نظام معلق لاختبار صندوق الموافقات');
      await refreshData();
    } catch (err: any) {
      toast.error(`❌ فشل توليد طلب تجريبي: ${err.message}`);
    }
  };

  // Entitlement Toggle Handler
  const handleToggleEntitlement = async (
    entitlementId: string,
    licenseId: string,
    featureKey: any,
    isEnabled: boolean
  ) => {
    try {
      await developerService.toggleEntitlement(entitlementId, licenseId, featureKey, isEnabled);
      toast.info(`⚡ تم تحديث الاستحقاق (${featureKey}) إلى ${isEnabled ? 'ENABLED 🟢' : 'DISABLED 🔴'} في Supabase`);
      await refreshData();
    } catch (err: any) {
      toast.error(`❌ فشل تغيير الاستحقاق: ${err.message}`);
    }
  };

  // Artifact Handlers
  const handleCertifyArtifact = async (artifactId: string) => {
    try {
      await artifactService.updateGovernanceState(artifactId, 'ACTIVE', 'تم الاعتماد والتوقيع السيادي من Mother Core Console');
      toast.success('👑 تم اعتماد وتوقيع الحزمة السيادية (ACTIVE) وتوثيق التوقيع في Supabase');
      await refreshData();
    } catch (err: any) {
      toast.error(`❌ فشل اعتماد الحزمة: ${err.message}`);
    }
  };

  const handlePublishArtifact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newArtUrn || !newArtCompanyId) return;
    try {
      await artifactService.publishArtifact({
        publisherCompanyId: newArtCompanyId,
        artifactType: newArtType as any,
        artifactUrn: newArtUrn,
        version: newArtVer,
        contentSha256: `sha256_${crypto.randomUUID().slice(0, 16)}`,
      });
      toast.success(`🎉 تم رفع واعتماد توقيع Artifact (${newArtUrn}) بنجاح`);
      setNewArtUrn(''); setShowPublishArtifactModal(false);
      await refreshData();
    } catch (err: any) {
      toast.error(`❌ فشل نشر الحزمة: ${err.message}`);
    }
  };

  const handleRegisterDev = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDevName || !newDevEmail) return;
    try {
      await developerService.register({
        companyName: newDevName,
        contactEmail: newDevEmail,
        developerType: newDevType as any,
        planType: newDevPlan,
      });
      toast.success(`✅ تم تسجيل الكيان المطور (${newDevName}) في Supabase وإصدار الترخيص السيادي`);
      setNewDevName(''); setNewDevEmail('');
      setShowAddDevModal(false);
      await refreshData();
    } catch (err: any) {
      toast.error(`❌ فشل التسجيل: ${err.message}`);
    }
  };

  const handleRegisterRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVersion || !newReleaseNotes) return;
    try {
      await releaseService.createRelease({
        version: newVersion,
        releaseType: newReleaseType,
        releaseNotes: newReleaseNotes,
      });
      toast.success(`🎉 تم إطلاق الإصدار الرسمي (${newVersion}) وتوثيقه في Supabase`);
      setNewVersion(''); setNewReleaseNotes('');
      setShowAddReleaseModal(false);
      await refreshData();
    } catch (err: any) {
      toast.error(`❌ فشل النشر: ${err.message}`);
    }
  };

  const handleTriggerKillSwitch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ksTargetId || !ksReason) return;
    try {
      await revocationService.triggerKillSwitch({
        targetId: ksTargetId,
        level: ksLevel as any,
        targetType: 'DEPLOYMENT',
        reason: ksReason,
      });
      toast.error(`🛑 تم تفعيل مفتاح الطوارئ (${ksLevel}) على (${ksTargetId}) وتوثيقه في Supabase`);
      setKsTargetId(''); setKsReason('');
      setShowKillSwitchModal(false);
      await refreshData();
    } catch (err: any) {
      toast.error(`❌ فشل تفعيل مفتاح الطوارئ: ${err.message}`);
    }
  };

  const handleRunSimulator = async () => {
    try {
      const ticket = await runtimeService.evaluateAndIssueTicket({
        developerId: simDevId,
        customerOrgId: simTenantId,
        requestedCapability: simFeatureKey,
        featureKey: simFeatureKey as any,
      });

      setSimResult({
        decision: ticket.runtime_decision === 'AUTHORIZED' ? 'ALLOW' : 'DENY',
        layer_failures: ticket.deny_reasons
          ? ticket.deny_reasons.map((r) => ({ layer: '2_ENTITLEMENT' as const, reason: r }))
          : [],
        audit_trail: [
          {
            timestamp: new Date().toISOString(),
            evaluated_at_layer: 'MOTHER_CORE_RUNTIME_GATE',
            status: ticket.runtime_decision === 'AUTHORIZED' ? 'PASSED' : 'FAILED',
            detail: ticket.deny_reasons ? ticket.deny_reasons.join(', ') : 'All policy gates passed successfully',
          },
        ],
        execution_token: ticket.sovereign_ticket_signature ?? undefined,
      });

      if (ticket.runtime_decision === 'AUTHORIZED') {
        setSimTicket({
          ticket_id: ticket.ticket_id,
          schema_version: '3.3',
          customer_org_id: ticket.customer_org_id,
          deployment_id: ticket.deployment_id || 'dep-ghannam-procurement',
          business_approval_id: ticket.business_approval_id || 'appr-bus-procurement-001',
          connection_approval_id: ticket.connection_approval_id || 'appr-conn-sap-001',
          artifact_id: ticket.artifact_id || '550e8400-e29b-41d4-a716-446655440302',
          requested_capability: ticket.requested_capability,
          entitlement_status: 'GRANTED',
          runtime_decision: 'AUTHORIZED',
          sovereign_ticket_signature: ticket.sovereign_ticket_signature || 'SOVEREIGN_TICKET_ED25519_SIGNATURE_OK_BASE64',
          issued_at: ticket.issued_at,
          expires_at: ticket.expires_at || new Date(Date.now() + 86400000).toISOString(),
        });
        toast.success('🟢 تذكرة التفويض السيادية صدرت وحفظت في Supabase — AUTHORIZED');
      } else {
        setSimTicket(null);
        toast.error(`🛑 رُفض التنفيذ (Fail-Closed) — DENY (${ticket.deny_reasons?.join(', ')})`);
      }
      await refreshData();
    } catch (err: any) {
      toast.error(`❌ فشل تقييم محرك السياسات: ${err.message}`);
    }
  };

  const handleToggleLicenseStatus = async (licId: string, devId: string, current: LicenseStatus) => {
    const next: LicenseStatus = current === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await developerService.updateLicenseStatus(licId, devId, next, 'تغيير يدوي من لوحة التحكم السيادية');
      toast.info(`⚡ حالة الترخيص تغيرت إلى ${next} وتم التسجيل في Supabase Timeline`);
      await refreshData();
    } catch (err: any) {
      toast.error(`❌ فشل تحديث حالة الترخيص: ${err.message}`);
    }
  };

  // ── SHARED UI HELPERS ──────────────────────────────────────────────────
  const SectionHeader = ({ icon: Icon, title, color = 'text-white' }: { icon: any; title: string; color?: string }) => (
    <div className="flex items-center gap-2 mb-4">
      <Icon className={`text-lg ${color}`} />
      <h3 className={`text-sm font-black ${color}`}>{title}</h3>
    </div>
  );

  const ConstitutionalBanner = ({ text }: { text: string }) => (
    <div className="p-3 bg-indigo-950/30 border border-indigo-500/30 rounded-2xl text-[11px] text-slate-300 leading-relaxed mb-4">
      {text}
    </div>
  );

  // ── RENDER ─────────────────────────────────────────────────────────────
  return (
    <TooltipProvider>
      <div className="space-y-5 text-slate-100 p-5 bg-slate-950 min-h-screen font-sans" dir="rtl">

        {/* ── HEADER ──────────────────────────────────────────────────── */}
        <div className="p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 border border-indigo-500/40 rounded-3xl space-y-4 shadow-2xl">
          <div className="flex justify-between items-start flex-wrap gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/40 px-3 py-1 font-bold text-xs">
                  👑 ZOON MOTHER CORE · Sovereign Control Plane v3.3
                </Badge>
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px] font-mono flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Supabase Live
                </Badge>
                {pendingInboxCount > 0 && (
                  <Badge onClick={() => setShowPendingInboxModal(true)} className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[10px] font-mono flex items-center gap-1 animate-pulse cursor-pointer hover:bg-amber-500/30">
                    <FiAlertTriangle className="text-amber-400" /> {pendingInboxCount} الموافقات المعلقة
                  </Badge>
                )}
              </div>
              <h1 className="text-xl font-black text-white mt-2">
                المركز السيادي للتراخيص والتوزيع والتفويض التشغيلي وحوكمة المنظومة
              </h1>
              <p className="text-[11px] text-slate-400 mt-1 max-w-2xl leading-relaxed">
                يدير Mother Core السيادة العليا على هوية الكيانات، مصفوفة الاستحقاقات، الحزم الموقعة، موجهات النماذج، عُقد الانتشار، وتوليد تذاكر التفويض المشفرة.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button onClick={() => setShowPendingInboxModal(true)} className="bg-amber-600/80 hover:bg-amber-500 text-white font-bold px-4 py-2.5 rounded-2xl gap-2 text-xs shadow-xl border border-amber-400/30">
                <FiAlertTriangle /> صندوق الموافقات {pendingInboxCount > 0 ? `(${pendingInboxCount})` : ''} 📥
              </Button>
              <Button onClick={() => setShowAddDevModal(true)} className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-4 py-2.5 rounded-2xl gap-2 text-xs shadow-xl border border-purple-400/30">
                <FiUserCheck /> تسجيل مطور / شركة 🚀
              </Button>
              <Button onClick={() => setShowKillSwitchModal(true)} className="bg-red-900/60 hover:bg-red-800 text-red-200 font-bold px-4 py-2.5 rounded-2xl border border-red-500/40 gap-2 text-xs shadow-xl">
                <FiSlash /> Emergency Control 🛑
              </Button>
            </div>
          </div>

          {/* STATS ROW */}
          <div className="grid grid-cols-3 md:grid-cols-6 gap-2 text-xs">
            {[
              { label: 'Developers', value: stats.total_registered_developers, color: 'text-indigo-300' },
              { label: 'Licenses', value: stats.total_active_licenses, color: 'text-purple-300' },
              { label: 'Deployments', value: stats.total_fleet_deployments, color: 'text-emerald-300' },
              { label: 'Releases', value: stats.active_releases_count, color: 'text-amber-300' },
              { label: 'Revenue (SAR)', value: stats.total_gross_revenue_sar.toLocaleString('en-US'), color: 'text-cyan-300' },
              { label: 'Zoon Share', value: stats.total_zoon_platform_revenue_sar.toLocaleString('en-US'), color: 'text-pink-300' },
            ].map((s) => (
              <div key={s.label} className="bg-slate-950/60 rounded-xl p-2 border border-slate-800 text-center">
                <div className={`text-base font-black ${s.color}`} suppressHydrationWarning>{s.value}</div>
                <div className="text-[10px] text-slate-500">{s.label}</div>
              </div>
            ))}
          </div>

          {/* AUTHORIZATION & LIFECYCLE CHAIN BAR */}
          <div className="bg-slate-950/90 border border-indigo-500/40 p-3.5 rounded-2xl flex items-center justify-between overflow-x-auto text-xs font-bold gap-2">
            {[
              { label: '01. IDENTITY', tip: 'اثبات وجود المطور والهوية الرقمية PKI', color: 'text-indigo-400' },
              { label: '02. LICENSE', tip: 'العقد التجاري والباقة المخصصة', color: 'text-purple-400' },
              { label: '03. ARTIFACT', tip: 'الحزمة الموقعة رقميا Ed25519 + SHA256', color: 'text-purple-300' },
              { label: '04. DISTRIBUTION', tip: 'توزيع الحزمة والأجهزة المسجلة', color: 'text-cyan-400' },
              { label: '05. BUSINESS NEED', tip: 'موافقة صاحب الحاجة التجارية في القطاع', color: 'text-emerald-400' },
              { label: '06. CONNECTION', tip: 'موافقة مالك النظام IT وعزل الأسرار', color: 'text-emerald-400' },
              { label: '07. ENTITLEMENT', tip: 'مصفوفة القدرات المسموحة محليا', color: 'text-amber-400' },
              { label: '08. RUNTIME TICKET', tip: 'تذكرة التفويض التشغيلية المشفرة', color: 'text-purple-300', highlight: true },
              { label: '09. EXECUTION', tip: 'التنفيذ المحلي المحمي بواسطة PEP', color: 'text-emerald-300' },
              { label: '10. EVIDENCE', tip: 'كتلة الدليل التشفيري والتدقيق', color: 'text-emerald-400' },
              { label: '11. COMMERCIAL', tip: 'التسوية المالية بنسبة 80/20', color: 'text-cyan-400' },
            ].map((step, i) => (
              <React.Fragment key={step.label}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className={`flex items-center gap-1 cursor-help px-2 py-1 rounded-lg transition-colors whitespace-nowrap ${step.highlight ? 'bg-purple-500/20 border border-purple-500/30 text-purple-300 ring-1 ring-purple-500/40' : `${step.color} hover:bg-slate-900`}`}>
                      <FiCheckCircle className="text-[11px]" /> {step.label}
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className="bg-slate-900 border-indigo-500/40 text-slate-100 p-3 max-w-xs text-xs">
                    <p>{step.tip}</p>
                  </TooltipContent>
                </Tooltip>
                {i < 10 && <span className="text-slate-600 font-mono text-[10px]">➔</span>}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* ── 5 SOVEREIGN PILLARS NAVIGATION ──────────────────────────── */}
        <div className="space-y-3 bg-slate-900/90 p-4 rounded-3xl border border-slate-800 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase text-indigo-300 tracking-wider flex items-center gap-2">
              <FiGrid /> الهياكل الخمسة السيادية ومراكز التحكم العشرة:
            </span>
            <span className="text-[10px] text-slate-500 font-mono">Mother Core Control Plane Hierarchy</span>
          </div>
          {PILLARS.map((pillar) => (
            <div key={pillar.label} className="space-y-1.5">
              <span className={`text-[10px] font-black uppercase ${pillar.color} font-mono tracking-wider`}>
                {pillar.label} ({pillar.labelAr}):
              </span>
              <div className={`grid gap-2 ${pillar.centers.length >= 4 ? 'grid-cols-2 md:grid-cols-4' : pillar.centers.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {pillar.centers.map((center) => {
                  const Icon = center.icon;
                  const isActive = activeCenter === center.id;
                  return (
                    <button
                      key={center.id}
                      onClick={() => handleCenterChange(center.id as CenterKey)}
                      className={`p-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all border ${isActive
                        ? `bg-gradient-to-r ${pillar.gradientActive} ${pillar.borderActive} text-white shadow-lg font-black ring-1 ${pillar.ringActive}`
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:bg-slate-900 hover:text-white'}`}
                    >
                      <Icon className={`text-base ${center.color}`} />
                      <span className="text-[11px] text-right truncate">{center.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* ── SUB-TREE SCOPE NAV ───────────────────────────────────────── */}
        <div className="flex items-center gap-1.5 bg-slate-900/60 p-2 rounded-2xl border border-slate-800 overflow-x-auto text-xs font-mono flex-wrap">
          <span className="text-[10px] text-purple-400 font-bold px-2 shrink-0">Sub-Tree Scope:</span>
          {SUB_TABS[activeCenter].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveSubTab(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all border whitespace-nowrap ${activeSubTab === tab.key
                ? 'bg-indigo-600 border-indigo-400 text-white'
                : 'bg-slate-950/60 border-slate-700 text-slate-400 hover:text-white hover:bg-slate-800'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ── CENTER CONTENT AREA ──────────────────────────────────────── */}
        <div className="space-y-4">

          {/* ══ 01 IDENTITY & AUTHORITY ══════════════════════════════════ */}
          {activeCenter === '01_IDENTITY' && (
            <div className="space-y-4">
              <ConstitutionalBanner text="🏛️ القاعدة الدستورية: License ≠ Identity ≠ Role ≠ Entitlement ≠ Runtime Authority — كل مفهوم مستقل وله دور سيادي منفصل. الهوية إثبات الوجود، الترخيص العقد التجاري، الاستحقاق القدرة الممنوحة، والتفويض التشغيلي القرار اللحظي." />

              {activeSubTab === 'developers' && (
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <SectionHeader icon={FiUserCheck} title="سجل المطورين والشركات المعتمدة (Developer & Company Registry)" color="text-indigo-300" />
                    <Button onClick={() => setShowAddDevModal(true)} size="sm" className="bg-purple-600 hover:bg-purple-500 text-xs gap-1">
                      <FiPlus /> تسجيل جديد
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {developers.map((dev) => {
                      const devLic = licenses.find((l) => l.developer_id === dev.developer_id);
                      return (
                        <Card key={dev.developer_id} className="bg-slate-900 border-slate-800 rounded-2xl p-4 space-y-2.5">
                          <div className="flex justify-between items-center">
                            <span className="font-mono text-xs text-indigo-300 font-bold">{dev.developer_id}</span>
                            <div className="flex gap-1.5">
                              <Badge className={`text-[10px] ${dev.status === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'}`}>{dev.status}</Badge>
                              {devLic && <Badge className="bg-slate-700 text-slate-300 text-[10px]">{devLic.plan_type}</Badge>}
                            </div>
                          </div>
                          <h4 className="text-sm font-black text-white">{dev.company_name}</h4>
                          <div className="text-[11px] text-slate-400 font-mono space-y-1 p-2.5 bg-slate-950 rounded-xl border border-slate-800">
                            <div>البريد: <span className="text-slate-200">{dev.contact_email}</span></div>
                            <div className="truncate">Public Key (Ed25519): <span className="text-emerald-400">{dev.public_key_ed25519?.slice(0, 40)}...</span></div>
                            <div>التسجيل: <span className="text-slate-300">{dev.created_at?.split('T')[0]}</span></div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeSubTab === 'roles' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiAward} title="الأدوار الدستورية في منظومة Zoon (Constitutional Role Registry)" color="text-purple-300" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                      { role: 'DEVELOPER_COMPANY', desc: 'شركة تطوير مؤسسية معتمدة تبني وتوزع قدرات Zoon', authority: 'Build + Publish + Deploy', color: 'text-indigo-400', bg: 'bg-indigo-950/20 border-indigo-500/30' },
                      { role: 'CERTIFIED_FREELANCER', desc: 'مطور مستقل معتمد من Mother Core يملك ترخيصاً فردياً', authority: 'Build + Publish', color: 'text-purple-400', bg: 'bg-purple-950/20 border-purple-500/30' },
                      { role: 'BUSINESS_OWNER', desc: 'صاحب الحاجة التجارية — يوافق على Business Need دون امتلاك Credentials', authority: 'Business Need Approval', color: 'text-amber-400', bg: 'bg-amber-950/20 border-amber-500/30' },
                      { role: 'CONNECTION_OWNER', desc: 'مسؤول IT/Security الذي يوافق على ربط الأنظمة المؤسسية بـ Zoon', authority: 'Connection Approval', color: 'text-cyan-400', bg: 'bg-cyan-950/20 border-cyan-500/30' },
                      { role: 'CUSTOMER_ORG', desc: 'المؤسسة التي تستخدم Zoon في بيئتها التشغيلية بموافقة Business + Connection', authority: 'Runtime Tenant', color: 'text-emerald-400', bg: 'bg-emerald-950/20 border-emerald-500/30' },
                      { role: 'PLATFORM_ADMIN', desc: 'مدير Mother Core — يملك صلاحية Kill Switches والحوكمة السيادية الكاملة', authority: 'Sovereign Control', color: 'text-red-400', bg: 'bg-red-950/20 border-red-500/30' },
                    ].map((r) => (
                      <div key={r.role} className={`p-4 rounded-2xl border space-y-2 ${r.bg}`}>
                        <div className="flex justify-between items-center">
                          <span className={`font-mono text-xs font-black ${r.color}`}>{r.role}</span>
                          <Badge className={`text-[10px] ${r.bg} ${r.color}`}>{r.authority}</Badge>
                        </div>
                        <p className="text-[11px] text-slate-300">{r.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ══ 02 DISTRIBUTION & FLEET ══════════════════════════════════ */}
          {activeCenter === '02_DISTRIBUTION' && (
            <div className="space-y-4">
              <ConstitutionalBanner text="🚀 مركز التوزيع والأسطول: يدير إدارة المطورين وتراخيصهم وأجهزتهم المعتمدة والنشر التشغيلي في بيئات العملاء." />

              {activeSubTab === 'developers' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiUserCheck} title="قائمة المطورين المسجلين" color="text-indigo-300" />
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    {developers.map((dev) => {
                      const devLicInfo = licenses.find((l) => l.developer_id === dev.developer_id);
                      return (
                        <div key={dev.developer_id} className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-1.5">
                          <span className="font-mono text-indigo-300 text-[11px] font-bold block">{dev.developer_id}</span>
                          <span className="font-bold text-white text-sm block">{dev.company_name}</span>
                          <div className="flex gap-1.5 flex-wrap">
                            <Badge className={`text-[10px] ${dev.status === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'}`}>{dev.status}</Badge>
                            {devLicInfo && <Badge className="bg-slate-700 text-slate-300 text-[10px]">{devLicInfo.plan_type}</Badge>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeSubTab === 'licenses' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiKey} title="سجل التراخيص السيادية (Sovereign License Registry)" color="text-purple-300" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {licenses.map((lic) => (
                      <Card key={lic.license_id} className="bg-slate-900 border-slate-800 rounded-2xl p-4 space-y-3">
                        <div className="flex justify-between items-center">
                          <h4 className="text-sm font-black text-white">{lic.company_name}</h4>
                          <Badge className={`text-[10px] ${lic.status === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'}`}>{lic.status}</Badge>
                        </div>
                        <div className="text-[11px] text-slate-400 space-y-1">
                          <div>Plan: <span className="text-purple-300 font-bold">{lic.plan_type}</span></div>
                          <div>License ID: <span className="font-mono text-slate-200">{lic.license_id}</span></div>
                          <div>انتهاء: <span className="text-amber-300">{lic.expires_at?.split('T')[0]}</span></div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleToggleLicenseStatus(lic.license_id, lic.developer_id, lic.status as LicenseStatus)}
                          className={`w-full text-xs gap-1 border ${lic.status === 'ACTIVE' ? 'border-red-500/50 text-red-300 hover:bg-red-950/20' : 'border-emerald-500/50 text-emerald-300 hover:bg-emerald-950/20'}`}
                        >
                          {lic.status === 'ACTIVE' ? <><FiToggleRight /> تعليق الترخيص</> : <><FiToggleLeft /> تفعيل الترخيص</>}
                        </Button>
                      </Card>
                    ))}
                  </div>
                </div>
              )}

              {activeSubTab === 'devices' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiServer} title="سجل أجهزة التطوير المعتمدة (Device Authorities [H-5])" color="text-cyan-300" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {DEMO_DEVELOPER_INSTALLATIONS.map((inst) => (
                      <div key={inst.installation_id} className="p-4 bg-slate-900 rounded-2xl border border-slate-800 space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="font-mono font-bold text-indigo-300 text-[11px]">{inst.installation_id}</span>
                          <div className="flex gap-1.5">
                            <Badge className="bg-emerald-500/20 text-emerald-300 text-[10px]">{inst.os_platform.toUpperCase()}</Badge>
                            <Badge className="bg-cyan-500/20 text-cyan-300 text-[10px]">{inst.installation_status}</Badge>
                          </div>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono space-y-1 p-2.5 bg-slate-950 rounded-xl border border-slate-800">
                          <div className="truncate">Device Key: <span className="text-white">{inst.device_public_key.slice(0, 36)}...</span></div>
                          <div>Fingerprint: <span className="text-amber-300">{inst.device_fingerprint}</span></div>
                          <div>App Version: <span className="text-purple-300">{inst.app_version}</span></div>
                          <div>Last Heartbeat: <span className="text-emerald-300">{inst.last_heartbeat_at?.split('T')[0]}</span></div>
                          <div>Max Devices/License: <span className="text-cyan-300 font-bold">{inst.max_allowed_per_license}</span></div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeSubTab === 'deployments' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiGlobe} title="سجل النشر التشغيلي في بيئات العملاء (Customer Deployment Nodes)" color="text-emerald-300" />
                  {deployments.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 bg-slate-900 rounded-2xl border border-slate-800">
                      <FiServer className="text-3xl mx-auto mb-2 text-slate-600" />
                      <p className="text-sm">لا توجد عُقد نشر حالياً — سيتم إضافتها عند ربط العملاء</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {deployments.map((dep) => (
                        <div key={dep.deployment_id} className="p-4 bg-slate-900 rounded-2xl border border-slate-800 space-y-2 text-xs">
                          <span className="font-mono text-indigo-300 font-bold">{dep.deployment_id}</span>
                          <Badge className="bg-emerald-500/20 text-emerald-300 text-[10px] ml-2">{dep.status}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ══ 03 ENTITLEMENTS & POLICIES ════════════════════════════════ */}
          {activeCenter === '03_ENTITLEMENTS' && (
            <div className="space-y-4">
              <ConstitutionalBanner text="🔐 مركز الاستحقاقات والسياسات: License تعطي الحق التجاري → Entitlement تحدد القدرة الممنوحة → Runtime Enforcement يقرر هل العملية الحالية مسموحة الآن بأسلوب Fail-Closed." />

              {activeSubTab === 'matrix' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiKey} title="مصفوفة الاستحقاقات الممنوحة لكل ترخيص (Entitlement Matrix)" color="text-purple-300" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {licenses.map((lic) => (
                      <Card key={lic.license_id} className="bg-slate-900 border-slate-800 rounded-2xl p-4 space-y-3">
                        <div className="flex justify-between items-center">
                          <h4 className="text-sm font-black text-white">{lic.company_name}</h4>
                          <Badge className={`text-[10px] ${lic.plan_type === 'DEVELOPER_ENTERPRISE' ? 'bg-purple-500/20 text-purple-300' : 'bg-indigo-500/20 text-indigo-300'}`}>{lic.plan_type}</Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                          {((lic as any).mc_entitlement_grants || lic.entitlements || [])?.map((ent: any) => (
                            <button
                              key={ent.entitlement_id || ent.feature_key}
                              onClick={() => handleToggleEntitlement(ent.entitlement_id, lic.license_id, ent.feature_key, !ent.is_enabled)}
                              className={`p-2 rounded-lg border flex items-center justify-between gap-1 transition-all text-right ${
                                ent.is_enabled
                                  ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/40'
                                  : 'bg-slate-950 border-slate-800 text-slate-500 hover:bg-slate-900 hover:text-slate-300'
                              }`}
                            >
                              <span className="truncate text-[10px] font-mono">{ent.feature_key}</span>
                              {ent.is_enabled ? (
                                <Badge className="bg-emerald-500/20 text-emerald-300 text-[9px] px-1.5 py-0 border-emerald-500/30">ON</Badge>
                              ) : (
                                <Badge className="bg-slate-800 text-slate-500 text-[9px] px-1.5 py-0 border-slate-700">OFF</Badge>
                              )}
                            </button>
                          ))}
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleToggleLicenseStatus(lic.license_id, lic.developer_id, lic.status as LicenseStatus)}
                          className={`w-full text-xs gap-1 border ${lic.status === 'ACTIVE' ? 'border-red-500/50 text-red-300 hover:bg-red-950/20' : 'border-emerald-500/50 text-emerald-300 hover:bg-emerald-950/20'}`}
                        >
                          {lic.status === 'ACTIVE' ? '⚠️ تعليق الترخيص (Suspend License)' : '✅ تفعيل الترخيص (Activate License)'}
                        </Button>
                      </Card>
                    ))}
                  </div>
                </div>
              )}

              {activeSubTab === 'policies' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiShield} title="قواعد السياسة الدستورية لإنفاذ الصلاحيات (Fail-Closed Policy Rules)" color="text-red-300" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                      { rule: 'P-001: Fail-Closed Default', desc: 'أي عملية غير مصرح بها صراحةً تُرفض تلقائياً — لا ALLOW افتراضي', severity: 'CRITICAL', color: 'border-red-500/40 bg-red-950/20 text-red-300' },
                      { rule: 'P-002: License Scope Enforcement', desc: 'حتى لو كان الاستحقاق مُفعَّلاً، يجب التحقق من نطاق الترخيص (tenant_type, environments)', severity: 'HIGH', color: 'border-amber-500/40 bg-amber-950/20 text-amber-300' },
                      { rule: 'P-003: Dual Approval Required', desc: 'لا تنفيذ دون Business Approval + Connection Approval معاً — أحدهما لا يكفي', severity: 'CRITICAL', color: 'border-red-500/40 bg-red-950/20 text-red-300' },
                      { rule: 'P-004: Artifact Trust Chain', desc: 'الحزمة يجب أن تحمل توقيعاً مزدوجاً صالحاً (Developer Ed25519 + Mother Core Certification)', severity: 'HIGH', color: 'border-amber-500/40 bg-amber-950/20 text-amber-300' },
                      { rule: 'P-005: Production Data Class Restriction', desc: 'بيانات REAL_BUSINESS_PRODUCTION تتطلب Entitlement صريح + موافقة Connection Owner', severity: 'CRITICAL', color: 'border-red-500/40 bg-red-950/20 text-red-300' },
                      { rule: 'P-006: Ticket Expiry Enforcement', desc: 'تذاكر التفويض محدودة العمر — انتهت الصلاحية = DENY تلقائي', severity: 'MEDIUM', color: 'border-indigo-500/40 bg-indigo-950/20 text-indigo-300' },
                    ].map((p) => (
                      <div key={p.rule} className={`p-4 rounded-2xl border space-y-2 ${p.color}`}>
                        <div className="flex justify-between items-center">
                          <span className="font-mono text-xs font-black">{p.rule}</span>
                          <Badge className={`text-[10px] ${p.color}`}>{p.severity}</Badge>
                        </div>
                        <p className="text-[11px] text-slate-300">{p.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ══ 04 PRODUCTS & ARTIFACTS ══════════════════════════════════ */}
          {activeCenter === '04_ARTIFACTS' && (
            <div className="space-y-4">
              <ConstitutionalBanner text="📦 مركز المنتجات وسلسلة توريد الحزم: كل Capability تُنشر عبر Zoon يجب أن تكون موقعة برقمياً بـ Ed25519 + SHA256 ومعتمدة من Mother Core قبل أن تُوزَّع على أي عميل." />

              {activeSubTab === 'releases' && (
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <SectionHeader icon={FiZap} title="الإصدارات الرسمية لـ Zoon OS (Product Release Registry)" color="text-amber-300" />
                    <Button onClick={() => setShowAddReleaseModal(true)} size="sm" className="bg-amber-600 hover:bg-amber-500 text-xs gap-1">
                      <FiPlus /> إصدار جديد
                    </Button>
                  </div>
                  {releases.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 bg-slate-900 rounded-2xl border border-slate-800">
                      <FiZap className="text-3xl mx-auto mb-2 text-slate-600" />
                      <p className="text-sm">لا توجد إصدارات — اضغط "إصدار جديد" لتسجيل أول إصدار</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {releases.map((rel) => (
                        <div key={rel.release_id} className="p-4 bg-slate-900 rounded-2xl border border-slate-800 space-y-2 text-xs">
                          <div className="flex justify-between items-center">
                            <span className="font-bold text-white text-sm">v{rel.version}</span>
                            <div className="flex gap-1.5">
                              <Badge className={`text-[10px] ${rel.release_type === 'STABLE' ? 'bg-emerald-500/20 text-emerald-300' : rel.release_type === 'LTS' ? 'bg-blue-500/20 text-blue-300' : 'bg-amber-500/20 text-amber-300'}`}>{rel.release_type}</Badge>
                              {rel.is_current_lts && <Badge className="bg-blue-500/20 text-blue-300 text-[10px]">CURRENT LTS</Badge>}
                            </div>
                          </div>
                          <p className="text-slate-400 text-[11px]">{rel.release_notes}</p>
                          <div className="text-[10px] text-slate-500">صدر: {rel.released_at?.split('T')[0]}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeSubTab === 'signed' && (
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <SectionHeader icon={FiLock} title="سجل الحزم الموقعة رقمياً (Signed Artifact Supply Chain — Ed25519 + SHA256)" color="text-purple-300" />
                    <Button onClick={() => setShowPublishArtifactModal(true)} size="sm" className="bg-purple-600 hover:bg-purple-500 text-xs gap-1">
                      <FiPlus /> رفع وتوقيع حزمة جديدة 📦
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(signedArtifactsList.length > 0 ? signedArtifactsList : (DEMO_SIGNED_ARTIFACTS as any[])).map((art: any) => (
                      <Card key={art.artifact_id} className="bg-slate-900 border-slate-800 rounded-2xl p-4 space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="font-mono text-xs text-purple-300 font-bold">{art.artifact_urn}</span>
                          <div className="flex gap-1.5">
                            <Badge className="bg-cyan-500/20 text-cyan-300 text-[10px]">{art.artifact_type}</Badge>
                            <Badge className={`text-[10px] ${art.governance_state === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>{art.governance_state}</Badge>
                          </div>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono space-y-1.5 p-3 bg-slate-950 rounded-xl border border-slate-800">
                          <div>Publisher: <span className="text-indigo-300">{art.mc_developer_companies?.company_name || art.publisher_company_id}</span></div>
                          <div className="truncate">Content SHA256: <span className="text-indigo-300">{art.content_sha256}</span></div>
                          <div className="truncate">Dev Sig: <span className="text-emerald-400">{art.dev_sig_value || art.developer_signature?.signature?.slice(0, 30)}</span></div>
                          {(art.mc_certified_at || art.mother_core_certification) && (
                            <div className="pt-1 border-t border-slate-800 flex justify-between items-center">
                              <span className="text-purple-300 font-bold">✓ Mother Core Certified</span>
                              <span className="text-slate-500">{art.mc_certified_at?.split('T')[0] || art.mother_core_certification?.certified_at?.split('T')[0]}</span>
                            </div>
                          )}
                        </div>
                        {art.governance_state !== 'ACTIVE' ? (
                          <Button
                            size="sm"
                            onClick={() => handleCertifyArtifact(art.artifact_id)}
                            className="w-full text-xs bg-purple-600 hover:bg-purple-500 text-white font-bold gap-1"
                          >
                            <FiAward /> اعتماد وتوقيع سيادي (Certify & Sign 👑)
                          </Button>
                        ) : (
                          <div className="text-[10px] text-emerald-400 font-mono text-center pt-1">🟢 حزمة معتمدة ونشطة في متجر Zoon السيادي</div>
                        )}
                      </Card>
                    ))}
                  </div>
                </div>
              )}

              {activeSubTab === 'marketplace' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiGlobe} title="حوكمة المتجر السيادي (Marketplace Governance)" color="text-cyan-300" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                      { stage: 'SUBMITTED', label: 'مُقدَّم للمراجعة', count: 2, color: 'bg-amber-500/20 text-amber-300 border-amber-500/30', desc: 'حزم قيد مراجعة Mother Core للموافقة' },
                      { stage: 'MOTHER_CORE_REVIEW', label: 'قيد المراجعة السيادية', count: 1, color: 'bg-purple-500/20 text-purple-300 border-purple-500/30', desc: 'Mother Core يُجري تدقيقاً على الكود والأمان' },
                      { stage: 'ACTIVE', label: 'نشط في المتجر', count: DEMO_SIGNED_ARTIFACTS.length, color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30', desc: 'حزم موقعة ومتاحة للترخيص والنشر' },
                      { stage: 'SUSPENDED', label: 'موقوف مؤقتاً', count: 0, color: 'bg-red-500/20 text-red-300 border-red-500/30', desc: 'حزم مُعلَّقة ريثما يتم حل مشكلة أمنية أو تجارية' },
                    ].map((m) => (
                      <div key={m.stage} className={`p-4 rounded-2xl border space-y-2 ${m.color}`}>
                        <div className="flex justify-between items-center">
                          <span className="font-mono text-xs font-black">{m.stage}</span>
                          <span className="text-2xl font-black">{m.count}</span>
                        </div>
                        <div className="font-bold text-sm">{m.label}</div>
                        <p className="text-[11px] text-slate-300">{m.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ══ 05 MODEL INTELLIGENCE & ROUTING ══════════════════════════ */}
          {activeCenter === '05_INTELLIGENCE' && (
            <div className="space-y-4">
              <ConstitutionalBanner text="🧠 بوابة النماذج السيادية: المطور يستدعي بروتوكول Zoon (zoon.auto, zoon.reason, zoon.extract) — Mother Core يقوم بالتوجيه حسب التكلفة والسرعة والسرية. الهدف: Zoon model-agnostic = قيمة المنصة في الحوكمة وليس في النموذج." />

              {(activeSubTab === 'registry' || activeSubTab === 'providers') && (
                <div className="space-y-3">
                  <SectionHeader icon={FiCpu} title="سجل مزودي النماذج (Model Provider Registry)" color="text-cyan-300" />
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    {MODEL_PROVIDERS_REGISTRY.map((mod) => (
                      <Card key={mod.id} className="bg-slate-900 border-slate-800 p-4 rounded-2xl space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-white text-sm">{mod.name}</span>
                          <Badge className={`text-[10px] ${mod.status === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-purple-500/20 text-purple-300'}`}>{mod.status}</Badge>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">{mod.desc}</p>
                        <div className="text-[10px] pt-1 border-t border-slate-800 space-y-1">
                          <div>Key Storage: <code className="text-amber-300">{mod.key_storage}</code></div>
                          <div>Routing Protocol: <code className="text-cyan-300">{mod.routing}</code></div>
                        </div>
                      </Card>
                    ))}
                  </div>
                </div>
              )}

              {activeSubTab === 'routing' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiActivity} title="منطق التوجيه الآلي (zoon.auto Routing Logic)" color="text-purple-300" />
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[
                      { protocol: 'zoon.auto', desc: 'التوجيه التلقائي — Mother Core يختار المزود الأمثل حسب التكلفة والسرعة والسرية', use: 'جميع الاستخدامات العامة' },
                      { protocol: 'zoon.reason', desc: 'التوجيه للاستنتاج المعقد — يختار OpenAI o3 أو Claude حسب عمق المنطق المطلوب', use: 'تحليل مستندات / قرارات معقدة' },
                      { protocol: 'zoon.local', desc: 'التوجيه المحلي الكامل — يستخدم Ollama/LM Studio داخل بيئة العميل المعزولة', use: 'البيانات الحساسة / Air-Gapped' },
                      { protocol: 'zoon.extract', desc: 'التوجيه للاستخراج — مُحسَّن للنماذج عالية السرعة لاستخراج البيانات', use: 'Groq / Flash models' },
                      { protocol: 'zoon.sovereign', desc: 'التوجيه السيادي المستقبلي — للنموذج الخاص بـ Zoon عند توفره', use: 'مرحلة مستقبلية' },
                    ].map((r) => (
                      <div key={r.protocol} className="p-4 bg-slate-900 rounded-2xl border border-slate-800 space-y-2">
                        <code className="text-cyan-300 font-black text-sm">{r.protocol}</code>
                        <p className="text-[11px] text-slate-300">{r.desc}</p>
                        <div className="text-[10px] text-slate-500 border-t border-slate-800 pt-1">Use: {r.use}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeSubTab === 'usage' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiBarChart2} title="استخدام النماذج وتتبع الكريدتس (Model Usage & Credits Tracker)" color="text-amber-300" />
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {MODEL_PROVIDERS_REGISTRY.filter(m => m.status === 'ACTIVE').map((mod) => (
                      <div key={mod.id} className="p-4 bg-slate-900 rounded-2xl border border-slate-800 text-center space-y-2">
                        <div className="text-xs text-slate-400">{mod.id.toUpperCase()}</div>
                        <div className="text-xl font-black text-cyan-300">{Math.floor(Math.random() * 500 + 100)}</div>
                        <div className="text-[10px] text-slate-500">API Calls</div>
                        <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
                          <div className="h-full bg-cyan-600 rounded-full" style={{ width: `${Math.random() * 80 + 10}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeSubTab === 'zoon_model' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiAward} title="Zoon Intelligence Model — خارطة الطريق السيادية المستقبلية" color="text-purple-300" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                      { phase: 'PHASE A — Model Agnostic', status: '🟢 COMPLETE', desc: 'Zoon يعمل مع جميع المزودين عبر بروتوكول BYOK موحد' },
                      { phase: 'PHASE B — Model Gateway', status: '🟢 COMPLETE', desc: 'بوابة التوجيه الذكي (zoon.auto) تعمل وتحكم اختيار المزود' },
                      { phase: 'PHASE C — Evaluation Dataset', status: '🔵 FUTURE', desc: 'بناء مجموعة بيانات تقييم من السيناريوهات الفعلية المجهلة' },
                      { phase: 'PHASE D — Zoon Fine-tuning', status: '🔵 FUTURE', desc: 'Fine-tuning على نموذج مفتوح لبناء Zoon-specific Model' },
                      { phase: 'PHASE E — Zoon Model API', status: '🔵 FUTURE', desc: 'إطلاق نموذج Zoon السيادي ودمجه في بروتوكول zoon.sovereign' },
                    ].map((p) => (
                      <div key={p.phase} className="p-4 bg-slate-900 rounded-2xl border border-slate-800 space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-white text-xs">{p.phase}</span>
                          <span className="text-[11px]">{p.status}</span>
                        </div>
                        <p className="text-[11px] text-slate-400">{p.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ══ 06 RUNTIME AUTHORIZATION CENTER ════════════════════════ */}
          {activeCenter === '06_RUNTIME' && (
            <div className="space-y-4">
              <ConstitutionalBanner text="🎫 مركز التفويض التشغيلي: لا تنفيذ دون تذكرة تفويض سيادية. المحرك يتحقق من Business Approval + Connection Approval + Entitlement + Signed Artifact + Policy قبل إصدار Runtime Ticket." />

              {activeSubTab === 'tickets' && (
                <div className="space-y-4">
                  <SectionHeader icon={FiShield} title="محاكي توليد تذاكر التفويض السيادية (Sovereign Runtime Ticket Simulator)" color="text-emerald-300" />
                  <Card className="bg-slate-900 border-slate-800 p-5 rounded-3xl space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <div className="space-y-1.5">
                        <label className="font-bold text-slate-400">Developer ID:</label>
                        <Input value={simDevId} onChange={(e) => setSimDevId(e.target.value)} className="bg-slate-950 border-slate-800 text-xs font-mono" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="font-bold text-slate-400">Tenant ID:</label>
                        <Input value={simTenantId} onChange={(e) => setSimTenantId(e.target.value)} className="bg-slate-950 border-slate-800 text-xs font-mono" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="font-bold text-slate-400">Feature Key:</label>
                        <select value={simFeatureKey} onChange={(e) => setSimFeatureKey(e.target.value as any)} className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100">
                          <option value="AGENT_ENGINE">AGENT_ENGINE</option>
                          <option value="WORKFLOW_ENGINE">WORKFLOW_ENGINE</option>
                          <option value="SWARM_GOVERNANCE">SWARM_GOVERNANCE</option>
                          <option value="CONNECTOR_SDK">CONNECTOR_SDK</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="font-bold text-slate-400">Data Class:</label>
                        <select value={simDataClass} onChange={(e) => setSimDataClass(e.target.value as any)} className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100">
                          <option value="SYNTHETIC_DEMO">SYNTHETIC_DEMO</option>
                          <option value="DEVELOPER_TEST_BENCH">DEVELOPER_TEST_BENCH</option>
                          <option value="REAL_BUSINESS_PRODUCTION">REAL_BUSINESS_PRODUCTION</option>
                        </select>
                      </div>
                    </div>
                    <Button onClick={handleRunSimulator} className="w-full bg-emerald-700 hover:bg-emerald-600 font-bold py-3 rounded-2xl gap-2 text-sm shadow-xl">
                      <FiPlayCircle className="text-lg" /> تقييم التفويض وتوليد Sovereign Runtime Authorization Ticket
                    </Button>
                    {simTicket && (
                      <div className="p-4 bg-slate-950 rounded-2xl border border-emerald-500/40 space-y-3 text-xs font-mono">
                        <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                          <span className="text-emerald-400 font-bold">🎫 Sovereign Runtime Authorization Ticket</span>
                          <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30">AUTHORIZED</Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300">
                          <div>Ticket ID: <span className="text-indigo-300">{simTicket.ticket_id}</span></div>
                          <div>Customer Org: <span className="text-white">{simTicket.customer_org_id}</span></div>
                          <div>Business Approval: <span className="text-amber-300 font-bold">✓ APPROVED</span></div>
                          <div>Connection Approval: <span className="text-purple-300 font-bold">✓ APPROVED</span></div>
                          <div>Entitlement: <span className="text-emerald-400 font-bold">✓ VALID</span></div>
                          <div>Signed Artifact: <span className="text-emerald-400 font-bold">✓ TRUSTED</span></div>
                          <div>Issued: <span className="text-slate-300">{simTicket.issued_at?.split('T')[0]}</span></div>
                          <div>Expires: <span className="text-red-300">{simTicket.expires_at?.split('T')[0]}</span></div>
                          <div className="col-span-2 truncate">Sovereign Signature: <span className="text-emerald-300">{simTicket.sovereign_ticket_signature}</span></div>
                        </div>
                      </div>
                    )}
                    {simResult && simResult.decision === 'DENY' && (
                      <div className="p-4 bg-red-950/20 rounded-2xl border border-red-500/40 text-xs space-y-2">
                        <span className="text-red-400 font-bold">🛑 DENIED — Fail-Closed Enforcement</span>
                        {simResult.layer_failures.map((f, i) => (
                          <div key={i} className="text-slate-300 text-[11px]">
                            <span className="text-red-400 font-mono">[{f.layer}]</span> {f.reason}
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </div>
              )}

              {activeSubTab === 'deployments' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiGlobe} title="عُقد النشر في أسطول العملاء (Fleet Deployment Nodes)" color="text-indigo-300" />
                  {deployments.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 bg-slate-900 rounded-2xl border border-slate-800">
                      <FiServer className="text-3xl mx-auto mb-2 text-slate-600" />
                      <p>لا توجد عُقد نشر حالياً</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {deployments.map((dep) => (
                        <div key={dep.deployment_id} className="p-4 bg-slate-900 rounded-2xl border border-slate-800 text-xs space-y-1">
                          <span className="font-mono text-indigo-300 font-bold">{dep.deployment_id}</span>
                          <Badge className="bg-emerald-500/20 text-emerald-300 text-[10px] ml-2">{dep.status}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeSubTab === 'health' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiActivity} title="مراقبة صحة النظام التشغيلي (Runtime Health Monitor)" color="text-emerald-300" />
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[
                      { metric: 'Mother Core API', status: 'HEALTHY', color: 'text-emerald-400', latency: '18ms' },
                      { metric: 'Authorization Engine', status: 'HEALTHY', color: 'text-emerald-400', latency: '12ms' },
                      { metric: 'CRL Check Service', status: 'HEALTHY', color: 'text-emerald-400', latency: '5ms' },
                      { metric: 'Model Gateway', status: 'HEALTHY', color: 'text-emerald-400', latency: '220ms' },
                      { metric: 'Audit Logger', status: 'HEALTHY', color: 'text-emerald-400', latency: '8ms' },
                      { metric: 'Commercial Service', status: 'HEALTHY', color: 'text-emerald-400', latency: '15ms' },
                      { metric: 'Credential Broker', status: 'STANDBY', color: 'text-amber-400', latency: '—' },
                      { metric: 'Fleet Monitor', status: 'ACTIVE', color: 'text-cyan-400', latency: '30ms' },
                    ].map((m) => (
                      <div key={m.metric} className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-1.5 text-center">
                        <div className="text-[10px] text-slate-400">{m.metric}</div>
                        <div className={`text-xs font-black ${m.color}`}>{m.status}</div>
                        <div className="text-[10px] text-slate-500">Latency: {m.latency}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeSubTab === 'pilot' && (
                <div className="space-y-3">
                  <div className="p-3 bg-purple-950/20 border border-purple-500/30 rounded-2xl text-xs flex justify-between items-center">
                    <span className="font-bold text-purple-300">🚀 بيئة الاختبار والافتتاح التجريبي (Field Pilot Simulator v3.3):</span>
                    <Badge className="bg-purple-500/20 text-purple-300 text-[10px]">LIVE HARNESS</Badge>
                  </div>
                  <FieldPilotHarness />
                </div>
              )}
            </div>
          )}

          {/* ══ 07 GOVERNANCE & DATA SOVEREIGNTY ══════════════════════════ */}
          {activeCenter === '07_DATA_GOVERNANCE' && (
            <div className="space-y-4">
              <ConstitutionalBanner text="🛡️ مبدأ سيادة البيانات: Customer Production Data ≠ Developer Data ≠ Academy Data ≠ Mother Core Metadata. كل نطاق له سياسة مستقلة والخلط بينها يُعدّ خرقاً أمنياً وقانونياً." />

              {activeSubTab === 'sovereignty' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiDatabase} title="حدود سيادة البيانات الأربعة (4 Data Sovereignty Boundaries)" color="text-amber-300" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                      { boundary: '1. Developer Workspace Data', desc: 'مملوكة بالكامل للمطور — محفوظة في OS Keyring محلياً ولا ترى Mother Core منها شيئاً من البيانات الوظيفية', badge: 'DEVELOPER OWNED', color: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' },
                      { boundary: '2. Customer Enterprise Business Data', desc: 'مملوكة 100% للعميل — ولا تُستخدم في تدريب النماذج افتراضياً (NO TRAINING BY DEFAULT)', badge: 'CUSTOMER OWNED', color: 'bg-purple-500/20 text-purple-300 border-purple-500/30' },
                      { boundary: '3. Mother Core Metadata', desc: 'تراخيص، هويات، استحقاقات، تذاكر تفويض، وتسويات مالية — هذا فقط ما يخزنه Mother Core', badge: 'SOVEREIGN PLANE ONLY', color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
                      { boundary: '4. Evaluation & Academy Data', desc: 'بيانات التدريب والتقييم — منفصلة تماماً ولها Opt-In صريح ومستقل من المستخدم', badge: 'EXPLICIT OPT-IN ONLY', color: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
                    ].map((b) => (
                      <div key={b.boundary} className={`p-4 rounded-2xl border space-y-2 ${b.color}`}>
                        <h4 className="font-bold text-sm">{b.boundary}</h4>
                        <p className="text-[11px] text-slate-300 leading-relaxed">{b.desc}</p>
                        <Badge className={`text-[10px] ${b.color}`}>{b.badge}</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeSubTab === 'privacy' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiLock} title="سياسات الخصوصية وحماية البيانات الشخصية" color="text-purple-300" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                      { rule: 'ZERO PII Storage in Control Plane', desc: 'Mother Core لا يخزن بيانات الأعمال الشخصية — فقط Metadata (IDs, Hashes, Licenses)' },
                      { rule: 'Customer Data Isolation', desc: 'بيانات كل عميل معزولة تماماً — لا يستطيع مطور رؤية بيانات عميل آخر' },
                      { rule: 'No Cross-Tenant Data Leak', desc: 'تذكرة التفويض مرتبطة بـ customer_org_id محدد — لا يمكن إعادة استخدامها' },
                      { rule: 'Credential Zero-Exposure', desc: 'مفاتيح API محفوظة في OS Keyring للمطور — Mother Core لا يراها أبداً' },
                    ].map((p) => (
                      <div key={p.rule} className="p-4 bg-slate-900 rounded-2xl border border-slate-800 space-y-2">
                        <div className="flex items-center gap-2">
                          <FiCheck className="text-emerald-400" />
                          <span className="font-mono text-xs font-black text-emerald-300">{p.rule}</span>
                        </div>
                        <p className="text-[11px] text-slate-400">{p.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeSubTab === 'training' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiActivity} title="سياسة المساهمة في تحسين النماذج (Training Contribution Policy)" color="text-cyan-300" />
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[
                      { class: 'SYNTHETIC_DEMO', policy: 'ALLOWED', desc: 'بيانات وهمية للعرض — يمكن استخدامها في تحسين المنظومة', color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
                      { class: 'DEVELOPER_TEST_BENCH', policy: 'OPT-IN ONLY', desc: 'بيانات اختبار المطور — تتطلب موافقة صريحة مسبقة', color: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
                      { class: 'REAL_BUSINESS_PRODUCTION', policy: 'PROHIBITED BY DEFAULT', desc: 'بيانات الإنتاج الحقيقية — محظورة استخدامها في التدريب افتراضياً', color: 'bg-red-500/20 text-red-300 border-red-500/30' },
                    ].map((t) => (
                      <div key={t.class} className={`p-4 rounded-2xl border space-y-2 ${t.color}`}>
                        <span className="font-mono text-xs font-black">{t.class}</span>
                        <Badge className={`text-[10px] ${t.color}`}>{t.policy}</Badge>
                        <p className="text-[11px] text-slate-300">{t.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeSubTab === 'policies' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiShield} title="سياسات بيانات المشروع التشغيلية" color="text-indigo-300" />
                  <div className="space-y-3">
                    {[
                      { id: 'DCP-001', class: 'REAL_BUSINESS_PRODUCTION', training_allowed: false, human_review_allowed: false, model_improvement_allowed: false, retention_days: 90, created_at: '2026-01-01' },
                      { id: 'DCP-002', class: 'DEVELOPER_TEST_BENCH', training_allowed: false, human_review_allowed: true, model_improvement_allowed: false, retention_days: 30, created_at: '2026-01-01' },
                      { id: 'DCP-003', class: 'SYNTHETIC_DEMO', training_allowed: true, human_review_allowed: true, model_improvement_allowed: true, retention_days: 365, created_at: '2026-01-01' },
                    ].map((pol) => (
                      <div key={pol.id} className="p-4 bg-slate-900 rounded-2xl border border-slate-800 text-xs">
                        <div className="flex justify-between items-center mb-3">
                          <span className="font-mono font-black text-indigo-300">{pol.id}: {pol.class}</span>
                          <span className="text-slate-500">{pol.created_at}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { label: 'Training Allowed', val: pol.training_allowed },
                            { label: 'Human Review', val: pol.human_review_allowed },
                            { label: 'Model Improvement', val: pol.model_improvement_allowed },
                          ].map((p) => (
                            <div key={p.label} className={`p-2 rounded-lg border flex justify-between ${p.val ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300' : 'bg-slate-950 border-slate-800 text-slate-500'}`}>
                              <span className="text-[10px]">{p.label}</span>
                              {p.val ? <FiCheck className="text-emerald-400" /> : <FiX className="text-slate-600" />}
                            </div>
                          ))}
                        </div>
                        <div className="mt-2 text-[10px] text-slate-500">Retention: {pol.retention_days} days</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ══ 08 AUDIT & CRYPTOGRAPHIC EVIDENCE ══════════════════════ */}
          {activeCenter === '08_AUDIT_EVIDENCE' && (
            <div className="space-y-4">
              <ConstitutionalBanner text="🔒 سجل التدقيق المشفر غير القابل للتعديل: كل تنفيذ يُوثَّق بـ WHO + WHAT + WHEN + WHY + WHICH POLICY + WHICH TICKET + AUDIT HASH (SHA-256). هذا السجل هو الدليل القانوني والتقني على كل عملية تشغيلية." />

              {(activeSubTab === 'trail' || activeSubTab === 'proofs') && (
                <div className="space-y-3">
                  <SectionHeader icon={FiFileText} title={activeSubTab === 'trail' ? 'سجل الأدلة التشغيلية المشفرة (Cryptographic Audit Evidence Trail)' : 'إثبات التوقيعات الرقمية (Cryptographic Proof Registry)'} color="text-emerald-300" />
                  <div className="space-y-3">
                    {DEMO_AUDIT_EVIDENCE_RECORDS.map((rec) => (
                      <div key={rec.execution_id} className={`p-5 rounded-3xl border font-mono space-y-3 text-xs ${rec.decision === 'ALLOW' ? 'bg-slate-900 border-slate-800' : 'bg-red-950/20 border-red-500/40'}`}>
                        <div className="flex justify-between items-center">
                          <span className={`font-bold text-sm ${rec.decision === 'ALLOW' ? 'text-emerald-400' : 'text-red-400'}`}>{rec.execution_id}</span>
                          <div className="flex gap-2 items-center">
                            <span className="text-[10px] text-slate-500">{rec.timestamp?.split('T')[0]}</span>
                            <Badge className={`text-[10px] ${rec.decision === 'ALLOW' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'}`}>{rec.decision}</Badge>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300">
                          <div>Developer: <span className="text-indigo-300">{rec.developer_id}</span></div>
                          <div>Customer: <span className="text-white">{rec.customer_org_id}</span></div>
                          <div>Business Approval: <span className="text-amber-300">{rec.business_approval_id}</span></div>
                          <div>Connection Approval: <span className={rec.connection_approval_id === 'MISSING' ? 'text-red-400' : 'text-purple-300'}>{rec.connection_approval_id}</span></div>
                          <div className="col-span-2">Artifact URN: <span className="text-purple-300">{rec.artifact_urn}</span></div>
                          {activeSubTab === 'proofs' && (
                            <>
                              <div className="col-span-2 truncate">Ticket Signature: <span className="text-emerald-300">{rec.ticket_signature}</span></div>
                              <div className="col-span-2 truncate">Audit Hash (SHA256): <span className="text-amber-300">{rec.audit_hash}</span></div>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ══ 09 SECURITY & EMERGENCY KILL SWITCHES ═══════════════════ */}
          {activeCenter === '09_SECURITY_EMERGENCY' && (
            <div className="space-y-4">
              <ConstitutionalBanner text="🛑 مبدأ الحظر الموجه (Scoped Emergency Control): لا تُوقِف المنظومة بالكامل عند وجود مشكلة. أوقف أصغر نطاق ممكن — ARTIFACT_DISABLE بدلاً من GLOBAL_STOP كلما أمكن ذلك." />

              {activeSubTab === 'kill_switches' && (
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <SectionHeader icon={FiSlash} title="مفاتيح الحظر الموجهة (8 Scoped Kill Switches)" color="text-red-300" />
                    <Button onClick={() => setShowKillSwitchModal(true)} size="sm" className="bg-red-900/60 hover:bg-red-800 text-red-200 text-xs gap-1 border border-red-500/40">
                      <FiAlertTriangle /> تفعيل مفتاح طوارئ
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    {[
                      { level: 'GLOBAL_STOP', desc: 'إيقاف كامل وفوري لجميع تنفيذات Zoon', severity: 'EXTREME', color: 'bg-red-950/40 border-red-600/60 text-red-200' },
                      { level: 'DEVELOPER_DISABLE', desc: 'إيقاف مطور محدد بكافة بيئاته ومنتجاته', severity: 'CRITICAL', color: 'bg-red-950/30 border-red-500/50 text-red-300' },
                      { level: 'PRODUCT_DISABLE', desc: 'إيقاف منتج محدد عبر جميع العملاء', severity: 'HIGH', color: 'bg-red-950/20 border-red-500/40 text-red-300' },
                      { level: 'ARTIFACT_DISABLE', desc: 'سحب وإلغاء حزمة موقعة بعينها', severity: 'HIGH', color: 'bg-amber-950/20 border-amber-500/40 text-amber-300' },
                      { level: 'CUSTOMER_DEPLOYMENT_DISABLE', desc: 'إيقاف نشر عميل محدد دون المساس بالبقية', severity: 'MEDIUM', color: 'bg-amber-950/20 border-amber-500/40 text-amber-300' },
                      { level: 'CONNECTION_DISABLE', desc: 'إلغاء ربط نظام مؤسسي (SAP/Oracle) محدد', severity: 'MEDIUM', color: 'bg-amber-950/20 border-amber-500/40 text-amber-300' },
                      { level: 'CAPABILITY_DISABLE', desc: 'إلغاء قدرة بعينها عبر جميع المطورين والعملاء', severity: 'MEDIUM', color: 'bg-indigo-950/20 border-indigo-500/40 text-indigo-300' },
                      { level: 'MODEL_PROVIDER_DISABLE', desc: 'إيقاف التوجيه لمزود نموذج محدد (OpenAI/Anthropic)', severity: 'LOW', color: 'bg-indigo-950/20 border-indigo-500/40 text-indigo-300' },
                    ].map((k) => (
                      <div key={k.level} className={`p-3 rounded-xl border space-y-1.5 cursor-pointer hover:opacity-90 transition-opacity ${k.color}`}>
                        <div className="flex justify-between items-center">
                          <span className="font-mono text-[10px] font-black">{k.level}</span>
                          <Badge className={`text-[9px] ${k.color}`}>{k.severity}</Badge>
                        </div>
                        <p className="text-[10px] text-slate-300">{k.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeSubTab === 'crl' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiEye} title="سجل إلغاء الشهادات والتراخيص (CRL Revocation Registry)" color="text-amber-300" />
                  {revocations.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 bg-slate-900 rounded-2xl border border-slate-800">
                      <FiCheck className="text-3xl mx-auto mb-2 text-emerald-600" />
                      <p className="text-emerald-400 font-bold">لا توجد إلغاءات نشطة — المنظومة آمنة ✓</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {revocations.map((rev) => (
                        <div key={rev.revocation_id} className={`p-5 rounded-3xl border space-y-2 ${rev.is_active ? 'bg-red-950/20 border-red-500/40 text-red-200' : 'bg-slate-900 border-slate-800 text-slate-400'}`}>
                          <div className="flex justify-between items-center">
                            <span className="font-mono text-xs font-black text-red-300">{rev.revocation_id}</span>
                            <Badge className="bg-red-500/20 text-red-300 text-[10px]">{rev.level}</Badge>
                          </div>
                          <p className="text-xs text-slate-300"><strong>السبب:</strong> {rev.reason}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ══ 10 COMMERCIAL & SETTLEMENTS ════════════════════════════ */}
          {activeCenter === '10_COMMERCIAL' && (
            <div className="space-y-4">
              <ConstitutionalBanner text="💰 المركز التجاري: Developer يكسب 80% من كل تسوية، Zoon تحتفظ بـ 20%. يدير Mother Core الفوترة والكريدتس والتسويات المالية تلقائياً وبشفافية كاملة." />

              {activeSubTab === 'billing' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiDollarSign} title="حالة الفوترة والاشتراكات (Billing Status)" color="text-cyan-300" />
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {developers.map((dev) => {
                      const devLic = licenses.find((l) => l.developer_id === dev.developer_id);
                      return (
                        <div key={dev.developer_id} className="p-4 bg-slate-900 rounded-2xl border border-slate-800 space-y-2 text-xs">
                          <div className="font-bold text-white">{dev.company_name}</div>
                          <Badge className={`text-[10px] ${devLic?.status === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'}`}>{devLic?.plan_type ?? 'UNKNOWN'}</Badge>
                          <div className="text-[10px] text-slate-400">Status: <span className={devLic?.status === 'ACTIVE' ? 'text-emerald-300' : 'text-red-300'}>{devLic?.status ?? 'N/A'}</span></div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeSubTab === 'credits' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiBarChart2} title="رصيد الكريدتس وتتبع الاستخدام (Credits & Consumption)" color="text-amber-300" />
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {developers.map((dev) => (
                      <div key={dev.developer_id} className="p-4 bg-slate-900 rounded-xl border border-slate-800 text-center space-y-2">
                        <div className="text-[10px] text-slate-400 truncate">{dev.company_name}</div>
                        <div className="text-xl font-black text-amber-300">{Math.floor(Math.random() * 400 + 50)} SAR</div>
                        <div className="text-[10px] text-slate-500">Model Credits Used</div>
                        <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div className="h-full bg-amber-500 rounded-full" style={{ width: `${Math.random() * 70 + 20}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeSubTab === 'settlements' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiRefreshCw} title="سجل التسويات المالية (Commercial Settlement Ledger — 80/20 Revenue Share)" color="text-emerald-300" />
                  {settlements.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 bg-slate-900 rounded-2xl border border-slate-800">
                      <FiDollarSign className="text-3xl mx-auto mb-2 text-slate-600" />
                      <p>لا توجد تسويات حالياً</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {settlements.map((set) => (
                        <div key={set.settlement_id} className="p-4 bg-slate-900 rounded-2xl border border-slate-800 flex justify-between items-center text-xs">
                          <div>
                            <h4 className="font-black text-white">{set.company_name}</h4>
                            <p className="text-slate-400">الفترة: {set.billing_period}</p>
                          </div>
                          <div className="text-right font-mono space-y-1">
                            <div className="text-amber-300 font-bold text-sm" suppressHydrationWarning>{set.developer_share_amount_sar.toLocaleString('en-US')} SAR <span className="text-slate-500 text-[10px]">(80%)</span></div>
                            <div className="text-indigo-400" suppressHydrationWarning>{set.zoon_share_amount_sar.toLocaleString('en-US')} SAR <span className="text-slate-500 text-[10px]">(20% Zoon)</span></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeSubTab === 'revenue_share' && (
                <div className="space-y-3">
                  <SectionHeader icon={FiBarChart2} title="هيكل توزيع الإيرادات (Revenue Share Model)" color="text-purple-300" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-5 bg-slate-900 rounded-2xl border border-slate-800 space-y-3 text-xs">
                      <h4 className="font-black text-amber-300 text-base">80% — Developer Share</h4>
                      <p className="text-slate-300">نسبة المطور من كل تسوية مؤسسية — يحق له استلامها شهرياً بعد استيفاء شروط العقد</p>
                      <div className="h-3 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-amber-500 rounded-full" style={{ width: '80%' }} />
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[10px]">
                        <div className="p-2 bg-amber-950/20 border border-amber-500/30 rounded-lg text-amber-300" suppressHydrationWarning>إجمالي مستحق: {settlements.reduce((a, s) => a + s.developer_share_amount_sar, 0).toLocaleString('en-US')} SAR</div>
                        <div className="p-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-400" suppressHydrationWarning>متوسط/مطور: {developers.length > 0 ? (settlements.reduce((a, s) => a + s.developer_share_amount_sar, 0) / developers.length).toFixed(0) : 0} SAR</div>
                      </div>
                    </div>
                    <div className="p-5 bg-slate-900 rounded-2xl border border-slate-800 space-y-3 text-xs">
                      <h4 className="font-black text-indigo-300 text-base">20% — Zoon Platform Revenue</h4>
                      <p className="text-slate-300">حصة منظومة Zoon من التسويات — تُستخدم لتمويل Mother Core والبنية التحتية والحوكمة</p>
                      <div className="h-3 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-indigo-500 rounded-full" style={{ width: '20%' }} />
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[10px]">
                        <div className="p-2 bg-indigo-950/20 border border-indigo-500/30 rounded-lg text-indigo-300" suppressHydrationWarning>إجمالي Zoon: {settlements.reduce((a, s) => a + s.zoon_share_amount_sar, 0).toLocaleString('en-US')} SAR</div>
                        <div className="p-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-400" suppressHydrationWarning>إجمالي المبيعات: {stats.total_gross_revenue_sar.toLocaleString('en-US')} SAR</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ══ 11 IMMUTABLE EVENT TIMELINE ══════════════════════════════ */}
          {activeCenter === '11_TIMELINE' && (
            <div className="space-y-4">
              <ConstitutionalBanner text="📜 سجل الأحداث والعمليات غير القابل للتعديل (Supabase Immutable Event Timeline): كل تسجيل، إصدار ترخيص، تغيير استحقاق، تقييم سياسة، أو تفعيل مفتاح طوارئ يُحفظ فوراً في جدول mc_event_timeline مع التوقيع والـ Audit Hash." />
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <SectionHeader icon={FiActivity} title="سجل الأحداث الفعلي والحي من Supabase (mc_event_timeline)" color="text-purple-300" />
                {eventsTimeline.length === 0 ? (
                  <p className="text-xs text-slate-400 p-4 text-center">لا توجد أحداث مسجلة بعد في Supabase</p>
                ) : (
                  <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                    {eventsTimeline.map((evt) => (
                      <div key={evt.event_id || evt.created_at} className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex justify-between items-center text-xs">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/30 text-[10px] font-mono">{evt.event_type}</Badge>
                            <span className="font-mono text-[10px] text-indigo-400">{evt.entity_type}: {evt.entity_id}</span>
                          </div>
                          <p className="text-white font-bold text-xs">{evt.summary}</p>
                          <div className="text-[10px] text-slate-500 font-mono">Actor: {evt.actor_id}</div>
                        </div>
                        <div className="text-right text-[10px] font-mono text-slate-400 space-y-1">
                          <div>{evt.created_at ? new Date(evt.created_at).toLocaleString('ar-SA') : 'الآن'}</div>
                          <Badge className="bg-emerald-500/10 text-emerald-400 text-[9px] border-emerald-500/20">Supabase Logged</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ── MODALS ────────────────────────────────────────────────────── */}

        {showAddDevModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4" dir="rtl">
            <Card className="w-full max-w-lg bg-slate-900 border-slate-800 text-slate-100 shadow-2xl rounded-3xl overflow-hidden">
              <CardHeader className="bg-slate-950 border-b border-slate-800 p-5">
                <CardTitle className="text-base font-black text-white flex items-center gap-2">
                  <FiUserCheck className="text-purple-400" /> تسجيل كيان مطور جديد
                </CardTitle>
              </CardHeader>
              <form onSubmit={handleRegisterDev}>
                <CardContent className="p-5 space-y-3 text-xs">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-300">نوع الكيان:</label>
                    <select value={newDevType} onChange={(e) => setNewDevType(e.target.value as any)} className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100">
                      <option value="CERTIFIED_FREELANCER">Certified Freelancer (مطور مستقل معتمد)</option>
                      <option value="ENTERPRISE_COMPANY">Enterprise Company (شركة مؤسسية)</option>
                      <option value="STANDARD_COMPANY">Standard Company (شركة تطوير)</option>
                      <option value="ACADEMIC">Academic / Student (أكاديمي/باحث)</option>
                      <option value="INTERNAL_PARTNER">Internal Zoon Partner (شريك موصلات)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-300">الاسم / اسم الشركة:</label>
                    <Input value={newDevName} onChange={(e) => setNewDevName(e.target.value)} placeholder="أحمد محمد - Freelancer" className="bg-slate-950 border-slate-800 text-xs" required />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-300">البريد الإلكتروني المعتمد:</label>
                    <Input value={newDevEmail} onChange={(e) => setNewDevEmail(e.target.value)} type="email" placeholder="dev@company.sa" className="bg-slate-950 border-slate-800 text-xs" required />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-300">باقة الترخيص:</label>
                    <select value={newDevPlan} onChange={(e) => setNewDevPlan(e.target.value as any)} className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100">
                      <option value="DEVELOPER_ENTERPRISE">Developer Enterprise</option>
                      <option value="DEVELOPER_STANDARD">Developer Standard</option>
                      <option value="COMMUNITY">Community</option>
                      <option value="DIRECT_ENTERPRISE">Direct Enterprise</option>
                    </select>
                  </div>
                </CardContent>
                <CardFooter className="bg-slate-950 border-t border-slate-800 p-4 flex justify-between">
                  <Button type="button" variant="outline" onClick={() => setShowAddDevModal(false)} className="border-slate-700 text-slate-300 text-xs">إلغاء</Button>
                  <Button type="submit" className="bg-purple-600 hover:bg-purple-500 font-bold px-6 text-xs">حفظ وتوليد الترخيص السيادي 🚀</Button>
                </CardFooter>
              </form>
            </Card>
          </div>
        )}

        {showAddReleaseModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4" dir="rtl">
            <Card className="w-full max-w-lg bg-slate-900 border-slate-800 text-slate-100 shadow-2xl rounded-3xl overflow-hidden">
              <CardHeader className="bg-slate-950 border-b border-slate-800 p-5">
                <CardTitle className="text-base font-black text-white flex items-center gap-2">
                  <FiZap className="text-amber-400" /> إضافة إصدار رسمي جديد
                </CardTitle>
              </CardHeader>
              <form onSubmit={handleRegisterRelease}>
                <CardContent className="p-5 space-y-3 text-xs">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-300">رقم الإصدار (Semantic Version):</label>
                    <Input value={newVersion} onChange={(e) => setNewVersion(e.target.value)} placeholder="3.4.0" className="bg-slate-950 border-slate-800 text-xs font-mono" required />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-300">نوع الإصدار:</label>
                    <select value={newReleaseType} onChange={(e) => setNewReleaseType(e.target.value as any)} className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100">
                      <option value="STABLE">STABLE</option>
                      <option value="BETA">BETA</option>
                      <option value="LTS">LTS</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-300">ملاحظات الإصدار:</label>
                    <textarea value={newReleaseNotes} onChange={(e) => setNewReleaseNotes(e.target.value)} rows={3} placeholder="تحسينات وميزات هذا الإصدار..." className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200" required />
                  </div>
                </CardContent>
                <CardFooter className="bg-slate-950 border-t border-slate-800 p-4 flex justify-between">
                  <Button type="button" variant="outline" onClick={() => setShowAddReleaseModal(false)} className="border-slate-700 text-slate-300 text-xs">إلغاء</Button>
                  <Button type="submit" className="bg-amber-600 hover:bg-amber-500 font-bold px-6 text-xs">نشر الإصدار الرسمي 🎉</Button>
                </CardFooter>
              </form>
            </Card>
          </div>
        )}

        {showKillSwitchModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4" dir="rtl">
            <Card className="w-full max-w-lg bg-slate-900 border-slate-800 text-slate-100 shadow-2xl rounded-3xl overflow-hidden">
              <CardHeader className="bg-red-950/50 border-b border-red-800 p-5">
                <CardTitle className="text-base font-black text-red-400 flex items-center gap-2">
                  <FiSlash /> تفعيل أمر إلغاء طارئ (Scope-Based Emergency Control)
                </CardTitle>
              </CardHeader>
              <form onSubmit={handleTriggerKillSwitch}>
                <CardContent className="p-5 space-y-3 text-xs">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-300">نطاق الحظر (Target Scope):</label>
                    <select value={ksLevel} onChange={(e) => setKsLevel(e.target.value as any)} className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100">
                      <option value="DEPLOYMENT_DISABLE">DEPLOYMENT_DISABLE — إلغاء بيئة واحدة</option>
                      <option value="DEVELOPER_DISABLE">DEVELOPER_DISABLE — إلغاء مطور كامل</option>
                      <option value="TENANT_DISABLE">TENANT_DISABLE — إلغاء مستأجر محدد</option>
                      <option value="GLOBAL_DISABLE">GLOBAL_DISABLE ⚠️ — إيقاف كلي طارئ</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-300">المعرّف المستهدف (Target ID):</label>
                    <Input value={ksTargetId} onChange={(e) => setKsTargetId(e.target.value)} placeholder="lic-alpha-2026-001" className="bg-slate-950 border-slate-800 text-xs font-mono" required />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-300">سبب الإلغاء والمبرر القانوني:</label>
                    <textarea value={ksReason} onChange={(e) => setKsReason(e.target.value)} rows={3} placeholder="سبب تفعيل مفتاح الطوارئ..." className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200" required />
                  </div>
                </CardContent>
                <CardFooter className="bg-slate-950 border-t border-slate-800 p-4 flex justify-between">
                  <Button type="button" variant="outline" onClick={() => setShowKillSwitchModal(false)} className="border-slate-700 text-slate-300 text-xs">إلغاء</Button>
                  <Button type="submit" className="bg-red-600 hover:bg-red-500 font-bold px-6 text-xs">تنفيذ الإلغاء الصارم 🛑</Button>
                </CardFooter>
              </form>
            </Card>
          </div>
        )}

        {/* ── PENDING APPROVALS INBOX MODAL ────────────────────────── */}
        {showPendingInboxModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4" dir="rtl">
            <Card className="w-full max-w-2xl bg-slate-900 border-slate-800 text-slate-100 shadow-2xl rounded-3xl overflow-hidden max-h-[85vh] flex flex-col">
              <CardHeader className="bg-slate-950 border-b border-slate-800 p-5 flex flex-row justify-between items-center">
                <CardTitle className="text-base font-black text-amber-400 flex items-center gap-2">
                  <FiAlertTriangle /> صندوق الموافقات السيادية المعلقة (Dual Approval Inbox)
                </CardTitle>
                <Button size="sm" variant="outline" onClick={handleCreateDemoApprovalRequest} className="text-[11px] border-amber-500/40 text-amber-300 hover:bg-amber-950/30">
                  + طلب موافقة تجريبي 💡
                </Button>
              </CardHeader>
              <CardContent className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
                {pendingBusinessNeeds.length === 0 && pendingConnections.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 space-y-3">
                    <FiCheckCircle className="text-4xl text-emerald-400 mx-auto" />
                    <p className="font-bold text-sm text-white">لا توجد طلبات موافقة معلقة حالياً في Supabase</p>
                    <p className="text-xs text-slate-500">اضغط "+ طلب موافقة تجريبي" أعلاه لتوليد طلبات موافقة لاختبار عملية الاعتماد والرفض الحية.</p>
                  </div>
                ) : (
                  <>
                    {/* Business Need Approvals */}
                    {pendingBusinessNeeds.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="font-bold text-amber-300 flex items-center gap-1.5 text-xs">
                          <FiUserCheck /> طلبات الاحتياج التجاري المعلقة ({pendingBusinessNeeds.length}):
                        </h4>
                        {pendingBusinessNeeds.map((bn) => (
                          <div key={bn.approval_id} className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
                            <div className="flex justify-between items-center font-mono text-[10px]">
                              <span className="text-amber-400 font-bold">{bn.approval_id}</span>
                              <Badge className="bg-amber-500/20 text-amber-300 text-[9px]">{bn.status}</Badge>
                            </div>
                            <div className="text-xs font-bold text-white">القدرة المطلوبة: <span className="text-indigo-300">{bn.capability}</span></div>
                            <div className="text-[11px] text-slate-400">المؤسسة: {bn.customer_org_id} | صاحب الحاجة: {bn.business_owner_id}</div>
                            {bn.justification && <p className="text-[10px] text-slate-400 bg-slate-900 p-2 rounded-lg border border-slate-800 font-sans">{bn.justification}</p>}
                            <div className="flex gap-2 pt-1">
                              <Button size="sm" onClick={() => handleApproveBusinessNeed(bn.approval_id)} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex-1 gap-1">
                                <FiCheck /> اعتماد (Approve 🟢)
                              </Button>
                              <Button size="sm" onClick={() => handleRejectBusinessNeed(bn.approval_id)} className="bg-red-600/80 hover:bg-red-500 text-white font-bold text-xs flex-1 gap-1">
                                <FiX /> رفض (Reject 🔴)
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Connection Approvals */}
                    {pendingConnections.length > 0 && (
                      <div className="space-y-2 pt-2">
                        <h4 className="font-bold text-cyan-300 flex items-center gap-1.5 text-xs">
                          <FiServer /> طلبات الربط بالنظم المعلقة ({pendingConnections.length}):
                        </h4>
                        {pendingConnections.map((conn) => (
                          <div key={conn.approval_id} className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
                            <div className="flex justify-between items-center font-mono text-[10px]">
                              <span className="text-cyan-400 font-bold">{conn.approval_id}</span>
                              <Badge className="bg-cyan-500/20 text-cyan-300 text-[9px]">{conn.connection_type || 'READ_ONLY'}</Badge>
                            </div>
                            <div className="text-xs font-bold text-white">النظام المستهدف: <span className="text-cyan-300">{conn.system_name}</span></div>
                            <div className="text-[11px] text-slate-400">مسؤول النظام: {conn.connection_owner_id}</div>
                            <div className="flex gap-2 pt-1">
                              <Button size="sm" onClick={() => handleApproveConnection(conn.approval_id)} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex-1 gap-1">
                                <FiCheck /> اعتماد الربط (Approve 🟢)
                              </Button>
                              <Button size="sm" onClick={() => handleRejectConnection(conn.approval_id)} className="bg-red-600/80 hover:bg-red-500 text-white font-bold text-xs flex-1 gap-1">
                                <FiX /> رفض الربط (Reject 🔴)
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </CardContent>
              <CardFooter className="bg-slate-950 border-t border-slate-800 p-4 flex justify-end">
                <Button type="button" onClick={() => setShowPendingInboxModal(false)} className="bg-slate-800 hover:bg-slate-700 text-white text-xs">إغلاق</Button>
              </CardFooter>
            </Card>
          </div>
        )}

        {/* ── PUBLISH SIGNED ARTIFACT MODAL ────────────────────────── */}
        {showPublishArtifactModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4" dir="rtl">
            <Card className="w-full max-w-lg bg-slate-900 border-slate-800 text-slate-100 shadow-2xl rounded-3xl overflow-hidden">
              <CardHeader className="bg-slate-950 border-b border-slate-800 p-5">
                <CardTitle className="text-base font-black text-white flex items-center gap-2">
                  <FiPackage className="text-purple-400" /> رفع وتوقيع حزمة جديدة (Signed Artifact)
                </CardTitle>
              </CardHeader>
              <form onSubmit={handlePublishArtifact}>
                <CardContent className="p-5 space-y-3 text-xs">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-300">المطور / الشركة الناشرة:</label>
                    <select value={newArtCompanyId} onChange={(e) => setNewArtCompanyId(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100">
                      {developers.map((dev) => (
                        <option key={dev.developer_id} value={dev.developer_id}>{dev.company_name} ({dev.developer_id})</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-300">نوع الحزمة (Artifact Type):</label>
                    <select value={newArtType} onChange={(e) => setNewArtType(e.target.value as any)} className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100">
                      <option value="AGENT">AGENT (وكيل آلي ذكي)</option>
                      <option value="WORKFLOW">WORKFLOW (سلسلة إجراءات متسلسلة)</option>
                      <option value="CONNECTOR">CONNECTOR (موصل أنظمة مؤسسية)</option>
                      <option value="CAPABILITY_PACK">CAPABILITY_PACK (حزمة قدرات)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-300">معرّف URN الموحد للحزمة:</label>
                    <Input value={newArtUrn} onChange={(e) => setNewArtUrn(e.target.value)} placeholder="zoon:agent:finance-analyzer:v1.0.0" className="bg-slate-950 border-slate-800 text-xs font-mono" required />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-300">رقم الإصدار (Version):</label>
                    <Input value={newArtVer} onChange={(e) => setNewArtVer(e.target.value)} placeholder="1.0.0" className="bg-slate-950 border-slate-800 text-xs font-mono" required />
                  </div>
                </CardContent>
                <CardFooter className="bg-slate-950 border-t border-slate-800 p-4 flex justify-between">
                  <Button type="button" variant="outline" onClick={() => setShowPublishArtifactModal(false)} className="border-slate-700 text-slate-300 text-xs">إلغاء</Button>
                  <Button type="submit" className="bg-purple-600 hover:bg-purple-500 font-bold px-6 text-xs">توقيع رقمي ونشر في Supabase 🚀</Button>
                </CardFooter>
              </form>
            </Card>
          </div>
        )}

      </div>
    </TooltipProvider>
  );
};

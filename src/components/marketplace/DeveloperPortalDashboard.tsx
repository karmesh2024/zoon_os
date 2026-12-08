
/*  */
'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  FiCode, FiKey, FiPlus, FiRotateCw, FiTrash2,
  FiUploadCloud, FiActivity, FiShield, FiCheckCircle, FiAlertCircle,
  FiBox, FiCpu, FiLayers, FiLock, FiTerminal, FiAward, FiCheckSquare,
  FiPlay, FiSearch, FiPackage, FiZap, FiSettings, FiList, FiDownload, FiBriefcase, FiDatabase
} from 'react-icons/fi';
import { DeveloperPortalService, DeveloperProject, DeveloperApiKey } from '@/core/extension/developer-portal';
import { C4ProductionRuntimeEngine, RealCredentialBroker } from '@/core/c4/production-runtime-engine';
import { ExtensionRegistryManager } from '@/core/extension/extension-registry';
import { MarketplaceService, MarketplaceExtensionSummary } from '@/services/marketplace-service';
import { AgentBuilderWizardModal } from '@/components/zoon-os/admin/AgentBuilderWizardModal';
import { DeveloperProductWorkspace, TracesPanel, ProjectSettingsPanel, CertificationPanel } from './workspace/DeveloperProductWorkspace';
import { ProjectCommandCenterOverview } from './workspace/ProjectCommandCenterOverview';
import { FirstCapabilityWizard } from './workspace/FirstCapabilityWizard';
import { IntegrationOnboardingWizard } from './workspace/IntegrationOnboardingWizard';
import { WorkspaceConnections } from './workspace/WorkspaceConnections';
import { WorkspaceBuild } from './workspace/WorkspaceBuild';
import { WorkspaceWorkflowStudio } from './workspace/WorkspaceWorkflowStudio';
import { WorkspaceSwarmStudio } from './workspace/WorkspaceSwarmStudio';
import { WorkspaceKnowledge } from './workspace/WorkspaceKnowledge';
import { WorkspaceTestLab } from './workspace/WorkspaceTestLab';
import { WorkspaceExport } from './workspace/WorkspaceExport';
import { UnifiedBuildStudioEntry } from './workspace/UnifiedBuildStudioEntry';
import { WorkspaceEvaluations, WorkspaceMarketplace } from './workspace/WorkspaceEvalAndMarketplace';
import { RealDataWorkspacePanel } from '@/domains/bd-connect/RealDataWorkspacePanel';
import { CustomerConnectionService } from '@/domains/bd-connect/customer-connection-service';
import { DeveloperPlatformService, ByokProviderConfig, ExportedPackageArtifact } from '@/core/developer-platform/developer-platform-service';
import { toast } from 'sonner';
import {
  DeveloperLandingFlow,
  SmartOnboardingBanner,
  DeveloperJourneyStage,
  DeveloperProject as OnboardingProject,
} from './DeveloperLandingFlow';

export type CapabilityType = 'CONNECTOR' | 'AGENT' | 'TOOL' | 'SKILL' | 'WORKFLOW' | 'SWARM_TEAM';

export interface ConnectorConfig {
  systemType: 'SAP' | 'WORKDAY' | 'ORACLE' | 'CUSTOM';
  protocol: 'REST' | 'ODATA' | 'SOAP' | 'GRAPHQL' | 'CUSTOM';
  authType: 'OAUTH2' | 'API_KEY' | 'CERTIFICATE' | 'MANAGED';
  devTestUrl: string;
  operations: string[];
  businessObjects: string[];
}

export interface ToolConfig {
  runtime: 'NODEJS' | 'PYTHON' | 'CUSTOM';
  inputSchema: string;
  outputSchema: string;
  errorContract: string;
  handlerCode: string;
  memoryMb: number;
  timeoutMs: number;
}

export interface SkillConfig {
  purpose: string;
  inputSchema: string;
  outputSchema: string;
  steps: Array<{ id: string; type: string; ref: string; label: string }>;
  errorStrategy: string;
}

export interface AgentConfig {
  goal: string;
  modelId: string;
  instructions: string;
  attachedSkills: string[];
  attachedTools: string[];
  memory: 'SESSION' | 'PERSISTENT' | 'NONE';
  maxSteps: number;
  allowedDomains: string;
  forbiddenActions: string;
}

export interface WorkflowConfig {
  trigger: 'MANUAL' | 'EVENT' | 'SCHEDULE';
  inputSchema: string;
  outputSchema: string;
  steps: Array<{ id: string; type: string; label: string; ref: string }>;
  failureStrategy: string;
  slaDurationMin: number;
}

export interface SwarmConfig {
  mission: string;
  coordinatorRef: string;
  members: Array<{ id: string; agentRef: string; role: string; capabilities: string[] }>;
  delegationRules: Array<{ agentId: string; capabilities: string[] }>;
  sharedContextScope: 'READ_ONLY' | 'READ_WRITE';
  failureStrategy: string;
}

export interface DeveloperCapabilityItem {
  id: string;
  project_id?: string;
  name: string;
  type: CapabilityType;
  version: string;
  description: string;
  input_schema?: string;
  output_schema?: string;
  handler_code?: string;
  type_config?: ConnectorConfig | ToolConfig | SkillConfig | AgentConfig | WorkflowConfig | SwarmConfig | Record<string, any>;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  certified: boolean;
  published: boolean;
  status: 'DRAFT' | 'TESTED' | 'MANIFEST_VALIDATED' | 'CERTIFIED' | 'PUBLISHED';
  manifest_hash?: string;
}

import {
  getProjectSecurityTier,
  ProjectSecurityTier,
  SecurityTierEvaluation,
  AsyncProjectContextGuard,
} from '@/domains/developer-platform/project-context-governance';
export type { ProjectSecurityTier, SecurityTierEvaluation };
export { getProjectSecurityTier, AsyncProjectContextGuard };

export interface ActiveDeveloperProject extends DeveloperProject {
  organization: string;
  systemType: string;
  integrationStatus: 'CONNECTED' | 'WAITING_APPROVAL' | 'IN_PROGRESS' | 'PENDING';
  progressPercent: number;
  capabilityNotes: string;
  environment: string;
  approvedScope: string;
  capabilitiesCount: number;
}

const DEFAULT_ACTIVE_PROJECTS: ActiveDeveloperProject[] = [
  {
    id: 'proj_ghannam_procurement',
    developer_id: 'dev_alpha_101',
    name: 'شركة الغنام للمقاولات — Procurement Integration',
    description: 'مشروع حقيقي لربط نظام إدارة أوامر الشراء والمواصفات لشركة الغنام للمقاولات',
    organization: 'شركة الغنام للمقاولات',
    systemType: 'SAP S/4HANA Enterprise Procurement',
    integrationStatus: 'CONNECTED',
    progressPercent: 85,
    capabilityNotes: 'تم ربط أوامر الشراء (PO) وإدارة الموردين، وجاري بناء قدرة متابعة التوريد آلياً (CG-1042 — procurement.po.followup).',
    environment: 'Development Sandbox',
    approvedScope: 'READ_WRITE',
    capabilitiesCount: 3,
    created_at: new Date(Date.now() - 7 * 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'proj_alamal_hospital_hr',
    developer_id: 'dev_alpha_101',
    name: 'مستشفى الأمل التخصصي — الموارد البشرية والكوادر',
    description: 'مشروع الربط المؤسسي لإدارة الرواتب وشيفتات الأطباء والكوادر الطبية',
    organization: 'مستشفى الأمل التخصصي',
    systemType: 'Workday HR Enterprise / Healthcare ERP',
    integrationStatus: 'WAITING_APPROVAL',
    progressPercent: 45,
    capabilityNotes: 'تم إرسال طلب الربط برمجياً إلى BD-CONNECT، وفي انتظار موافقة مالك النظام من طرف المستشفى لتفعيل التفويض.',
    environment: 'Development Sandbox',
    approvedScope: 'READ_ONLY (Pending)',
    capabilitiesCount: 1,
    created_at: new Date(Date.now() - 3 * 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'proj_alamal_contracting_procurement',
    developer_id: 'dev_alpha_101',
    name: 'شركة الأمل للمقاولات — Procurement Integration',
    description: 'مشروع تكامل العقود وإجراءات التوريد وإدارة المستندات لشركة الأمل',
    organization: 'شركة الأمل للمقاولات',
    systemType: 'SAP S/4HANA Enterprise Procurement',
    integrationStatus: 'CONNECTED',
    progressPercent: 100,
    capabilityNotes: 'الربط والتفويض مكتملان بنجاح. تم اعتماد ونشر كافة قدرات وموائمات العقود في المتجر.',
    environment: 'Development Sandbox',
    approvedScope: 'READ_WRITE',
    capabilitiesCount: 4,
    created_at: new Date(Date.now() - 14 * 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
];

interface DeveloperPortalDashboardProps {
  developerId?: string;
}

export const DeveloperPortalDashboard: React.FC<DeveloperPortalDashboardProps> = ({
  developerId = 'dev_alpha_101',
}) => {
  // ── Onboarding Journey State ────────────────────────────────
  // 'DEVELOPER_START' = show landing flow; 'POST_ONBOARDING_CONSOLE' = show full console
  const [journeyStage, setJourneyStage] = useState<DeveloperJourneyStage>('DEVELOPER_START');
  const [onboardingProject, setOnboardingProject] = useState<OnboardingProject | null>(null);

  const [projects, setProjects] = useState<DeveloperProject[]>([]);
  const [activeProjects, setActiveProjects] = useState<ActiveDeveloperProject[]>(DEFAULT_ACTIVE_PROJECTS);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('proj_ghannam_procurement');
  // Asynchronous Project Context Guard (UX-01C-H Stale-Response & Race-Condition Protection)
  const asyncContextGuard = React.useRef(new AsyncProjectContextGuard('proj_ghannam_procurement'));
  const [activeTab, setActiveTab] = useState<
    'HOME' | 'MY_WORKSPACE' | 'CONNECTIONS' | 'INTEGRATION_ONBOARDING_WIZARD' | 'FIRST_CAPABILITY_WIZARD' | 'BUILD' | 'TEST_RUN' | 'DISCOVERY' | 'CERTIFICATION_PUBLISH' | 'MARKETPLACE_VIEW' | 'PROJECTS' | 'KEYS' | 'CANARY' | 'BYOK_KEYS' | 'ED25519_PACKAGES'
  >('HOME');
  const [isWizardOpen, setIsWizardOpen] = useState(false);

  // ── Unified 5 Pillars Navigation State (UX-01B Architecture) ──
  const [activePillar, setActivePillar] = useState<
    'HOME_PROJECTS' | 'INTEGRATION' | 'BUILD_STUDIO' | 'TEST_RELEASE' | 'SETTINGS_ADVANCED' | 'MARKETPLACE'
  >('HOME_PROJECTS');
  const [pillarSubTab, setPillarSubTab] = useState<string>('OVERVIEW');

  // Active Project Reference for Context Bar
  const currentActiveProject =
    activeProjects.find(p => p.id === selectedProjectId) ||
    activeProjects[0] ||
    DEFAULT_ACTIVE_PROJECTS[0];

  const navigatePillar = (
    pillar: 'HOME_PROJECTS' | 'INTEGRATION' | 'BUILD_STUDIO' | 'TEST_RELEASE' | 'SETTINGS_ADVANCED' | 'MARKETPLACE',
    subTab: string,
    legacyTab?: any
  ) => {
    setActivePillar(pillar);
    setPillarSubTab(subTab);
    if (legacyTab) setActiveTab(legacyTab);
  };

  // Integration & Boundary Details (Level 1 Onboarding)
  const [integrationOrgName, setIntegrationOrgName] = useState('شركة الأمل للمقاولات');
  const [integrationProjName, setIntegrationProjName] = useState('Procurement Integration Project');
  const [integrationSystemType, setIntegrationSystemType] = useState('SAP S/4HANA Enterprise Procurement');
  const [isIntegrationApproved, setIsIntegrationApproved] = useState(false);
  const [integrationScope, setIntegrationScope] = useState('READ_ONLY');
  // Tracks when a project just got APPROVED so we can show the "ready" banner
  const [justApprovedProject, setJustApprovedProject] = useState<ActiveDeveloperProject | null>(null);

  // Handler called when Landing Flow completes project setup
  const handleEnterConsole = (project: OnboardingProject) => {
    setOnboardingProject(project);
    setIntegrationOrgName(project.organization);
    setIntegrationProjName(project.name);
    setJourneyStage('INTEGRATION_WIZARD_A');
    setActiveTab('INTEGRATION_ONBOARDING_WIZARD');
  };

  /**
   * Skip Onboarding ≠ Skip Governance.
   * Developer enters the console without guided onboarding, but:
   * - Core Sandbox isolation remains enforced
   * - BD-CONNECT authorization is still required for customer data
   * - No production capability publishing without Core signature
   * - journeyStage = POST_ONBOARDING_CONSOLE is DISPLAY-ONLY: it means
   *   the developer chose to skip, NOT that governance was bypassed.
   */
  const handleSkipToConsole = () => {
    // Entering the console is a navigation choice, not customer authorization.
    // Preserve the independently established integration approval state.
    setJourneyStage('POST_ONBOARDING_CONSOLE');
    setActiveTab('HOME');
  };

  /**
   * Evaluate whether a Business Domain Capability Gap exists.
   * In production, this would query ZOON CORE / backend for
   * unresolved CapabilityRequirement records linked to this project.
   *
   * ARCHITECTURAL RULE:
   *   INTEGRATION_READY and CAPABILITY_GAP are TWO INDEPENDENT STATES.
   *   Integration completing does NOT automatically mean a gap exists.
   *   A gap only exists when a Business Domain has submitted a
   *   CapabilityRequirement that is not yet fulfilled.
   *
   * For the Golden Vertical Demo: CG-1042 is pre-seeded as an
   * open requirement from the Procurement Business Domain.
   */
  const evaluateCapabilityGap = (currentStage: DeveloperJourneyStage): DeveloperJourneyStage => {
    // In production: query Core for open CapabilityRequirement records.
    // Demo evidence: CG-1042 exists as an open requirement from Procurement Domain.
    const DEMO_OPEN_REQUIREMENTS = ['CG-1042']; // would come from backend
    const hasOpenGap = DEMO_OPEN_REQUIREMENTS.length > 0;
    if (currentStage === 'INTEGRATION_READY' && hasOpenGap) {
      return 'CAPABILITY_GAP';
    }
    return currentStage;
  };

  // New Project State
  const [newProjName, setNewProjName] = useState('');
  const [newProjDesc, setNewProjDesc] = useState('');
  const [showProjModal, setShowProjModal] = useState(false);

  // ── Project-Scoped Capabilities Baseline (UX-01C Architecture) ──
  const [capabilities, setCapabilities] = useState<DeveloperCapabilityItem[]>([
    // ── Project 1: شركة الغنام للمقاولات (Ghannam Procurement) ──
    {
      id: 'cap.procurement.po.followup',
      project_id: 'proj_ghannam_procurement',
      name: 'Procurement PO Followup Capability (CG-1042)',
      type: 'WORKFLOW',
      version: '1.0.0',
      description: 'متابعة أوامر الشراء المعلقة آلياً ومطابقة بنود التوريد وجداول الاستلام مع نظام المشتريات.',
      input_schema: '{"po_number": "string", "supplier_id": "string"}',
      output_schema: '{"status": "CONFIRMED", "delivery_date": "string"}',
      risk_level: 'MEDIUM',
      certified: true,
      published: false,
      status: 'TESTED',
      manifest_hash: 'c1042_ghannam_hash',
    },
    {
      id: 'conn.sap.procurement.adapter',
      project_id: 'proj_ghannam_procurement',
      name: 'SAP S/4HANA Procurement Adapter',
      type: 'CONNECTOR',
      version: '1.2.0',
      description: 'موصل OData معتمد لقراءة أوامر الشراء والربط مع SAP S/4HANA في ساندبوكس التطوير.',
      input_schema: '{"entity": "A_PurchaseOrder", "filter": "string"}',
      output_schema: '{"orders": "array"}',
      risk_level: 'MEDIUM',
      certified: true,
      published: true,
      status: 'PUBLISHED',
      manifest_hash: 'sap_po_adapter_hash',
    },
    {
      id: 'tool.po.status.checker',
      project_id: 'proj_ghannam_procurement',
      name: 'PO Status & Milestone Checker Tool',
      type: 'TOOL',
      version: '1.0.0',
      description: 'أداة للتحقق من مرحلة الإنجاز وتنبيه المسؤولين بتأخر التوريد.',
      input_schema: '{"po_id": "string"}',
      output_schema: '{"days_delayed": "number", "status": "string"}',
      risk_level: 'LOW',
      certified: true,
      published: true,
      status: 'PUBLISHED',
      manifest_hash: 'tool_po_checker_hash',
    },

    // ── Project 2: مستشفى الأمل التخصصي (Al-Amal Hospital HR) ──
    {
      id: 'tool.tardiness.calculator',
      project_id: 'proj_alamal_hospital_hr',
      name: 'Tardiness Calculator Tool',
      type: 'TOOL',
      version: '1.0.0',
      description: 'أداة حساب نسب التأخير للشيفتات الليلية وحساب الساعات الإضافية للكوادر الطبية.',
      input_schema: '{"shift_hours": "number", "arrival_timestamp": "string"}',
      output_schema: '{"tardiness_minutes": "number", "penalty_score": "number"}',
      handler_code: 'export function calculateTardiness(input) { return { tardiness_minutes: 15 }; }',
      risk_level: 'LOW',
      certified: false,
      published: false,
      status: 'DRAFT',
      manifest_hash: 'b9e77104f987a654',
    },

    // ── Project 3: شركة الأمل للمقاولات (Al-Amal Contracting Procurement) ──
    {
      id: 'conn.dev.sap.hr',
      project_id: 'proj_alamal_contracting_procurement',
      name: 'SAP S/4HANA HR Extension Adapter',
      type: 'CONNECTOR',
      version: '1.0.0',
      description: 'موصل معتمد لنظام SAP S/4HANA لإدارة الموارد البشرية وشبكة الموظفين.',
      input_schema: '{"entity": "A_Employee", "filter": "string"}',
      output_schema: '{"status": "SUCCESS", "records": "array"}',
      handler_code: 'export async function handleSapQuery(payload) { return { status: "MOCK_SAP_DATA" }; }',
      risk_level: 'MEDIUM',
      certified: true,
      published: true,
      status: 'PUBLISHED',
      manifest_hash: 'a1f89c02d123e456',
    },
    {
      id: 'swarm.payroll.reconciliation',
      project_id: 'proj_alamal_contracting_procurement',
      name: 'Payroll Reconciliation Swarm Team',
      type: 'SWARM_TEAM',
      version: '1.0.0',
      description: 'فريق سرب متكامل لمطابقة كشوف الرواتب واستخراج المستثنيات آلياً.',
      input_schema: '{"period": "string", "departments": "array"}',
      output_schema: '{"reconciled": "boolean", "discrepancies": "array"}',
      risk_level: 'HIGH',
      certified: false,
      published: false,
      status: 'TESTED',
      manifest_hash: 'c3d4e5f678901234',
    },
    {
      id: 'tool.contract.validator',
      project_id: 'proj_alamal_contracting_procurement',
      name: 'Contract Terms Validator Tool',
      type: 'TOOL',
      version: '1.1.0',
      description: 'أداة فحص بنود العقود والشروط الجزائية ومقارنتها بدفاتر التوريد.',
      input_schema: '{"contract_id": "string"}',
      output_schema: '{"valid": "boolean", "clauses_matched": "number"}',
      risk_level: 'LOW',
      certified: true,
      published: true,
      status: 'PUBLISHED',
      manifest_hash: 'contract_val_hash',
    },
    {
      id: 'skill.supplier.risk',
      project_id: 'proj_alamal_contracting_procurement',
      name: 'Supplier Risk Analysis Skill',
      type: 'SKILL',
      version: '2.0.0',
      description: 'مهارة حساب مؤشرات المخاطر الائتمانية واللوجستية للموردين.',
      input_schema: '{"supplier_id": "string"}',
      output_schema: '{"risk_score": "number", "category": "string"}',
      risk_level: 'MEDIUM',
      certified: true,
      published: true,
      status: 'PUBLISHED',
      manifest_hash: 'supp_risk_hash',
    },
  ]);

  // Scoped project capabilities view (strict project isolation)
  const filteredProjectCapabilities = React.useMemo(() => {
    return capabilities.filter(c => c.project_id === selectedProjectId);
  }, [capabilities, selectedProjectId]);

  // Create Component Form Base State
  const [builderName, setBuilderName] = useState('');
  const [builderType, setBuilderType] = useState<CapabilityType>('TOOL');
  const [builderVersion, setBuilderVersion] = useState('1.0.0');
  const [builderDesc, setBuilderDesc] = useState('');
  const [builderInputSchema, setBuilderInputSchema] = useState('{"param1": "string"}');
  const [builderOutputSchema, setBuilderOutputSchema] = useState('{"result": "string"}');
  const [builderCode, setBuilderCode] = useState('export function main(args) {\n  return { success: true, timestamp: Date.now() };\n}');

  // Test Runner State
  const [selectedTestCapId, setSelectedTestCapId] = useState<string>('tool.tardiness.calculator');
  const [testPayload, setTestPayload] = useState('{\n  "period": "2026-09",\n  "employee_id": "EMP-9920"\n}');
  const [testLogOutput, setTestLogOutput] = useState<any>(null);
  const [isExecutingTest, setIsExecutingTest] = useState(false);

  // Discovery / Install State
  const [installedDevProjectCaps, setInstalledDevProjectCaps] = useState<string[]>([]);
  const [searchDiscovery, setSearchDiscovery] = useState('');

  // Marketplace Extensions State
  const [publishedMarketplaceItems, setPublishedMarketplaceItems] = useState<MarketplaceExtensionSummary[]>([]);

  const syncActiveProjects = () => {
    try {
      const reqs = CustomerConnectionService.listApprovalRequests();

      // Build a keyed map for dynamic (service-sourced) projects — keyed by requestId
      const dynamicMap = new Map<string, ActiveDeveloperProject>();
      reqs.forEach((req) => {
        const isApproved = req.status === 'APPROVED';
        const dynId = `proj_${req.requestId.replace('#', '').replace(/-/g, '_').toLowerCase()}`;
        dynamicMap.set(dynId, {
          id: dynId,
          developer_id: req.developerId || developerId,
          name: req.projectName,
          description: `مشروع تكامل الربط المؤسسي لنظام ${req.systemName} الخاص بـ ${req.organizationName}`,
          organization: req.organizationName || req.projectName,
          systemType: req.systemName,
          integrationStatus: isApproved ? 'CONNECTED' : 'WAITING_APPROVAL',
          progressPercent: isApproved ? 100 : 45,
          capabilityNotes: isApproved
            ? 'تم الربط والتفويض بنجاح عبر BD-CONNECT. الاتصال نشط والقدرات جاهزة للتأطير والتنفيذ.'
            : 'تم إرسال طلب الربط برمجياً إلى BD-CONNECT، وفي انتظار موافقة مسؤول المنظمة لتفعيل التفويض.',
          environment: req.environment || 'Development Sandbox',
          approvedScope: req.requestedScope || 'READ_ONLY',
          capabilitiesCount: isApproved ? 2 : 0,
          created_at: req.submittedAt,
          updated_at: req.approvedAt || req.submittedAt,
        });
      });

      setActiveProjects((prev) => {
        // Start with the dynamic map — dynamic always wins for its own IDs
        const merged = new Map<string, ActiveDeveloperProject>(dynamicMap);
        // Add static/manual projects only if NOT already overridden by a dynamic entry with same name
        const dynamicNames = new Set(Array.from(dynamicMap.values()).map(p => p.name));
        prev.forEach((p) => {
          if (!merged.has(p.id) && !dynamicNames.has(p.name)) {
            merged.set(p.id, p);
          }
        });
        return Array.from(merged.values());
      });

      // ── Reactive Journey Advancement ──────────────────────────────────
      // If any request is now APPROVED and we're still waiting → advance to INTEGRATION_READY
      const hasApproved = reqs.some(r => r.status === 'APPROVED');
      if (hasApproved) {
        setJourneyStage((current) => {
          if (current === 'INTEGRATION_WIZARD_A' || current === 'DEVELOPER_START' || current === 'CREATE_PROJECT') {
            const approvedReq = reqs.find(r => r.status === 'APPROVED')!;
            const approvedProj: ActiveDeveloperProject = {
              id: `proj_${approvedReq.requestId.replace('#', '').replace(/-/g, '_').toLowerCase()}`,
              developer_id: approvedReq.developerId || developerId,
              name: approvedReq.projectName,
              description: '',
              organization: approvedReq.organizationName,
              systemType: approvedReq.systemName,
              integrationStatus: 'CONNECTED',
              progressPercent: 100,
              capabilityNotes: 'تم الربط والتفويض بنجاح.',
              environment: approvedReq.environment || 'Development Sandbox',
              approvedScope: approvedReq.requestedScope || 'READ_ONLY',
              capabilitiesCount: 2,
              created_at: approvedReq.submittedAt,
              updated_at: approvedReq.approvedAt || approvedReq.submittedAt,
            };
            setJustApprovedProject(approvedProj);
            setIsIntegrationApproved(true);
            setIntegrationOrgName(approvedReq.organizationName);
            setIntegrationProjName(approvedReq.projectName);
            setIntegrationSystemType(approvedReq.systemName);
            setIntegrationScope(approvedReq.requestedScope || 'READ_ONLY');
            return evaluateCapabilityGap('INTEGRATION_READY');
          }
          return current;
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    syncActiveProjects();
    const unsubscribe = CustomerConnectionService.subscribe(() => {
      syncActiveProjects();
    });
    return () => unsubscribe();
  }, [developerId]);

  // Editing Component ID State
  const [editingCapId, setEditingCapId] = useState<string | null>(null);

  // Developer Product Workspace Sub-Tab State
  const [workspaceSubTab, setWorkspaceSubTab] = useState<'CONNECTIONS' | 'KNOWLEDGE' | 'GOVERNANCE' | 'TEST_LAB' | 'EXPORT'>('GOVERNANCE');

  // Type-Specific Builder Configurations
  const [connectorConfig, setConnectorConfig] = useState<ConnectorConfig>({
    systemType: 'SAP',
    protocol: 'REST',
    authType: 'OAUTH2',
    devTestUrl: 'https://sandbox.sap.dev.internal/api/v1',
    operations: ['LIST', 'GET'],
    businessObjects: ['Employee', 'PurchaseOrder'],
  });

  const [toolConfig, setToolConfig] = useState<ToolConfig>({
    runtime: 'NODEJS',
    inputSchema: '{"param1": "string"}',
    outputSchema: '{"result": "string"}',
    errorContract: '{"errorCode": "number", "message": "string"}',
    handlerCode: 'export function main(args) {\n  return { success: true, timestamp: Date.now() };\n}',
    memoryMb: 512,
    timeoutMs: 5000,
  });

  const [skillConfig, setSkillConfig] = useState<SkillConfig>({
    purpose: 'تنفيذ الإجراء التشغيلي المحدد بخطوات تسلسلية',
    inputSchema: '{"employee_id": "string"}',
    outputSchema: '{"status": "SUCCESS"}',
    steps: [{ id: 'step-1', type: 'TOOL', ref: 'tool.tardiness.calculator', label: 'حساب نسبة التأخير' }],
    errorStrategy: 'RETRY',
  });

  const [agentConfig, setAgentConfig] = useState<AgentConfig>({
    goal: 'تحليل ومطابقة المطالبات والعمليات في النظام بناءً على السياسات',
    modelId: 'gemini-2.5-pro',
    instructions: 'أنت وكيل ذكي تخصصي لقيادة عمليات التدقيق والتأكد من مطابقة اللوائح التشغيلية.',
    attachedSkills: ['skill.payroll.reconciliation'],
    attachedTools: ['tool.tardiness.calculator'],
    memory: 'PERSISTENT',
    maxSteps: 10,
    allowedDomains: '*.enterprise.internal',
    forbiddenActions: 'DELETE_DATABASE_RECORD',
  });

  const [workflowConfig, setWorkflowConfig] = useState<WorkflowConfig>({
    trigger: 'MANUAL',
    inputSchema: '{"batch_id": "string"}',
    outputSchema: '{"workflow_status": "COMPLETED"}',
    steps: [{ id: 'wf-step-1', type: 'AGENT', label: 'وكيل التدقيق البرمجي', ref: 'agent.procurement.auditor' }],
    failureStrategy: 'ESCALATE',
    slaDurationMin: 30,
  });

  const [swarmConfig, setSwarmConfig] = useState<SwarmConfig>({
    mission: 'فريق سرب متكامل لمطابقة كشوف الرواتب واستخراج المستثنيات آلياً',
    coordinatorRef: 'agent.payroll.coordinator',
    members: [{ id: 'm-1', agentRef: 'agent.auditor', role: 'EXECUTOR', capabilities: ['READ_PAYROLL', 'CALCULATE_BONUS'] }],
    delegationRules: [{ agentId: 'agent.auditor', capabilities: ['READ_PAYROLL'] }],
    sharedContextScope: 'READ_WRITE',
    failureStrategy: 'RETRY',
  });

  // Edit Hydration Handler
  const handleEditComponent = (cap: DeveloperCapabilityItem) => {
    setEditingCapId(cap.id);
    setBuilderName(cap.name);
    setBuilderType(cap.type);
    setBuilderVersion(cap.version);
    setBuilderDesc(cap.description);

    if (cap.type_config) {
      switch (cap.type) {
        case 'CONNECTOR':
          setConnectorConfig({ ...connectorConfig, ...cap.type_config });
          break;
        case 'TOOL':
          setToolConfig({ ...toolConfig, ...cap.type_config });
          break;
        case 'SKILL':
          setSkillConfig({ ...skillConfig, ...cap.type_config });
          break;
        case 'AGENT':
          setAgentConfig({ ...agentConfig, ...cap.type_config });
          break;
        case 'WORKFLOW':
          setWorkflowConfig({ ...workflowConfig, ...cap.type_config });
          break;
        case 'SWARM_TEAM':
          setSwarmConfig({ ...swarmConfig, ...cap.type_config });
          break;
      }
    } else {
      if (cap.input_schema) setBuilderInputSchema(cap.input_schema);
      if (cap.output_schema) setBuilderOutputSchema(cap.output_schema);
      if (cap.handler_code) setBuilderCode(cap.handler_code);
    }

    setActiveTab('BUILD');
  };

  // Reset Builder Form
  const resetBuilderForm = () => {
    setEditingCapId(null);
    setBuilderName('');
    setBuilderDesc('');
    setBuilderVersion('1.0.0');
  };

  // ── Project Selection & Context Synchronization (UX-01C Architecture) ──
  const handleSelectProject = (projId: string) => {
    // Invalidate any in-flight asynchronous operations from prior project
    asyncContextGuard.current.switchProject(projId);
    setSelectedProjectId(projId);

    // 1. Wipe old execution & builder state so traces & test logs never leak across projects
    setTestLogOutput(null);
    setIsExecutingTest(false);
    resetBuilderForm();

    const proj = activeProjects.find(p => p.id === projId);
    if (proj) {
      setIntegrationOrgName(proj.organization);
      setIntegrationProjName(proj.name);
      setIntegrationSystemType(proj.systemType);
      setIsIntegrationApproved(proj.integrationStatus === 'CONNECTED');
      setIntegrationScope(proj.approvedScope);
    }

    // 2. Point test runner to first capability of the target project, or clear
    const nextCaps = capabilities.filter(c => c.project_id === projId);
    if (nextCaps.length > 0) {
      setSelectedTestCapId(nextCaps[0].id);
    } else {
      setSelectedTestCapId('');
    }
  };

  // Create or Update Component Handler
  const handleCreateComponent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!builderName.trim()) return;

    let type_config: Record<string, any> = {};
    let input_schema = builderInputSchema;
    let output_schema = builderOutputSchema;
    let handler_code = builderCode;

    switch (builderType) {
      case 'CONNECTOR':
        type_config = connectorConfig;
        input_schema = JSON.stringify({ operations: connectorConfig.operations, objects: connectorConfig.businessObjects });
        output_schema = JSON.stringify({ status: 'CONNECTED', endpoint: connectorConfig.devTestUrl });
        handler_code = `// Connector: ${connectorConfig.systemType} via ${connectorConfig.protocol}\nexport async function connect() { return { status: 'DEV_SANDBOX_SUCCESS' }; }`;
        break;
      case 'TOOL':
        type_config = toolConfig;
        input_schema = toolConfig.inputSchema;
        output_schema = toolConfig.outputSchema;
        handler_code = toolConfig.handlerCode;
        break;
      case 'SKILL':
        type_config = skillConfig;
        input_schema = skillConfig.inputSchema;
        output_schema = skillConfig.outputSchema;
        handler_code = `// Skill Flow Purpose: ${skillConfig.purpose}\n// Steps: ${JSON.stringify(skillConfig.steps)}`;
        break;
      case 'AGENT':
        type_config = agentConfig;
        input_schema = JSON.stringify({ goal: agentConfig.goal, memory: agentConfig.memory });
        output_schema = JSON.stringify({ agent_execution: 'SUCCESS', trace_steps: agentConfig.maxSteps });
        handler_code = `// Declarative Agent: ${agentConfig.goal}\n// Instructions: ${agentConfig.instructions}`;
        break;
      case 'WORKFLOW':
        type_config = workflowConfig;
        input_schema = workflowConfig.inputSchema;
        output_schema = workflowConfig.outputSchema;
        handler_code = `// Workflow Trigger: ${workflowConfig.trigger}\n// Steps Count: ${workflowConfig.steps.length}`;
        break;
      case 'SWARM_TEAM':
        type_config = swarmConfig;
        input_schema = JSON.stringify({ mission: swarmConfig.mission });
        output_schema = JSON.stringify({ swarm_status: 'COORDINATED', members: swarmConfig.members.length });
        handler_code = `// Swarm Mission: ${swarmConfig.mission}\n// Coordinator: ${swarmConfig.coordinatorRef}`;
        break;
    }

    const capId = editingCapId || `${builderType.toLowerCase()}.${builderName.toLowerCase().replace(/\s+/g, '.')}.${Date.now().toString(36)}`;
    const mockHash = Math.random().toString(36).substring(2, 18);

    const newItem: DeveloperCapabilityItem = {
      id: capId,
      project_id: selectedProjectId,
      name: builderName,
      type: builderType,
      version: builderVersion,
      description: builderDesc || 'مكون مطور جديد في المنصة',
      input_schema,
      output_schema,
      handler_code,
      type_config,
      risk_level: builderType === 'CONNECTOR' || builderType === 'SWARM_TEAM' ? 'HIGH' : 'LOW',
      certified: false,
      published: false,
      status: editingCapId ? 'TESTED' : 'DRAFT',
      manifest_hash: mockHash,
    };

    setCapabilities(prev => {
      const exists = prev.some(c => c.id === capId);
      if (exists) {
        return prev.map(c => (c.id === capId ? newItem : c));
      }
      return [newItem, ...prev];
    });

    if (!editingCapId) {
      setActiveProjects(prev => prev.map(p => {
        if (p.id === selectedProjectId) {
          return { ...p, capabilitiesCount: (p.capabilitiesCount || 0) + 1 };
        }
        return p;
      }));
    }

    resetBuilderForm();
    setSelectedTestCapId(newItem.id);
  };

  // Run Test in Developer Sandbox
  const handleRunDeveloperTest = async () => {
    const executionToken = asyncContextGuard.current.getCurrentSequence();
    const executingProjId = selectedProjectId;
    setIsExecutingTest(true);
    try {
      let parsed = {};
      try {
        parsed = JSON.parse(testPayload);
      } catch {
        parsed = { raw: testPayload };
      }

      const targetCap = capabilities.find(c => c.id === selectedTestCapId);

      let res: any;
      if (targetCap && ['AGENT', 'WORKFLOW', 'SWARM_TEAM', 'SKILL'].includes(targetCap.type)) {
        // Structured simulation trace for declarative capabilities in sandbox
        res = {
          request_id: `req-dev-test-${Date.now()}`,
          capability_id: selectedTestCapId,
          capability_type: targetCap.type,
          status: 'SUCCESS',
          execution_environment: 'C4_MICROVM_DEVELOPER_SANDBOX',
          sandbox_isolation: 'STRICT_FIRECRACKER_ISOLATED',
          payload: parsed,
          type_config_snapshot: targetCap.type_config || null,
          execution_trace: [
            { step: 1, name: 'RESOLVE_CAPABILITY_CONTRACT', status: 'PASSED', latency_ms: 2 },
            { step: 2, name: 'CHECK_DEVELOPER_SANDBOX_GOVERNANCE', status: 'PASSED', latency_ms: 5 },
            { step: 3, name: 'SIMULATE_TYPE_SPECIFIC_EXECUTION', status: 'COMPLETED', latency_ms: 18 },
          ],
          result_data: {
            mock_status: 'SUCCESS',
            message: `التنفيذ التجريبي للمكون من نوع (${targetCap.type}) تم بنجاح في الساندبوكس`,
            produced_at: new Date().toISOString(),
          },
        };
      } else {
        // Standard code tool sandbox execution
        res = await C4ProductionRuntimeEngine.executeInSandbox({
          request_id: `req-dev-test-${Date.now()}`,
          tenant_id: 'cmp-dev-sandbox-tenant',
          connection_id: 'conn-alnoor-sap-prod',
          connector_id: 'conn-dev-sap-hr-v2',
          capability_id: selectedTestCapId,
          payload: parsed,
        });
      }

      // ASYNC ISOLATION GUARD: Check if active project changed while test was executing
      if (asyncContextGuard.current.isStale(executionToken, executingProjId)) {
        console.warn(`[Async Project Context Guard] Discarded stale test execution result for project ${executingProjId}.`);
        return;
      }

      setTestLogOutput(res);
      setCapabilities(prev =>
        prev.map(c => (c.id === selectedTestCapId && c.status === 'DRAFT' ? { ...c, status: 'TESTED' } : c))
      );
    } catch (err: any) {
      if (asyncContextGuard.current.isStale(executionToken, executingProjId)) {
        return;
      }
      setTestLogOutput({ status: 'ERROR', error_message: err.message });
    } finally {
      if (!asyncContextGuard.current.isStale(executionToken, executingProjId)) {
        setIsExecutingTest(false);
      }
    }
  };

  // Publish Item to Marketplace Registry
  const handlePublishToMarketplace = (cap: DeveloperCapabilityItem) => {
    try {
      const manifestJson = {
        extension_id: cap.id,
        version: cap.version,
        publisher: developerId,
        capabilities: [
          {
            capability_id: cap.id,
            operation: cap.type === 'CONNECTOR' ? 'READ_WRITE' : 'EXECUTE',
          },
        ],
      };

      ExtensionRegistryManager.registerArtifact({
        extension_id: cap.id,
        version: cap.version,
        developer_id: developerId,
        developer_key_id: 'key_ed25519_dev_pilot',
        artifact_payload: cap.handler_code || 'function main() {}',
        manifest_json: manifestJson,
        signature_hex: 'a1b2c3d4e5f67890abcdef',
      });

      setCapabilities(prev =>
        prev.map(c => (c.id === cap.id ? { ...c, certified: true, published: true, status: 'PUBLISHED' } : c))
      );

      syncActiveProjects();
    } catch (err) {
      console.error('Publish error:', err);
    }
  };

  const handleCreateProject = () => {
    if (!newProjName.trim()) return;
    const proj = DeveloperPortalService.createProject(developerId, newProjName, newProjDesc);
    const newActiveProj: ActiveDeveloperProject = {
      id: proj.id,
      developer_id: developerId,
      name: proj.name,
      description: proj.description || 'مشروع برمجي جديد للتكامل مع الأنظمة المؤسسية',
      organization: newProjName.includes('—') ? newProjName.split('—')[0].trim() : newProjName,
      systemType: 'SAP S/4HANA Enterprise',
      integrationStatus: 'WAITING_APPROVAL',
      progressPercent: 20,
      capabilityNotes: 'مشروع جديد — في مرحلة الإعداد والتكامل الأولي عبر BD-CONNECT',
      environment: 'Development Sandbox',
      approvedScope: 'READ_ONLY (Pending)',
      capabilitiesCount: 0,
      created_at: proj.created_at,
      updated_at: proj.updated_at,
    };
    setActiveProjects(prev => [newActiveProj, ...prev]);
    setNewProjName('');
    setNewProjDesc('');
    setShowProjModal(false);
    syncActiveProjects();
    setSelectedProjectId(proj.id);
  };

  // ── Landing Flow Gate ────────────────────────────────────────
  // Show the guided onboarding journey for brand-new developers.
  // Once they create a project + complete Wizard A, journeyStage advances
  // and the main console is shown.
  if (journeyStage === 'DEVELOPER_START' || journeyStage === 'CREATE_PROJECT') {
    return (
      <DeveloperLandingFlow
        onEnterConsole={handleEnterConsole}
        onSkipToConsole={handleSkipToConsole}
      />
    );
  }

  return (
    <div className="space-y-8 p-6 bg-slate-950 min-h-screen text-slate-100 font-sans" dir="rtl">
      {/* Header Banner with Explicit 5-Level Boundary Indicators */}
      <div className="bg-gradient-to-r from-purple-950 via-slate-900 to-indigo-950 rounded-3xl p-6 border border-purple-500/30 shadow-2xl space-y-4">
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="p-2.5 bg-purple-500/20 text-purple-400 rounded-2xl border border-purple-500/30">
                <FiCode className="w-7 h-7 animate-pulse" />
              </div>
              <div>
                <h1 className="text-2xl font-black text-white">منصة المطورين الحاكمة — Zoon Developer Platform</h1>
                <p className="text-purple-200 text-xs font-medium mt-0.5">
                  بيئة تطوير معزولة: <code className="font-mono text-purple-300">Guided Onboarding (Wizard A → Wizard B)</code>
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-slate-950/80 p-3 rounded-2xl border border-slate-800 backdrop-blur-md">
            <div className="text-center px-3">
              <p className="text-[10px] text-slate-400 uppercase font-black">المشاريع الحالية</p>
              <p className="text-xl font-black text-violet-400 mt-0.5">{activeProjects.length}</p>
            </div>
            <div className="h-8 w-px bg-slate-800" />
            <div className="text-center px-3">
              <p className="text-[10px] text-slate-400 uppercase font-black">المكونات المصممة</p>
              <p className="text-xl font-black text-purple-400 mt-0.5">{filteredProjectCapabilities.length}</p>
            </div>
            <div className="h-8 w-px bg-slate-800" />
            <div className="text-center px-3">
              <p className="text-[10px] text-slate-400 uppercase font-black">المعتمدة والمنشورة</p>
              <p className="text-xl font-black text-emerald-400 mt-0.5">
                {filteredProjectCapabilities.filter(c => c.published).length}
              </p>
            </div>
          </div>
        </div>

      </div>

      {/* ── Persistent Project Context Bar (UX-01B Architecture) ── */}
      <div className="bg-slate-900/90 backdrop-blur-md rounded-2xl border border-slate-800 p-4 shadow-xl flex items-center justify-between flex-wrap gap-4">
        {/* Project Selector & Organization */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-slate-500 uppercase">المشروع النشط:</span>
            <select
              value={selectedProjectId || currentActiveProject.id}
              onChange={(e) => handleSelectProject(e.target.value)}
              className="bg-slate-950 border border-violet-500/40 rounded-xl px-3 py-1.5 text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-violet-500/50"
            >
              {activeProjects.map((p) => (
                <option key={p.id} value={p.id} className="bg-slate-900 text-white">
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="h-4 w-px bg-slate-800 hidden md:block" />

          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-slate-500 uppercase">المنظمة:</span>
            <span className="text-xs font-bold text-slate-300">{currentActiveProject.organization}</span>
          </div>

          <button
            onClick={() => setShowProjModal(true)}
            className="text-xs font-bold text-violet-400 hover:text-violet-300 px-2 py-1 rounded-lg border border-violet-500/30 hover:bg-violet-500/10 transition-colors"
          >
            + مشروع جديد
          </button>
        </div>

        {/* Environment & Authoritative Customer Authorization Status */}
        <div className="flex items-center gap-2 flex-wrap text-xs">
          {/* Environment Badge */}
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-950 border border-slate-800">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[11px] font-mono font-bold text-emerald-400">
              {currentActiveProject.environment || 'Development (Sandbox)'}
            </span>
          </div>

          {/* Authoritative Customer Authorization Badge (UX-01C Architecture) */}
          {(() => {
            const sec = getProjectSecurityTier(currentActiveProject);
            return (
              <Badge
                className={`${sec.badgeClass} text-[11px] font-bold border`}
                title={sec.description}
              >
                {sec.label}
              </Badge>
            );
          })()}

          <Badge className="bg-slate-950 text-slate-400 border border-slate-800 text-[10px] font-mono">
            dev-{selectedProjectId || developerId}
          </Badge>
        </div>
      </div>

      {/* Constitutional Alert Banner */}
      <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-500/25 text-amber-200 backdrop-blur-md shadow-lg flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs">
          <FiShield className="text-amber-400 text-xl shrink-0" />
          <p className="text-slate-300 leading-tight">
            <strong className="text-amber-300">مبدأ السيادة الحاكم:</strong> Developer Capabilities ≠ Customer Authorization. تطوير واختبار المكونات في الساندبوكس لا يمنح أي وصول تلقائي لبيانات العميل الحية إلا بإذن تفويض مستقل من <code className="text-amber-300 font-mono">BD-CONNECT</code>.
          </p>
        </div>
        <button
          onClick={() => setJourneyStage('DEVELOPER_START')}
          className="text-[11px] text-slate-500 hover:text-slate-300 whitespace-nowrap underline"
        >
          ← مسار التهيئة (Onboarding)
        </button>
      </div>

      {/* ── Unified 5 Pillars Navigation + Discover & Marketplace Bar (UX-01B) ── */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3 flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Pillar 01: Home & Projects */}
          <Button
            variant={activePillar === 'HOME_PROJECTS' ? 'default' : 'outline'}
            onClick={() => navigatePillar('HOME_PROJECTS', 'OVERVIEW', 'HOME')}
            className={`rounded-xl text-xs font-bold ${
              activePillar === 'HOME_PROJECTS'
                ? 'bg-violet-600 text-white shadow-lg shadow-violet-900/40'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            🏠 01 — Home & Projects
          </Button>

          {/* Pillar 02: Integration */}
          <Button
            variant={activePillar === 'INTEGRATION' ? 'default' : 'outline'}
            onClick={() => navigatePillar('INTEGRATION', 'CONNECTIONS', 'CONNECTIONS')}
            className={`rounded-xl text-xs font-bold ${
              activePillar === 'INTEGRATION'
                ? 'bg-sky-600 text-white shadow-lg shadow-sky-900/40'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-sky-400'
            }`}
          >
            🔌 02 — Integration
          </Button>

          {/* Pillar 03: Build Studio */}
          <Button
            variant={activePillar === 'BUILD_STUDIO' ? 'default' : 'outline'}
            onClick={() => navigatePillar('BUILD_STUDIO', 'UNIFIED_HUB', 'BUILD')}
            className={`rounded-xl text-xs font-bold ${
              activePillar === 'BUILD_STUDIO'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/40'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-purple-400'
            }`}
          >
            🛠️ 03 — Build Studio
          </Button>

          {/* Pillar 04: Test & Release */}
          <Button
            variant={activePillar === 'TEST_RELEASE' ? 'default' : 'outline'}
            onClick={() => navigatePillar('TEST_RELEASE', 'TEST_LAB', 'TEST_RUN')}
            className={`rounded-xl text-xs font-bold ${
              activePillar === 'TEST_RELEASE'
                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-900/40'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-emerald-400'
            }`}
          >
            🧪 04 — Test & Release
          </Button>

          {/* Pillar 05: Settings & Advanced */}
          <Button
            variant={activePillar === 'SETTINGS_ADVANCED' ? 'default' : 'outline'}
            onClick={() => navigatePillar('SETTINGS_ADVANCED', 'PROJECT_SETTINGS', 'PROJECTS')}
            className={`rounded-xl text-xs font-bold ${
              activePillar === 'SETTINGS_ADVANCED'
                ? 'bg-slate-700 text-white shadow-lg'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-slate-100'
            }`}
          >
            ⚙️ 05 — Settings & Advanced
          </Button>
        </div>

        {/* Top-Right Quick Links: My Workspace & Marketplace */}
        <div className="flex items-center gap-2">
          <Button
            variant={activeTab === 'MY_WORKSPACE' || pillarSubTab === 'MY_WORKSPACE' ? 'default' : 'outline'}
            onClick={() => {
              setActiveTab('MY_WORKSPACE');
              setPillarSubTab('MY_WORKSPACE');
            }}
            className={`rounded-xl text-xs font-bold ${
              activeTab === 'MY_WORKSPACE' || pillarSubTab === 'MY_WORKSPACE'
                ? 'bg-emerald-600 text-white shadow-lg ring-2 ring-emerald-400'
                : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/40'
            }`}
          >
            🏢 مساحة العمل المتكاملة (My Workspace)
          </Button>

          <Button
            variant={activePillar === 'MARKETPLACE' ? 'default' : 'outline'}
            onClick={() => navigatePillar('MARKETPLACE', 'DISCOVER', 'MARKETPLACE_VIEW')}
            className={`rounded-xl text-xs font-bold ${
              activePillar === 'MARKETPLACE'
                ? 'bg-amber-600 text-white shadow-lg ring-2 ring-amber-400'
                : 'bg-amber-950/30 border-amber-500/40 text-amber-300 hover:bg-amber-900/40'
            }`}
          >
            <FiPackage className="ml-1.5" /> 🛒 Discover & Marketplace
          </Button>
        </div>
      </div>

      {/* ── Contextual Sub-Navigation Pill Bar ── */}
      <div className="flex items-center justify-between bg-slate-900/60 p-2.5 rounded-2xl border border-slate-800/80 flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          {activePillar === 'HOME_PROJECTS' && (
            <>
              <button
                onClick={() => navigatePillar('HOME_PROJECTS', 'OVERVIEW', 'HOME')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  pillarSubTab === 'OVERVIEW' && activeTab !== 'MY_WORKSPACE'
                    ? 'bg-violet-600 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                🏠 نظرة عامة على المشروع (Overview)
              </button>
              <button
                onClick={() => {
                  setActiveTab('MY_WORKSPACE');
                  setPillarSubTab('MY_WORKSPACE');
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'MY_WORKSPACE' || pillarSubTab === 'MY_WORKSPACE'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                🏢 مساحة عمل المطور (My Workspace)
              </button>
              <button
                onClick={() => navigatePillar('HOME_PROJECTS', 'PROJECTS', 'PROJECTS')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  pillarSubTab === 'PROJECTS' && activeTab !== 'MY_WORKSPACE'
                    ? 'bg-violet-600 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                📦 إدارة كافة المشاريع ({activeProjects.length})
              </button>
            </>
          )}

          {activePillar === 'INTEGRATION' && (
            <>
              <button
                onClick={() => navigatePillar('INTEGRATION', 'CONNECTIONS', 'CONNECTIONS')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  pillarSubTab === 'CONNECTIONS'
                    ? 'bg-sky-600 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                🔌 الاتصالات ومصادر البيانات (Connections)
              </button>
              <button
                onClick={() => navigatePillar('INTEGRATION', 'LIVE_DATA')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  pillarSubTab === 'LIVE_DATA'
                    ? 'bg-sky-600 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                🔴 بيانات حية (Live Neon DB)
              </button>
              <button
                onClick={() => navigatePillar('INTEGRATION', 'WIZARD_A', 'INTEGRATION_ONBOARDING_WIZARD')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  pillarSubTab === 'WIZARD_A'
                    ? 'bg-sky-600 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                🏢 إعداد اتصال جديد (Wizard A)
              </button>
            </>
          )}

          {activePillar === 'BUILD_STUDIO' && (
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold text-purple-300 flex items-center gap-1.5">
                <span>🛠️</span> استوديو البناء الموحد (Unified Build Studio)
              </span>
              <span className="text-slate-600 hidden sm:inline">|</span>
              <span className="text-slate-400 text-[11px] hidden sm:inline">
                المدخل المركزي الموحد لبناء المكونات الستة وقصر المعرفة المشترك
              </span>
            </div>
          )}

          {activePillar === 'TEST_RELEASE' && (
            <>
              <button
                onClick={() => navigatePillar('TEST_RELEASE', 'TEST_LAB', 'TEST_RUN')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  pillarSubTab === 'TEST_LAB'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                🧪 معمل الاختبار (Sandbox Test Lab)
              </button>
              <button
                onClick={() => navigatePillar('TEST_RELEASE', 'EVALUATIONS')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  pillarSubTab === 'EVALUATIONS'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                📊 التقييمات والأداء (Evaluations)
              </button>
              <button
                onClick={() => navigatePillar('TEST_RELEASE', 'TRACES')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  pillarSubTab === 'TRACES'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                🔎 سجلات التتبع (Traces AGENTPERF05)
              </button>
              <button
                onClick={() => navigatePillar('TEST_RELEASE', 'EXPORT')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  pillarSubTab === 'EXPORT'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                📦 حدود التصدير (Export Boundary)
              </button>
              <button
                onClick={() => navigatePillar('TEST_RELEASE', 'CERTIFICATION', 'CERTIFICATION_PUBLISH')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  pillarSubTab === 'CERTIFICATION'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                🔐 الاعتماد الرسمي (Certification Gate)
              </button>
            </>
          )}

          {activePillar === 'SETTINGS_ADVANCED' && (
            <>
              <button
                onClick={() => navigatePillar('SETTINGS_ADVANCED', 'PROJECT_SETTINGS')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  pillarSubTab === 'PROJECT_SETTINGS'
                    ? 'bg-slate-700 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                ⚙️ إعدادات المشروع (Project Settings)
              </button>
              <button
                onClick={() => navigatePillar('SETTINGS_ADVANCED', 'BYOK', 'BYOK_KEYS')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  pillarSubTab === 'BYOK'
                    ? 'bg-slate-700 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                🔑 بوابة النماذج (BYOK Model Gateway)
              </button>
              <button
                onClick={() => navigatePillar('SETTINGS_ADVANCED', 'ED25519', 'ED25519_PACKAGES')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  pillarSubTab === 'ED25519'
                    ? 'bg-slate-700 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                📦 حزم التصدير الموقعة (Ed25519)
              </button>
              <button
                onClick={() => navigatePillar('SETTINGS_ADVANCED', 'KEYS')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  pillarSubTab === 'KEYS'
                    ? 'bg-slate-700 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                🛡️ مفاتيح API للمطور
              </button>
            </>
          )}

          {activePillar === 'MARKETPLACE' && (
            <span className="text-xs font-bold text-amber-300 px-2 py-1">
              استكشاف القدرات وإعادة استخدامها (Marketplace Discovery & Inbound Reuse)
            </span>
          )}
        </div>

        {/* Contextual Action Shortcuts */}
        <div className="flex items-center gap-2">
          {activePillar === 'BUILD_STUDIO' && (
            <button
              onClick={() => navigatePillar('MARKETPLACE', 'DISCOVER', 'MARKETPLACE_VIEW')}
              className="text-xs font-bold text-amber-300 hover:text-amber-200 px-3 py-1.5 rounded-xl border border-amber-500/30 hover:bg-amber-500/10 transition-colors flex items-center gap-1.5"
            >
              <span>🛒</span> استيراد قدرة من المتجر
            </button>
          )}

          {activePillar === 'TEST_RELEASE' && (
            <button
              onClick={() => navigatePillar('TEST_RELEASE', 'CERTIFICATION', 'CERTIFICATION_PUBLISH')}
              className="text-xs font-bold text-emerald-300 hover:text-emerald-200 px-3 py-1.5 rounded-xl border border-emerald-500/30 hover:bg-emerald-500/10 transition-colors flex items-center gap-1.5"
            >
              <span>🚀</span> طلب الاعتماد والنشر
            </button>
          )}
        </div>
      </div>

      {/* ── 0. HOME — Developer Project Overview Dashboard (UX-01D Project Command Center) ──────────────── */}
      {((activePillar === 'HOME_PROJECTS' && pillarSubTab === 'OVERVIEW') || (activeTab === 'HOME' && activePillar === 'HOME_PROJECTS')) && (
        <div className="space-y-6">
          {/* ── Approval Success Modal Banner ─── */}
          {/* Shows automatically when /connect approves a pending request */}
          {justApprovedProject && (
            <div className="relative overflow-hidden rounded-3xl border border-emerald-500/50 bg-gradient-to-br from-emerald-950 via-slate-900 to-indigo-950 p-6 shadow-2xl shadow-emerald-900/30 space-y-5 animate-in fade-in slide-in-from-top-3 duration-500">
              {/* Glow effect */}
              <div className="absolute inset-0 bg-emerald-500/5 rounded-3xl pointer-events-none" />
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-1 bg-gradient-to-r from-transparent via-emerald-400 to-transparent rounded-full" />

              <div className="flex items-start justify-between gap-4 relative z-10">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-3xl shadow-lg shadow-emerald-900/40">
                    🎉
                  </div>
                  <div>
                    <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[10px] font-black mb-1">
                      ✓ APPROVED · BD-CONNECT Authorization Granted
                    </Badge>
                    <h3 className="text-lg font-black text-white">تم إقرار وتفويض الاتصال بنجاح!</h3>
                    <p className="text-xs text-emerald-200 mt-0.5">
                      اعتمد مسؤول المنظمة طلب ربط مشروعك — الاتصال نشط والتفويض ساري.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setJustApprovedProject(null)}
                  className="text-slate-500 hover:text-white transition-colors text-lg font-bold p-1"
                  title="إغلاق"
                >
                  ✕
                </button>
              </div>

              {/* Project Details Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-[11px] relative z-10">
                {[
                  { label: 'المشروع', value: justApprovedProject.name, color: 'text-white' },
                  { label: 'المنظمة', value: justApprovedProject.organization, color: 'text-emerald-300' },
                  { label: 'النظام المؤسسي', value: justApprovedProject.systemType, color: 'text-purple-300' },
                  { label: 'النطاق المفوّض', value: justApprovedProject.approvedScope, color: 'text-sky-300' },
                ].map(item => (
                  <div key={item.label} className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                    <span className="text-slate-400 block font-bold">{item.label}:</span>
                    <span className={`font-bold ${item.color} truncate block`}>{item.value}</span>
                  </div>
                ))}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-3 relative z-10 pt-1">
                <Button
                  onClick={() => {
                    setJustApprovedProject(null);
                    setJourneyStage('CAPABILITY_GAP');
                    setActiveTab('FIRST_CAPABILITY_WIZARD');
                  }}
                  className="flex-1 bg-purple-600 hover:bg-purple-500 text-white font-black text-sm py-4 rounded-xl shadow-xl shadow-purple-950/60 gap-2"
                >
                  <FiZap className="animate-pulse" />
                  🚀 الانتقال إلى First Capability Wizard (Wizard B)
                </Button>
                <Button
                  onClick={() => {
                    setJustApprovedProject(null);
                    setActiveTab('BUILD');
                  }}
                  variant="outline"
                  className="flex-1 border-indigo-500/40 bg-indigo-950/30 text-indigo-200 hover:bg-indigo-900/50 font-bold text-sm py-4 rounded-xl gap-2"
                >
                  <FiLayers />
                  📚 إدراج قدرة من مكتبة القدرات المبنية
                </Button>
              </div>

              <p className="text-[10px] text-slate-500 text-center relative z-10">
                تم توثيق هذا التفويض في سجل Zoon Core Governance · الاتصال منتهي الصلاحية في 2027-09-17
              </p>
            </div>
          )}

          {/* ── Operational Project Command Center (UX-01D Core Workspace) ── */}
          <ProjectCommandCenterOverview
            project={currentActiveProject}
            capabilities={filteredProjectCapabilities}
            onNavigatePillar={navigatePillar}
            onOpenNewProjectModal={() => setShowProjModal(true)}
            onOpenWizardA={() => {
              setActiveTab('INTEGRATION_ONBOARDING_WIZARD');
              setJourneyStage('INTEGRATION_WIZARD_A');
            }}
            onOpenWizardB={() => {
              setActiveTab('FIRST_CAPABILITY_WIZARD');
              setJourneyStage('CAPABILITY_GAP');
            }}
            recentTestLog={testLogOutput}
            openGaps={['CG-1042']}
          />
        </div>
      )}

      {/* ── 0.0 DEVELOPER SYSTEM CONNECTIONS — Full Configurator Manager ──── */}
      {((activePillar === 'INTEGRATION' && pillarSubTab === 'CONNECTIONS') || activeTab === 'CONNECTIONS') && (
        <WorkspaceConnections
          projectId={currentActiveProject.id}
          projectName={currentActiveProject.name}
          systemType={currentActiveProject.systemType}
        />
      )}

      {/* ── 0.0.1 LIVE DATA — Neon DB Workspace Panel ──── */}
      {activePillar === 'INTEGRATION' && pillarSubTab === 'LIVE_DATA' && (
        <RealDataWorkspacePanel
          connectionId="neon_test_db"
          connectionName="Neon Test DB — Sales & Purchasing"
        />
      )}

      {/* ── 0.1 INTEGRATION ONBOARDING WIZARD — Enterprise Setup (Wizard A) ─── */}
      {((activePillar === 'INTEGRATION' && pillarSubTab === 'WIZARD_A') || activeTab === 'INTEGRATION_ONBOARDING_WIZARD') && (
        <IntegrationOnboardingWizard
          developerId={developerId}
          initialOrgName={onboardingProject?.organization || integrationOrgName}
          initialProjectName={onboardingProject?.name || integrationProjName}
          initialEnvironment={onboardingProject?.environment}
          onCompleteIntegration={(details) => {
            setIntegrationOrgName(details.orgName);
            setIntegrationProjName(details.projectName);
            setIntegrationSystemType(details.systemType);
            setIntegrationScope(details.approvedScope);
            setIsIntegrationApproved(true);
            const nextStage = evaluateCapabilityGap('INTEGRATION_READY');
            setJourneyStage(nextStage);
          }}
          onLaunchFirstCapabilityWizard={() => {
            setJourneyStage('FIRST_CAPABILITY_WIZARD_B');
            navigatePillar('BUILD_STUDIO', 'WIZARD_B', 'FIRST_CAPABILITY_WIZARD');
          }}
          onCancel={() => navigatePillar('HOME_PROJECTS', 'OVERVIEW', 'HOME')}
        />
      )}

      {/* ── 0.2 FIRST CAPABILITY WIZARD — Guided WHAT-first Onboarding (Wizard B) ─────── */}
      {((activePillar === 'BUILD_STUDIO' && pillarSubTab === 'WIZARD_B') || activeTab === 'FIRST_CAPABILITY_WIZARD') && (
        <FirstCapabilityWizard
          developerId={developerId}
          onComplete={(newCap) => {
            setCapabilities(prev => [newCap, ...prev]);
            setJourneyStage('POST_ONBOARDING_CONSOLE');
            navigatePillar('TEST_RELEASE', 'CERTIFICATION', 'CERTIFICATION_PUBLISH');
          }}
          onCancel={() => navigatePillar('BUILD_STUDIO', 'BUILD_ALL', 'BUILD')}
        />
      )}

      {/* ── 0.6 MY WORKSPACE — Complete Developer Product Workspace (Full Sidebar & 19 Tools) ─────────── */}
      {(activeTab === 'MY_WORKSPACE' || pillarSubTab === 'MY_WORKSPACE') && (
        <DeveloperProductWorkspace
          developerId={selectedProjectId || developerId}
          projectName={currentActiveProject.name}
          capabilities={filteredProjectCapabilities}
        />
      )}

      {/* ── 0.25 UNIFIED BUILD STUDIO ENTRY (UX-02A.3 Single Canonical Hub) ─── */}
      {activePillar === 'BUILD_STUDIO' &&
        pillarSubTab !== 'WIZARD_B' &&
        pillarSubTab !== 'DIRECT_BUILDER' &&
        activeTab !== 'MY_WORKSPACE' &&
        pillarSubTab !== 'MY_WORKSPACE' && (
        <UnifiedBuildStudioEntry
          projectId={selectedProjectId}
          projectName={currentActiveProject.name}
          organizationId={integrationOrgName}
          environment={currentActiveProject.environment || 'DEV Sandbox'}
          securityTier={getProjectSecurityTier(currentActiveProject).tier}
          initialSelectedType={
            pillarSubTab === 'AGENTS_STUDIO' ? 'AGENT' :
            pillarSubTab === 'WORKFLOWS' ? 'WORKFLOW' :
            pillarSubTab === 'SWARMS' ? 'SWARM' :
            pillarSubTab === 'KNOWLEDGE' ? 'KNOWLEDGE' :
            pillarSubTab === 'TOOLS' ? 'TOOL' :
            pillarSubTab === 'SKILLS' ? 'SKILL' :
            null
          }
          initialMode={
            ['AGENTS_STUDIO', 'WORKFLOWS', 'SWARMS', 'KNOWLEDGE', 'TOOLS', 'SKILLS'].includes(pillarSubTab)
              ? 'ADVANCED'
              : null
          }
          onNavigateToTab={(tab, sub) => navigatePillar(tab as any, sub || '')}
          onCapabilityCreated={(newCap) => {
            setCapabilities(prev => [newCap, ...prev]);
            setActiveProjects(prev => prev.map(p => {
              if (p.id === selectedProjectId) {
                return { ...p, capabilitiesCount: (p.capabilitiesCount || 0) + 1 };
              }
              return p;
            }));
          }}
        />
      )}

      {/* ── 1. DIRECT BUILDER SUB-SYSTEM TAB (Direct Code & Contract Builder) ─── */}
      {((activePillar === 'BUILD_STUDIO' && pillarSubTab === 'DIRECT_BUILDER') || (activeTab === 'BUILD' && pillarSubTab === 'DIRECT_BUILDER')) && (
        <div className="space-y-6">
          <Card className="bg-slate-900 border-slate-800 rounded-3xl p-6 shadow-xl space-y-6">
            <CardHeader className="p-0 pb-2 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg font-bold text-white flex items-center gap-2">
                  <FiPlus className="text-purple-400" />
                  {editingCapId ? 'تعديل وإعادة تهيئة المكون (Edit Component Artifact)' : 'تصميم وإنشاء مكون برمجي مخصص (Type-Specific Capability Builder)'}
                </CardTitle>
                <CardDescription className="text-xs text-slate-400 mt-1">
                  اختر نوع المكون من الأنواع الستة وقم بتوصيف العقود أو الخطوات أو التعليمات أو الموصلات
                </CardDescription>
              </div>
              {editingCapId && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={resetBuilderForm}
                  className="bg-slate-950 border-slate-800 text-slate-300 text-xs hover:bg-slate-800"
                >
                  إلغاء التعديل والبدء كـ مكون جديد
                </Button>
              )}
            </CardHeader>

            {/* 1. Type Selector Cards */}
            <div>
              <label className="text-xs text-slate-400 font-bold block mb-2">اختر نوع القدرة المطلوبة (Capability Type)</label>
              <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                {[
                  { type: 'CONNECTOR', label: 'CONNECTOR', icon: '🔌', desc: 'موصل أنظمة مؤسسية' },
                  { type: 'TOOL', label: 'TOOL', icon: '🔧', desc: 'أداة كودية تنفيذية' },
                  { type: 'SKILL', label: 'SKILL', icon: '💡', desc: 'تدفق مهارة تخصصية' },
                  { type: 'AGENT', label: 'AGENT', icon: '🤖', desc: 'وكيل ذكي محدد المهام' },
                  { type: 'WORKFLOW', label: 'WORKFLOW', icon: '⚡', desc: 'مسار عمل تسلسلي' },
                  { type: 'SWARM_TEAM', label: 'SWARM TEAM', icon: '👥', desc: 'فريق سرب متعدد الوكلاء' },
                ].map(item => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => setBuilderType(item.type as CapabilityType)}
                    className={`flex flex-col items-center justify-center p-3 rounded-2xl border text-center transition-all ${builderType === item.type
                      ? 'bg-purple-950/60 border-purple-500 shadow-lg shadow-purple-950/50 scale-[1.02]'
                      : 'bg-slate-950 border-slate-800 opacity-70 hover:opacity-100 hover:border-slate-700'
                      }`}
                  >
                    <span className="text-2xl mb-1">{item.icon}</span>
                    <span className="text-xs font-black text-white">{item.label}</span>
                    <span className="text-[9px] text-slate-400 mt-0.5">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleCreateComponent} className="space-y-6">
              {/* 2. Common Header Fields */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-950/50 p-4 rounded-2xl border border-slate-800">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">اسم المكون (Name)</label>
                  <Input
                    value={builderName}
                    onChange={e => setBuilderName(e.target.value)}
                    placeholder={
                      builderType === 'CONNECTOR' ? 'مثال: SAP HR Connector' :
                        builderType === 'AGENT' ? 'مثال: Payroll Auditor Agent' :
                          builderType === 'SWARM_TEAM' ? 'مثال: Reconciliation Swarm' :
                            'اسم المكون...'
                    }
                    className="bg-slate-950 border-slate-800 text-xs text-white"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">الإصدار (SemVer)</label>
                  <Input
                    value={builderVersion}
                    onChange={e => setBuilderVersion(e.target.value)}
                    placeholder="1.0.0"
                    className="bg-slate-950 border-slate-800 text-xs text-white"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">الوصف الوظيفي (Description)</label>
                  <Input
                    value={builderDesc}
                    onChange={e => setBuilderDesc(e.target.value)}
                    placeholder="شرح وظيفة ومسؤوليات هذا المكون..."
                    className="bg-slate-950 border-slate-800 text-xs text-white"
                  />
                </div>
              </div>

              {/* 3. Type-Specific Builder Body */}

              {/* A. CONNECTOR BUILDER */}
              {builderType === 'CONNECTOR' && (
                <div className="space-y-4 bg-slate-950 p-5 rounded-2xl border border-purple-500/30">
                  <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                    <span className="text-xl">🔌</span>
                    <div>
                      <h4 className="text-xs font-bold text-purple-300 uppercase">توصيف موصل النظام المؤسسي (Enterprise Connector Spec)</h4>
                      <p className="text-[10px] text-slate-400">تحديد البروتوكولات ونوع المصادقة والعمليات المتاحة لاختبار الساندبوكس</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">نوع النظام المستهدف (System Type)</label>
                      <select
                        value={connectorConfig.systemType}
                        onChange={e => setConnectorConfig({ ...connectorConfig, systemType: e.target.value as any })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white"
                      >
                        <option value="SAP">SAP S/4HANA</option>
                        <option value="WORKDAY">Workday HR</option>
                        <option value="ORACLE">Oracle ERP Cloud</option>
                        <option value="CUSTOM">Custom Enterprise REST</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">بروتوكول الاتصال (Protocol)</label>
                      <select
                        value={connectorConfig.protocol}
                        onChange={e => setConnectorConfig({ ...connectorConfig, protocol: e.target.value as any })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white"
                      >
                        <option value="REST">REST API (JSON)</option>
                        <option value="ODATA">OData v4</option>
                        <option value="SOAP">SOAP XML</option>
                        <option value="GRAPHQL">GraphQL</option>
                        <option value="CUSTOM">Custom Transport</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">عقد المصادقة (Auth Contract)</label>
                      <select
                        value={connectorConfig.authType}
                        onChange={e => setConnectorConfig({ ...connectorConfig, authType: e.target.value as any })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white"
                      >
                        <option value="OAUTH2">OAuth 2.0 Client Credentials</option>
                        <option value="API_KEY">API Key Header</option>
                        <option value="CERTIFICATE">mTLS / X509 Certificate</option>
                        <option value="MANAGED">Vault Managed Token</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 block mb-1">عنوان نقطة اختبار الساندبوكس (Sandbox Endpoint Test URL)</label>
                    <Input
                      value={connectorConfig.devTestUrl}
                      onChange={e => setConnectorConfig({ ...connectorConfig, devTestUrl: e.target.value })}
                      placeholder="https://sandbox.sap.dev.internal/api/v1"
                      className="bg-slate-900 border-slate-800 text-xs font-mono text-purple-300"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 block mb-2">العمليات المدعومة (Supported Operations)</label>
                    <div className="flex flex-wrap gap-3">
                      {['LIST', 'GET', 'SEARCH', 'CREATE', 'UPDATE', 'DELETE'].map(op => (
                        <label key={op} className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-800">
                          <input
                            type="checkbox"
                            checked={connectorConfig.operations.includes(op)}
                            onChange={e => {
                              const ops = e.target.checked
                                ? [...connectorConfig.operations, op]
                                : connectorConfig.operations.filter(o => o !== op);
                              setConnectorConfig({ ...connectorConfig, operations: ops });
                            }}
                            className="rounded border-slate-700 bg-slate-950 text-purple-600 focus:ring-purple-500"
                          />
                          {op}
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-purple-950/30 border border-purple-500/20 text-[11px] text-purple-200">
                    ⚖️ <span className="font-bold">المبدأ الدستوري:</span> هذا الموصّل للتعريف والاختبار التطويري فقط. تفويض الوصول لبيانات العميل الحقيقية يتم حصراً عبر BD-CONNECT في لوحة التحكم المؤسسية.
                  </div>
                </div>
              )}

              {/* B. TOOL BUILDER */}
              {builderType === 'TOOL' && (
                <div className="space-y-4 bg-slate-950 p-5 rounded-2xl border border-purple-500/30">
                  <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                    <span className="text-xl">🔧</span>
                    <div>
                      <h4 className="text-xs font-bold text-purple-300 uppercase">مُحرر الأداة الكودية التنفيذية (Code Tool Builder)</h4>
                      <p className="text-[10px] text-slate-400">تحديد لغة التشغيل وعقود المدخلات والمخرجات وكود المعالجة</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">بيئة التشغيل (Runtime)</label>
                      <select
                        value={toolConfig.runtime}
                        onChange={e => setToolConfig({ ...toolConfig, runtime: e.target.value as any })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white"
                      >
                        <option value="NODEJS">Node.js (ESNext / TypeScript)</option>
                        <option value="PYTHON">Python 3.11 MicroVM</option>
                        <option value="CUSTOM">Custom Sandbox Binary</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">حد الذاكرة (Memory MB)</label>
                      <Input
                        type="number"
                        value={toolConfig.memoryMb}
                        onChange={e => setToolConfig({ ...toolConfig, memoryMb: parseInt(e.target.value) || 512 })}
                        className="bg-slate-900 border-slate-800 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">حد المهلة الزمنية (Timeout ms)</label>
                      <Input
                        type="number"
                        value={toolConfig.timeoutMs}
                        onChange={e => setToolConfig({ ...toolConfig, timeoutMs: parseInt(e.target.value) || 5000 })}
                        className="bg-slate-900 border-slate-800 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">عقد المدخلات (Input Schema JSON)</label>
                      <textarea
                        rows={3}
                        value={toolConfig.inputSchema}
                        onChange={e => setToolConfig({ ...toolConfig, inputSchema: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs font-mono text-purple-300"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">عقد المخرجات (Output Schema JSON)</label>
                      <textarea
                        rows={3}
                        value={toolConfig.outputSchema}
                        onChange={e => setToolConfig({ ...toolConfig, outputSchema: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs font-mono text-emerald-300"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 block mb-1">كود المعالجة التفيذي (Handler Code)</label>
                    <textarea
                      rows={5}
                      value={toolConfig.handlerCode}
                      onChange={e => setToolConfig({ ...toolConfig, handlerCode: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs font-mono text-slate-200"
                    />
                  </div>
                </div>
              )}

              {/* C. SKILL COMPOSER */}
              {builderType === 'SKILL' && (
                <div className="space-y-4 bg-slate-950 p-5 rounded-2xl border border-purple-500/30">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">💡</span>
                      <div>
                        <h4 className="text-xs font-bold text-purple-300 uppercase">مؤلف المهارة التخصصية (Skill Flow Composer)</h4>
                        <p className="text-[10px] text-slate-400">تجميع سلسلة خطوات إجراء تشغيلي بدون الاعتماد المباشر على كتابة كود يدوي</p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        const newStep = { id: `step-${Date.now()}`, type: 'TOOL', ref: 'tool.tardiness.calculator', label: 'خطوة تنفيذية جديدة' };
                        setSkillConfig({ ...skillConfig, steps: [...skillConfig.steps, newStep] });
                      }}
                      className="bg-purple-600/30 hover:bg-purple-600 text-purple-200 text-[11px]"
                    >
                      + إضافة خطوة للتدفق
                    </Button>
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 block mb-1">الهدف الإجرائي للمهارة (Skill Purpose)</label>
                    <Input
                      value={skillConfig.purpose}
                      onChange={e => setSkillConfig({ ...skillConfig, purpose: e.target.value })}
                      placeholder="وصف تسلسل الإجراءات والسياسات المطبقة..."
                      className="bg-slate-900 border-slate-800 text-xs text-white"
                    />
                  </div>

                  {/* Step List */}
                  <div className="space-y-2">
                    <label className="text-xs text-slate-400 block font-bold">خطوات المهارة التسلسلية ({skillConfig.steps.length})</label>
                    {skillConfig.steps.map((st, idx) => (
                      <div key={st.id} className="flex items-center gap-3 p-3 rounded-xl bg-slate-900 border border-slate-800">
                        <span className="text-xs font-mono text-purple-400 font-bold">#{idx + 1}</span>
                        <Input
                          value={st.label}
                          onChange={e => {
                            const steps = [...skillConfig.steps];
                            steps[idx].label = e.target.value;
                            setSkillConfig({ ...skillConfig, steps });
                          }}
                          placeholder="وصف الخطوة"
                          className="bg-slate-950 border-slate-800 text-xs text-white"
                        />
                        <select
                          value={st.type}
                          onChange={e => {
                            const steps = [...skillConfig.steps];
                            steps[idx].type = e.target.value;
                            setSkillConfig({ ...skillConfig, steps });
                          }}
                          className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-300"
                        >
                          <option value="TOOL">TOOL Reference</option>
                          <option value="CONDITION">Branch Condition</option>
                          <option value="TRANSFORM">Data Transform</option>
                          <option value="VALIDATION">Policy Check</option>
                        </select>
                        <Input
                          value={st.ref}
                          onChange={e => {
                            const steps = [...skillConfig.steps];
                            steps[idx].ref = e.target.value;
                            setSkillConfig({ ...skillConfig, steps });
                          }}
                          placeholder="Ref Capability ID"
                          className="bg-slate-950 border-slate-800 text-xs text-slate-300 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const steps = skillConfig.steps.filter((_, i) => i !== idx);
                            setSkillConfig({ ...skillConfig, steps });
                          }}
                          className="text-red-400 hover:text-red-300 p-1"
                        >
                          <FiTrash2 />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* D. AGENT BUILDER */}
              {builderType === 'AGENT' && (
                <div className="space-y-4 bg-slate-950 p-5 rounded-2xl border border-purple-500/30">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3 flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">🤖</span>
                      <div>
                        <h4 className="text-xs font-bold text-purple-300 uppercase">مُصمم الوكيل الذكي التوصيفي (Declarative Agent Builder)</h4>
                        <p className="text-[10px] text-slate-400">توصيف الهدف والتعليمات والنموذج والمهارات والأدوات المرفقة والقيود الدستورية</p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setIsWizardOpen(true)}
                      className="bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl shadow-lg flex items-center gap-1.5"
                    >
                      <FiZap className="animate-pulse" />
                      + فتح معالج بناء الوكيل بالخطوات (Agent Wizard)
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">النموذج الذكي (Model ID)</label>
                      <select
                        value={agentConfig.modelId}
                        onChange={e => setAgentConfig({ ...agentConfig, modelId: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white"
                      >
                        <option value="gemini-2.5-pro">Gemini 2.5 Pro (Recommended)</option>
                        <option value="gpt-4o">GPT-4o Enterprise</option>
                        <option value="claude-3-5-sonnet">Claude 3.5 Sonnet</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">نوع الذاكرة (Memory Mode)</label>
                      <select
                        value={agentConfig.memory}
                        onChange={e => setAgentConfig({ ...agentConfig, memory: e.target.value as any })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white"
                      >
                        <option value="PERSISTENT">Persistent Memory (Session + Vector)</option>
                        <option value="SESSION">Session Memory Only</option>
                        <option value="NONE">Stateless (No Memory)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">الحد الأقصى للخطوات (Max Steps)</label>
                      <Input
                        type="number"
                        value={agentConfig.maxSteps}
                        onChange={e => setAgentConfig({ ...agentConfig, maxSteps: parseInt(e.target.value) || 10 })}
                        className="bg-slate-900 border-slate-800 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 block mb-1">تعليمات وتوجهات الوكيل (System Instructions)</label>
                    <textarea
                      rows={4}
                      value={agentConfig.instructions}
                      onChange={e => setAgentConfig({ ...agentConfig, instructions: e.target.value })}
                      placeholder="أنت وكيل متخصص لقيادة واستخراج الثغرات التشغيلية ومطابقة الرواتب..."
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs font-mono text-purple-200"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">النطاقات المسموحة (Allowed Domains Filter)</label>
                      <Input
                        value={agentConfig.allowedDomains}
                        onChange={e => setAgentConfig({ ...agentConfig, allowedDomains: e.target.value })}
                        placeholder="*.enterprise.internal"
                        className="bg-slate-900 border-slate-800 text-xs text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">الإجراءات المحظورة دستوريًا (Forbidden Actions)</label>
                      <Input
                        value={agentConfig.forbiddenActions}
                        onChange={e => setAgentConfig({ ...agentConfig, forbiddenActions: e.target.value })}
                        placeholder="DELETE_RECORD, MUTATE_POLICY"
                        className="bg-slate-900 border-slate-800 text-xs text-red-300 font-mono"
                      />
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-purple-950/30 border border-purple-500/20 text-[11px] text-purple-200">
                    ⚖️ <span className="font-bold">المبدأ الدستوري:</span> الوكيل الذكي هنا يُعرَّف ويوصف فقط. تفويض وصوله لبيانات العميل الحقيقية يتطلب تفويضاً صريحاً ومستقلاً عبر BD-CONNECT.
                  </div>
                </div>
              )}

              {/* E. WORKFLOW DESIGNER */}
              {builderType === 'WORKFLOW' && (
                <div className="space-y-4 bg-slate-950 p-5 rounded-2xl border border-purple-500/30">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">⚡</span>
                      <div>
                        <h4 className="text-xs font-bold text-purple-300 uppercase">مصمم مسار العمل (Workflow Designer)</h4>
                        <p className="text-[10px] text-slate-400">تحديد المحفز والخطوات التسلسلية واستراتيجيات المعالجة</p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        const newWfStep = { id: `wf-${Date.now()}`, type: 'AGENT', label: 'خطوة مسار جديدة', ref: 'agent.auditor' };
                        setWorkflowConfig({ ...workflowConfig, steps: [...workflowConfig.steps, newWfStep] });
                      }}
                      className="bg-purple-600/30 hover:bg-purple-600 text-purple-200 text-[11px]"
                    >
                      + إضافة خطوة مسار
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">نوع المحفز (Trigger Type)</label>
                      <select
                        value={workflowConfig.trigger}
                        onChange={e => setWorkflowConfig({ ...workflowConfig, trigger: e.target.value as any })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white"
                      >
                        <option value="MANUAL">Manual Trigger (UI / API)</option>
                        <option value="EVENT">Event Driven (Domain Bus)</option>
                        <option value="SCHEDULE">Cron Schedule</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">الحد الأقصى للتنفيذ (SLA Timeout Minutes)</label>
                      <Input
                        type="number"
                        value={workflowConfig.slaDurationMin}
                        onChange={e => setWorkflowConfig({ ...workflowConfig, slaDurationMin: parseInt(e.target.value) || 30 })}
                        className="bg-slate-900 border-slate-800 text-xs text-white"
                      />
                    </div>
                  </div>

                  {/* Workflow Steps */}
                  <div className="space-y-2">
                    <label className="text-xs text-slate-400 block font-bold">تسلسل خطوات المسار ({workflowConfig.steps.length})</label>
                    {workflowConfig.steps.map((st, idx) => (
                      <div key={st.id} className="flex items-center gap-3 p-3 rounded-xl bg-slate-900 border border-slate-800">
                        <span className="text-xs font-mono text-purple-400 font-bold">STEP #{idx + 1}</span>
                        <Input
                          value={st.label}
                          onChange={e => {
                            const steps = [...workflowConfig.steps];
                            steps[idx].label = e.target.value;
                            setWorkflowConfig({ ...workflowConfig, steps });
                          }}
                          placeholder="وصف خطوة المسار"
                          className="bg-slate-950 border-slate-800 text-xs text-white"
                        />
                        <select
                          value={st.type}
                          onChange={e => {
                            const steps = [...workflowConfig.steps];
                            steps[idx].type = e.target.value;
                            setWorkflowConfig({ ...workflowConfig, steps });
                          }}
                          className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-300"
                        >
                          <option value="AGENT">AGENT Ref</option>
                          <option value="SKILL">SKILL Ref</option>
                          <option value="TOOL">TOOL Ref</option>
                          <option value="APPROVAL">Manual Approval</option>
                        </select>
                        <Input
                          value={st.ref}
                          onChange={e => {
                            const steps = [...workflowConfig.steps];
                            steps[idx].ref = e.target.value;
                            setWorkflowConfig({ ...workflowConfig, steps });
                          }}
                          placeholder="Ref ID"
                          className="bg-slate-950 border-slate-800 text-xs text-slate-300 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const steps = workflowConfig.steps.filter((_, i) => i !== idx);
                            setWorkflowConfig({ ...workflowConfig, steps });
                          }}
                          className="text-red-400 hover:text-red-300 p-1"
                        >
                          <FiTrash2 />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* F. SWARM TEAM COMPOSER */}
              {builderType === 'SWARM_TEAM' && (
                <div className="space-y-4 bg-slate-950 p-5 rounded-2xl border border-purple-500/30">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">👥</span>
                      <div>
                        <h4 className="text-xs font-bold text-purple-300 uppercase">مُصمم فريق السرب (Swarm Team Composer)</h4>
                        <p className="text-[10px] text-slate-400">تأليف فريق متكامل من الوكلاء وتوزيع الصلاحيات وقواعد التفويض بين الأعضاء</p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        const newMem = { id: `m-${Date.now()}`, agentRef: 'agent.auditor', role: 'EXECUTOR', capabilities: ['READ_DATA'] };
                        setSwarmConfig({ ...swarmConfig, members: [...swarmConfig.members, newMem] });
                      }}
                      className="bg-purple-600/30 hover:bg-purple-600 text-purple-200 text-[11px]"
                    >
                      + إضافة عضو للفريق
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">مهمة السرب الأساسية (Swarm Mission)</label>
                      <Input
                        value={swarmConfig.mission}
                        onChange={e => setSwarmConfig({ ...swarmConfig, mission: e.target.value })}
                        placeholder="مطابقة الرواتب والتدقيق المالي وإصدار الفروقات..."
                        className="bg-slate-900 border-slate-800 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">الوكيل المنسق (Coordinator Agent Ref)</label>
                      <Input
                        value={swarmConfig.coordinatorRef}
                        onChange={e => setSwarmConfig({ ...swarmConfig, coordinatorRef: e.target.value })}
                        placeholder="agent.payroll.coordinator"
                        className="bg-slate-900 border-slate-800 text-xs font-mono text-purple-300"
                      />
                    </div>
                  </div>

                  {/* Team Roster */}
                  <div className="space-y-2">
                    <label className="text-xs text-slate-400 block font-bold">أعضاء السرب وأدوارهم ({swarmConfig.members.length})</label>
                    {swarmConfig.members.map((m, idx) => (
                      <div key={m.id} className="flex items-center gap-3 p-3 rounded-xl bg-slate-900 border border-slate-800">
                        <span className="text-xs font-mono text-purple-400 font-bold">AGENT #{idx + 1}</span>
                        <Input
                          value={m.agentRef}
                          onChange={e => {
                            const members = [...swarmConfig.members];
                            members[idx].agentRef = e.target.value;
                            setSwarmConfig({ ...swarmConfig, members });
                          }}
                          placeholder="Agent Ref ID"
                          className="bg-slate-950 border-slate-800 text-xs text-white font-mono"
                        />
                        <select
                          value={m.role}
                          onChange={e => {
                            const members = [...swarmConfig.members];
                            members[idx].role = e.target.value;
                            setSwarmConfig({ ...swarmConfig, members });
                          }}
                          className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-300"
                        >
                          <option value="PLANNER">PLANNER (المخطط)</option>
                          <option value="EXECUTOR">EXECUTOR (المنفذ)</option>
                          <option value="REVIEWER">REVIEWER (المراجع)</option>
                          <option value="RESEARCHER">RESEARCHER (الباحث)</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const members = swarmConfig.members.filter((_, i) => i !== idx);
                            setSwarmConfig({ ...swarmConfig, members });
                          }}
                          className="text-red-400 hover:text-red-300 p-1"
                        >
                          <FiTrash2 />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="p-3 rounded-xl bg-purple-950/30 border border-purple-500/20 text-[11px] text-purple-200">
                    ⚖️ <span className="font-bold">المبدأ الدستوري:</span> الفريق يعمل في Developer Sandbox فقط. أي تفويض للوصول لبيانات العميل الحقيقية يتطلب صراحة عبر BD-CONNECT.
                  </div>
                </div>
              )}

              <CardFooter className="p-0 pt-2 flex justify-end gap-3">
                <Button type="submit" className="bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs px-8 py-2.5 rounded-xl shadow-lg shadow-purple-950">
                  <FiPlus className="ml-1.5" />
                  {editingCapId ? 'تحديث وتطبيق التعديلات على المكون 🚀' : `حفظ وإنشاء مكون (${builderType}) في المشروع 🚀`}
                </Button>
              </CardFooter>
            </form>
          </Card>

          {/* Component List */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <FiLayers className="text-purple-400" />
              مكونات القدرات المعرفة بالمشروع ({filteredProjectCapabilities.length})
            </h3>
            {filteredProjectCapabilities.length === 0 ? (
              <div className="p-8 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-2">
                <p className="text-sm text-slate-300 font-bold">لا توجد قدرات مبنية في هذا المشروع بعد</p>
                <p className="text-xs text-slate-500">اختر نوع القدرة من الأعلى وابدأ بتوصيف وبناء أول مكون برمجي لمشروعك.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {filteredProjectCapabilities.map(cap => (
                <Card key={cap.id} className="bg-slate-900 border-slate-800 rounded-3xl p-5 space-y-3 shadow-lg relative group">
                  <div className="flex justify-between items-center">
                    <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 text-[10px]">
                      {cap.type}
                    </Badge>
                    <Badge
                      className={
                        cap.published
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px]'
                          : 'bg-amber-500/20 text-amber-300 border-amber-500/30 text-[10px]'
                      }
                    >
                      {cap.status}
                    </Badge>
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-white">{cap.name}</h3>
                    <p className="text-[11px] text-slate-400 font-mono mt-0.5">{cap.id} v{cap.version}</p>
                  </div>
                  <p className="text-xs text-slate-300 line-clamp-2">{cap.description}</p>
                  <div className="pt-2 border-t border-slate-800 flex justify-between items-center text-xs">
                    <Button
                      size="sm"
                      onClick={() => handleEditComponent(cap)}
                      className="bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700 text-[11px]"
                    >
                      ✏️ تعديل / معاينة
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setSelectedTestCapId(cap.id);
                        setActiveTab('TEST_RUN');
                      }}
                      className="bg-purple-600/20 text-purple-300 hover:bg-purple-600 hover:text-white border border-purple-500/30 text-[11px]"
                    >
                      <FiPlay className="ml-1" /> تجربة في Sandbox
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
            )}
          </div>
        </div>
      )}

      {/* ── 2. TEST & RUN SUB-SYSTEM TAB (Sandbox Test Lab) ──────────────── */}
      {((activePillar === 'TEST_RELEASE' && pillarSubTab === 'TEST_LAB') || activeTab === 'TEST_RUN') && (
        <Card className="bg-slate-900 border-slate-800 text-slate-100 rounded-3xl p-6 space-y-6 shadow-xl">
          <div className="flex justify-between items-center">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <FiPlay className="text-emerald-400 text-xl" />
              اختبار وتنفيذ المكون داخل ساندبوكس المطور (Developer Test Sandbox)
            </h3>
            <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-xs">
              DEVELOPER TEST ENVIRONMENT 🔒
            </Badge>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="text-xs text-slate-400 block mb-1">اختر المكون للاختبار (Selected Capability)</label>
                <select
                  value={selectedTestCapId}
                  onChange={e => setSelectedTestCapId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white font-bold"
                >
                  {filteredProjectCapabilities.length === 0 ? (
                    <option value="">لا توجد قدرات في هذا المشروع للاختبار</option>
                  ) : (
                    filteredProjectCapabilities.map(c => (
                      <option key={c.id} value={c.id}>
                        [{c.type}] {c.name} ({c.id})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">حمولة اختبار المطور (Mock Test Payload JSON)</label>
                <textarea
                  rows={6}
                  value={testPayload}
                  onChange={e => setTestPayload(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-mono text-emerald-300"
                />
              </div>

              <Button
                onClick={handleRunDeveloperTest}
                disabled={isExecutingTest}
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-black text-xs py-3 rounded-xl shadow-lg"
              >
                {isExecutingTest ? 'جاري التشغيل داخل Sandbox...' : 'تشغيل وتجربة المكون الآن ⚡'}
              </Button>
            </div>

            {/* Test Execution Logs */}
            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400 pb-2 border-b border-slate-800">
                <span className="font-mono">سجل مخرجات التنفيذ (Execution Trace & Metrics)</span>
                {testLogOutput && (
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px]">
                    {testLogOutput.status || 'SUCCESS'}
                  </Badge>
                )}
              </div>

              {testLogOutput ? (
                <div className="space-y-3 text-xs font-mono">
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2 bg-slate-900 rounded border border-slate-800">
                      <span className="text-slate-500 block">زمن التنفيذ:</span>
                      <span className="text-emerald-400 font-bold">{testLogOutput.execution_time_ms || 28} ms</span>
                    </div>
                    <div className="p-2 bg-slate-900 rounded border border-slate-800">
                      <span className="text-slate-500 block">بصمة المخرجات:</span>
                      <span className="text-purple-400 font-bold">
                        {testLogOutput.sanitized_output_hash || 'a1f89c02'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <span className="text-slate-500 block text-[11px] mb-1">البيانات المرجعة:</span>
                    <pre className="p-3 bg-slate-900 text-emerald-300 rounded-lg border border-slate-800 text-[11px] overflow-x-auto max-h-56">
                      {JSON.stringify(testLogOutput.output || testLogOutput, null, 2)}
                    </pre>
                  </div>
                </div>
              ) : (
                <div className="text-center py-20 text-slate-600 text-xs">
                  اضغط زر &ldquo;تشغيل وتجربة المكون الآن&rdquo; لاستعراض مخرجات التشغيل وسجل الـ Trace.
                </div>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* ── 2.1 EVALUATIONS SUB-SYSTEM ─── */}
      {activePillar === 'TEST_RELEASE' && pillarSubTab === 'EVALUATIONS' && (
        <WorkspaceEvaluations />
      )}

      {/* ── 2.2 TRACES & AGENTPERF05 METRICS ─── */}
      {activePillar === 'TEST_RELEASE' && pillarSubTab === 'TRACES' && (
        <TracesPanel />
      )}

      {/* ── 2.3 EXPORT BOUNDARY & PACKAGING ─── */}
      {activePillar === 'TEST_RELEASE' && pillarSubTab === 'EXPORT' && (
        <WorkspaceExport />
      )}

      {/* ── 2.4 C4 CERTIFICATION GATE ─── */}
      {activePillar === 'TEST_RELEASE' && pillarSubTab === 'CERTIFICATION' && (
        <CertificationPanel />
      )}

      {/* ── 3. REGISTRY DISCOVERY SUB-SYSTEM TAB ──────────────────────────── */}
      {((activePillar === 'TEST_RELEASE' && pillarSubTab === 'REGISTRY') || activeTab === 'DISCOVERY') && (
        <Card className="bg-slate-900 border-slate-800 text-slate-100 rounded-3xl p-6 space-y-6 shadow-xl">
          <div className="flex justify-between items-center">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <FiSearch className="text-purple-400 text-xl" />
              سجل اكتشاف وإعادة استخدام المكونات المعتمدة (Developer Capability Registry Discovery)
            </h3>
            <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 text-xs">
              DEVELOPER REGISTRY ACCESS 🔎
            </Badge>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            يتيح للمطور استكشاف وإعادة استخدام المكونات والأدوات والمهارات المعتمدة المسجلة في النظام وإضافتها لمشروع المطور دون الحاجة للبدء من الصفر ودون منحه أي صلاحية لبيانات العملاء.
          </p>

          <Input
            value={searchDiscovery}
            onChange={e => setSearchDiscovery(e.target.value)}
            placeholder="ابحث عن أداة أو مهارة أو موصل معتمد..."
            className="bg-slate-950 border-slate-800 text-xs w-full max-w-md"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {capabilities.map(c => (
              <div key={c.id} className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-2 text-xs">
                <div className="flex justify-between items-start">
                  <span className="font-bold text-white text-sm">{c.name}</span>
                  <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/30 text-[10px]">
                    {c.type}
                  </Badge>
                </div>
                <p className="text-slate-400 text-[11px] font-mono">{c.id} v{c.version}</p>
                <div className="flex justify-between items-center pt-2">
                  <span className="text-[10px] text-slate-500">حالة الاعتماد: {c.status}</span>
                  <Button
                    size="sm"
                    onClick={() => {
                      if (!installedDevProjectCaps.includes(c.id)) {
                        setInstalledDevProjectCaps(prev => [...prev, c.id]);
                      }
                    }}
                    disabled={installedDevProjectCaps.includes(c.id)}
                    className="bg-indigo-600 hover:bg-indigo-500 text-xs font-bold px-3 py-1"
                  >
                    {installedDevProjectCaps.includes(c.id) ? 'مدمج بالمشروع ✔' : 'إدراج لمشروع المطور 📦'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* ── 4. CERTIFICATION & PUBLISH SUB-SYSTEM TAB ──────────────────────── */}
      {((activePillar === 'TEST_RELEASE' && pillarSubTab === 'CERTIFICATION') || activeTab === 'CERTIFICATION_PUBLISH') && (
        <Card className="bg-slate-900 border-slate-800 text-slate-100 rounded-3xl p-6 space-y-6 shadow-xl">
          <div className="flex justify-between items-center">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <FiAward className="text-amber-400 text-xl" />
              الاعتماد التقني والنشر في المتجر (Certify & One-Click Publish)
            </h3>
            <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/20 text-xs">
              PUBLISH REGISTRY GATEWAY 🚀
            </Badge>
          </div>

          <div className="space-y-3">
            {filteredProjectCapabilities.length === 0 ? (
              <div className="p-8 text-center bg-slate-950 rounded-2xl border border-slate-800 space-y-2">
                <p className="text-sm font-bold text-slate-300">لا توجد قدرات قابلة للاعتماد في هذا المشروع</p>
                <p className="text-xs text-slate-500">قم ببناء واختبار قدراتك في Build Studio أولاً لتتمكن من اعتمادها وتوقيعها للنشر.</p>
              </div>
            ) : (
              filteredProjectCapabilities.map(cap => (
                <div key={cap.id} className="flex items-center justify-between p-4 bg-slate-950 rounded-2xl border border-slate-800 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-white text-sm">{cap.name}</span>
                      <Badge variant="outline" className="text-[10px] text-indigo-300 border-indigo-500/30">
                        {cap.type}
                      </Badge>
                    </div>
                    <div className="text-slate-400 font-mono text-[11px]">
                      معرّف المانفيست: {cap.id} | الإصدار: {cap.version}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <Badge
                      className={
                        cap.published
                          ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                          : 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                      }
                    >
                      {cap.published ? 'منشور في المتجر (PUBLISHED)' : 'جاهز للاعتماد والنشر'}
                    </Badge>

                    {!cap.published && (
                      <Button
                        onClick={() => handlePublishToMarketplace(cap)}
                        className="bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-black text-xs px-4 py-1.5"
                      >
                        اعتماد ونشر في المتجر 🚀
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {/* ── 5. MARKETPLACE VIEW SUB-SYSTEM TAB ────────────────────────────── */}
      {(activePillar === 'MARKETPLACE' || activeTab === 'MARKETPLACE_VIEW') && (
        <div className="space-y-6">
          <WorkspaceMarketplace />
        </div>
      )}

      {/* ── 6. PROJECTS TAB ──────────────────────────────────────────────── */}
      {((activePillar === 'HOME_PROJECTS' && pillarSubTab === 'PROJECTS') || activeTab === 'PROJECTS') && (
        <div className="space-y-6">
          <div className="flex justify-between items-center bg-slate-900 p-6 rounded-3xl border border-slate-800">
            <div>
              <h3 className="text-lg font-black text-white flex items-center gap-2">
                <FiBriefcase className="text-purple-400" />
                سجل المشاريع الحالية وحالة التكامل والتفويض ({activeProjects.length})
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                إدارة كافة مشاريعك المربوطة بمؤسسات الأعمال مع تتبع تفاصيل الاتصال عبر BD-CONNECT والبناء البرمجي
              </p>
            </div>
            <Button
              onClick={() => setShowProjModal(true)}
              className="bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs px-6 py-2.5 rounded-xl shadow-lg"
            >
              <FiPlus className="ml-1" /> + مشروع جديد
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {activeProjects.length === 0 ? (
              <div className="col-span-full text-center py-20 bg-slate-900/40 rounded-3xl border border-slate-800 text-slate-400 space-y-3">
                <FiCode className="w-12 h-12 mx-auto text-slate-600" />
                <p className="text-base font-bold text-slate-300">لا توجد مشاريع حالياً</p>
                <Button onClick={() => setShowProjModal(true)} className="bg-purple-600 text-xs font-bold">
                  إنشاء مشروعك الأول
                </Button>
              </div>
            ) : (
              activeProjects.map(proj => (
                <Card
                  key={proj.id}
                  className={`text-slate-100 rounded-3xl p-6 space-y-4 shadow-xl relative flex flex-col justify-between transition-all duration-300 ${
                    proj.integrationStatus === 'CONNECTED'
                      ? 'bg-gradient-to-br from-slate-900 via-emerald-950/20 to-slate-900 border-emerald-500/40 shadow-emerald-900/20'
                      : 'bg-slate-900 border-slate-800 border-amber-500/20'
                  }`}
                >
                  {/* CONNECTED glow top-bar */}
                  {proj.integrationStatus === 'CONNECTED' && (
                    <div className="absolute top-0 left-6 right-6 h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent rounded-full" />
                  )}

                  <div className="space-y-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-[10px] text-purple-400 font-black uppercase tracking-wider block">{proj.organization}</span>
                        <CardTitle className="text-base font-black text-white">{proj.name}</CardTitle>
                        <p className="text-xs text-slate-400 font-mono mt-0.5">{proj.id}</p>
                      </div>
                      <Badge className={
                        proj.integrationStatus === 'CONNECTED'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px] font-black'
                          : 'bg-amber-500/20 text-amber-300 border-amber-500/30 text-[10px] font-black'
                      }>
                        {proj.integrationStatus === 'CONNECTED' ? '✓ CONNECTED' : '⏳ WAITING_APPROVAL'}
                      </Badge>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">{proj.description}</p>

                    {/* Progress Bar */}
                    <div className="space-y-1.5 pt-1">
                      <div className="flex justify-between text-[11px] text-slate-400">
                        <span>نسبة الإنجاز والربط:</span>
                        <span className="font-mono font-bold text-white">{proj.progressPercent}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${
                            proj.progressPercent === 100
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                              : proj.progressPercent >= 70
                              ? 'bg-gradient-to-r from-purple-500 to-indigo-400'
                              : 'bg-gradient-to-r from-amber-500 to-orange-400'
                          }`}
                          style={{ width: `${proj.progressPercent}%` }}
                        />
                      </div>
                    </div>

                    <div className="space-y-2 text-xs pt-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-400 bg-slate-950/60 p-2 rounded-xl border border-slate-800">
                        <span>النظام المؤسسي:</span>
                        <span className="font-mono text-purple-300 font-bold truncate max-w-[170px]">{proj.systemType}</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-400 bg-slate-950/60 p-2 rounded-xl border border-slate-800">
                        <span>البيئة:</span>
                        <span className="font-mono text-sky-300 font-bold">{proj.environment}</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-400 bg-slate-950/60 p-2 rounded-xl border border-slate-800">
                        <span>النطاق المفوّض:</span>
                        <span className="font-mono text-emerald-300 font-bold">{proj.approvedScope}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800/80 text-[11px] text-slate-300 space-y-1">
                        <span className="text-[10px] text-slate-500 font-bold block">ملاحظات القدرات وتغطية الاحتياج:</span>
                        <p className="leading-relaxed text-slate-300">{proj.capabilityNotes}</p>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons — Context-aware */}
                  {proj.integrationStatus === 'CONNECTED' ? (
                    <div className="pt-3 border-t border-emerald-500/20 space-y-2">
                      <Button
                        size="sm"
                        onClick={() => {
                          setJourneyStage('CAPABILITY_GAP');
                          setActiveTab('FIRST_CAPABILITY_WIZARD');
                        }}
                        className="w-full bg-purple-600 hover:bg-purple-500 text-white font-black text-xs py-3 rounded-xl shadow-lg shadow-purple-950/50 gap-1"
                      >
                        <FiZap className="animate-pulse" /> ⚡ بناء أول قدرة (Wizard B — CG-1042) →
                      </Button>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setActiveTab('CONNECTIONS')}
                          className="flex-1 bg-slate-950 border-slate-800 text-sky-400 hover:bg-sky-950/30 text-[11px]"
                        >
                          <FiDatabase className="ml-1" /> BD-CONNECT
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            setSelectedProjectId(proj.id);
                            setActiveTab('BUILD');
                          }}
                          className="flex-1 bg-emerald-600/30 hover:bg-emerald-600 text-emerald-200 hover:text-white text-[11px]"
                        >
                          <FiLayers className="ml-1" /> إدراج قدرة
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-amber-500/20 space-y-2">
                      {/* Live waiting pulse */}
                      <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-950/30 border border-amber-500/30">
                        <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
                        <span className="text-[11px] text-amber-300 font-bold">
                          في انتظار موافقة مسؤول المنظمة عبر BD-CONNECT
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setActiveTab('CONNECTIONS')}
                          className="flex-1 bg-slate-950 border-slate-800 text-sky-400 hover:bg-sky-950/30 text-[11px]"
                        >
                          <FiDatabase className="ml-1" /> BD-CONNECT
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => setActiveTab('INTEGRATION_ONBOARDING_WIZARD')}
                          className="flex-1 bg-amber-600/30 hover:bg-amber-600 text-amber-200 text-[11px]"
                        >
                          📋 متابعة الطلب
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {/* ── SETTINGS: PROJECT SETTINGS ─────────────────────── */}
      {activePillar === 'SETTINGS_ADVANCED' && pillarSubTab === 'PROJECT_SETTINGS' && (
        <ProjectSettingsPanel
          projectName={currentActiveProject.name}
          developerId={developerId}
        />
      )}

      {/* ── BYOK MODEL GATEWAY CONFIG ─────────────────────── */}
      {((activePillar === 'SETTINGS_ADVANCED' && pillarSubTab === 'BYOK') || activeTab === 'BYOK_KEYS') && (
        <div className="space-y-6">
          <div className="p-6 bg-gradient-to-r from-purple-950/60 via-slate-900 to-slate-950 border border-purple-500/30 rounded-3xl space-y-2 shadow-xl">
            <h3 className="text-lg font-black text-white flex items-center gap-2">
              <span>🔑 BYOK Model Gateway Configuration</span>
            </h3>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              قم بتهيئة مفاتيح الـ API الخاصة بك (Bring Your Own Key) للمزودين الخارجيين لتشغيل التوجيه الديناميكي <code className="font-mono text-purple-300">zoon.auto</code>. المفاتيح تُخزن بطريقة مشفرة ومحميّة بالكامل.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {DeveloperPlatformService.listByokConfigs().map((cfg) => (
              <Card key={cfg.provider_id} className="bg-slate-900 border-slate-800 text-slate-100 rounded-3xl overflow-hidden shadow-xl p-5 space-y-3">
                <div className="flex justify-between items-center">
                  <h4 className="text-sm font-black text-white">{cfg.display_name}</h4>
                  <Badge className={cfg.is_configured ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px]' : 'bg-slate-800 text-slate-400 text-[10px]'}>
                    {cfg.is_configured ? '✓ CONFIGURATION ACTIVE' : 'NOT SET'}
                  </Badge>
                </div>
                {cfg.api_key_masked && (
                  <div className="p-2.5 bg-slate-950 rounded-xl border border-slate-800 text-[11px] font-mono text-slate-300">
                    Key: {cfg.api_key_masked}
                  </div>
                )}
                <Button
                  size="sm"
                  onClick={() => {
                    const raw = prompt(`أدخل مفتاح API الجديد لـ ${cfg.display_name}:`);
                    if (raw) {
                      DeveloperPlatformService.updateByokApiKey(cfg.provider_id, raw);
                      toast.success(`تم تحديث وتشفير المفتاح لـ ${cfg.display_name} 🔑`);
                      setActiveTab('BYOK_KEYS');
                    }
                  }}
                  className="w-full bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl py-2"
                >
                  {cfg.is_configured ? 'تعديل المفتاح (Update API Key)' : 'إدخال المفتاح (Set API Key)'}
                </Button>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* ── ED25519 PACKAGE EXPORTER ──────────────────────── */}
      {((activePillar === 'SETTINGS_ADVANCED' && pillarSubTab === 'ED25519') || activeTab === 'ED25519_PACKAGES') && (
        <div className="space-y-6">
          <div className="p-6 bg-gradient-to-r from-emerald-950/60 via-slate-900 to-slate-950 border border-emerald-500/30 rounded-3xl space-y-2 shadow-xl">
            <h3 className="text-lg font-black text-white flex items-center gap-2">
              <span>📦 Ed25519 Signed Package Exporter & Governance</span>
            </h3>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              الحزم المصدّرة والموقّعة رقمياً بـ Ed25519 ومحسوبة بـ SHA256 والمطابقة لـ <code className="font-mono text-emerald-300">DeveloperPlatformContractSchema</code> للانتشار الآمن.
            </p>
          </div>

          <div className="space-y-3">
            {DeveloperPlatformService.listExportedPackages().length === 0 ? (
              <div className="p-8 text-center bg-slate-900 border border-slate-800 rounded-3xl space-y-3">
                <p className="text-sm text-slate-400">لا توجد حزم مصدّرة حالياً. يمكنك تصدير حزمة جديدة من مساحة العمل.</p>
                <Button
                  onClick={async () => {
                    try {
                      const pkg = await DeveloperPlatformService.exportAgentPackage({
                        agentId: 'ag-procurement-auditor',
                        packageName: 'Zoon Procurement Auditor Package v1.0',
                        version: '1.0.0',
                      });
                      toast.success(`تم توقيع وتوليد الحزمة بنجاح (${pkg.package_name}) 📦`);
                    } catch (err) {
                      toast.error(`فشل التصدير: ${(err as Error).message}`);
                    }
                    setActiveTab('ED25519_PACKAGES');
                  }}
                  className="bg-emerald-600 hover:bg-emerald-500 font-bold text-xs px-5 py-2.5 rounded-xl"
                >
                  🚀 تجربة تصدير حزمة وكيل التدقيق Ed25519
                </Button>
              </div>
            ) : (
              DeveloperPlatformService.listExportedPackages().map((pkg) => (
                <div key={pkg.package_id} className="p-5 bg-slate-900 rounded-3xl border border-slate-800 space-y-3">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-emerald-400 font-bold">{pkg.package_id}</span>
                        <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px] font-mono">
                          v{pkg.version}
                        </Badge>
                      </div>
                      <h4 className="text-sm font-black text-white mt-1">{pkg.package_name}</h4>
                    </div>
                    <span className="text-xs text-slate-500 font-mono">{pkg.exported_at.split('T')[0]}</span>
                  </div>

                  <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-[10px] font-mono text-slate-300 space-y-1">
                    <div>SHA256 Checksum: <span className="text-purple-300">{pkg.sha256_hash}</span></div>
                    <div>Ed25519 Signature: <span className="text-emerald-400">{pkg.ed25519_signature}</span></div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ── SETTINGS: DEVELOPER KEYS ───────────────────────── */}
      {activePillar === 'SETTINGS_ADVANCED' && pillarSubTab === 'KEYS' && (
        <Card className="bg-slate-900 border-slate-800 text-slate-100 rounded-3xl p-6 space-y-4 shadow-xl">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <span>🛡️ Developer API Keys & Permissions</span>
          </h3>
          <p className="text-xs text-slate-400">مفاتيح الترخيص الخاصة بالمطور لطلب استدعاء الـ APIs وحزم التطوير.</p>
          <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 text-xs font-mono text-slate-300">
            Active Developer Tenant: dev-{selectedProjectId || developerId}
          </div>
        </Card>
      )}

      {/* ── Agent Builder Wizard Modal (Step-by-Step AI Agent Wizard) ── */}
      <AgentBuilderWizardModal
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        onSuccess={() => {
          setIsWizardOpen(false);
          toast.success('تم إنشاء الوكيل بنجاح عبر المعالج!');
        }}
      />

      {/* Modal New Project */}
      {showProjModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4" dir="rtl">
          <Card className="w-full max-w-md bg-slate-900 border-slate-800 text-slate-100 rounded-3xl p-6 space-y-4">
            <CardTitle className="text-lg font-black text-white">إنشاء مشروع مطور جديد</CardTitle>
            <Input
              value={newProjName}
              onChange={e => setNewProjName(e.target.value)}
              placeholder="اسم المشروع (مثال: Procurement Logistics Suite)..."
              className="bg-slate-950 border-slate-800 text-xs"
            />
            <Input
              value={newProjDesc}
              onChange={e => setNewProjDesc(e.target.value)}
              placeholder="وصف المشروع..."
              className="bg-slate-950 border-slate-800 text-xs"
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowProjModal(false)} className="border-slate-800 text-xs">
                إلغاء
              </Button>
              <Button onClick={handleCreateProject} className="bg-purple-600 text-xs font-bold">
                حفظ وإنشاء 🚀
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};

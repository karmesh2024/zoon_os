'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import {
  FiCheckCircle, FiAlertCircle, FiShield, FiCode, FiAward,
  FiArrowRight, FiArrowLeft, FiLock, FiDatabase, FiCheck,
  FiLayers, FiBriefcase, FiSend, FiUserCheck, FiZap, FiClock
} from 'react-icons/fi';

import { WorkspaceConnections, SavedDbConnection } from './WorkspaceConnections';
import { CustomerConnectionService } from '@/domains/bd-connect/customer-connection-service';

interface IntegrationOnboardingWizardProps {
  developerId?: string;
  initialOrgName?: string;
  initialProjectName?: string;
  initialEnvironment?: string;
  onCompleteIntegration?: (projectDetails: {
    orgName: string;
    projectName: string;
    systemType: string;
    devEndpoint: string;
    approvedScope: string;
    approvalRequestId?: string;
  }) => void;
  onLaunchFirstCapabilityWizard?: () => void;
  onCancel?: () => void;
}

export const IntegrationOnboardingWizard: React.FC<IntegrationOnboardingWizardProps> = ({
  developerId = 'dev_alpha_101',
  initialOrgName,
  initialProjectName,
  initialEnvironment,
  onCompleteIntegration,
  onLaunchFirstCapabilityWizard,
  onCancel,
}) => {
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [connectionViewMode, setConnectionViewMode] = useState<'PRESETS' | 'ADVANCED_CONFIGURATOR'>('ADVANCED_CONFIGURATOR');

  // STEP 1 State: Project & Organization Setup (Auto-populated from Landing Flow)
  const [orgName, setOrgName] = useState<string>(initialOrgName || 'شركة الأمل للمقاولات');
  const [projectName, setProjectName] = useState<string>(initialProjectName || 'مشروع ربط نظام المشتريات (Procurement Integration)');
  const [environment, setEnvironment] = useState<'DEVELOPMENT' | 'STAGING'>(
    (initialEnvironment as any) || 'DEVELOPMENT'
  );

  useEffect(() => {
    if (initialOrgName) setOrgName(initialOrgName);
    if (initialProjectName) setProjectName(initialProjectName);
    if (initialEnvironment) setEnvironment(initialEnvironment as any);
  }, [initialOrgName, initialProjectName, initialEnvironment]);

  // STEP 2 State: Existing System Identification & Enterprise Connector Spec
  const [systemType, setSystemType] = useState<'SAP' | 'ORACLE' | 'WORKDAY' | 'CUSTOM' | 'POSTGRESQL' | 'ODOO'>('SAP');
  const [systemName, setSystemName] = useState<string>('SAP S/4HANA Enterprise Procurement Connector');
  const [devEndpoint, setDevEndpoint] = useState<string>('https://sandbox.sap.dev.internal/api/v1');
  const [connectorProtocol, setConnectorProtocol] = useState<'REST' | 'ODATA' | 'GRAPHQL' | 'SOAP' | 'POSTGRESQL'>('REST');
  const [connectorAuthType, setConnectorAuthType] = useState<'OAUTH2' | 'API_KEY' | 'CERTIFICATE' | 'MANAGED'>('OAUTH2');
  const [supportedOperations, setSupportedOperations] = useState<string[]>(['LIST', 'GET']);

  // Dynamic system type change handler
  const handleSystemTypeChange = (newType: 'SAP' | 'ORACLE' | 'WORKDAY' | 'CUSTOM' | 'POSTGRESQL' | 'ODOO') => {
    setSystemType(newType);
    if (newType === 'SAP') {
      setSystemName('SAP S/4HANA Enterprise Procurement Connector');
      setConnectorProtocol('ODATA');
      setDevEndpoint('https://sandbox.sap.dev.internal/api/v1');
    } else if (newType === 'ODOO') {
      setSystemName('Odoo Community & Enterprise ERP Connector (JSON-RPC)');
      setConnectorProtocol('REST');
      setConnectorAuthType('API_KEY');
      setDevEndpoint('https://sandbox.odoo.internal/jsonrpc');
      setSupportedOperations(['LIST', 'GET']);
    } else if (newType === 'ORACLE') {
      setSystemName('Oracle Fusion SCM & ERP Connector');
      setConnectorProtocol('REST');
      setDevEndpoint('https://fusion.oracle.sandbox.dev/api/v2');
    } else if (newType === 'WORKDAY') {
      setSystemName('Workday Enterprise HCM Connector');
      setConnectorProtocol('REST');
      setDevEndpoint('https://wd3-impl.workday.com/ccx/api/v1');
    } else if (newType === 'POSTGRESQL') {
      setSystemName('PostgreSQL / Supabase Database Connector');
      setConnectorProtocol('POSTGRESQL');
      setDevEndpoint('postgresql://postgres.pooler.supabase.com:6543/postgres');
    } else {
      setSystemName('Custom Enterprise REST / OData API Connector');
      setConnectorProtocol('REST');
      setDevEndpoint('https://api.internal-enterprise.com/v1');
    }
  };

  const handleSelectConnectionFromCatalog = (conn: SavedDbConnection) => {
    setSystemName(conn.connection_name);
    const isOdoo = conn.db_engine === 'odoo' || conn.connection_id.includes('odoo');
    setSystemType(isOdoo ? 'ODOO' : 'POSTGRESQL');
    setConnectorProtocol(isOdoo ? 'REST' : 'POSTGRESQL');
    if (isOdoo) {
      setConnectorAuthType('API_KEY');
      setSupportedOperations(['LIST', 'GET']);
    }
    setDevEndpoint(conn.custom_dsn || `${conn.host}:${conn.port}/${conn.db_name}`);
    toast.success(`تم اختيار الموصل: (${conn.connection_name}) وتعديل المواصفات تلقائياً! ⚡`);
  };

  // STEP 3 State: Scope & Formal Approval Workflow
  const [requestedScope, setRequestedScope] = useState<'READ_ONLY' | 'READ_WRITE'>('READ_ONLY');
  const [requestReason, setRequestReason] = useState<string>('ربط نظام المؤسسة لإتاحة الاستعلام عن طلبات الشراء والعمليات عبر Zoon OS');
  const [isSendingRequest, setIsSendingRequest] = useState<boolean>(false);

  // ── Persisted Approval State (survives tab navigation) ──────────────────────────
  // We persist approvalRequestId in localStorage so if the developer navigates
  // away to /connect and comes back, the wizard restores its WAITING_APPROVAL state.
  const WIZARD_STATE_KEY = `zoon_wizard_a_pending_${developerId}`;

  const [approvalStatus, setApprovalStatus] = useState<'NOT_SUBMITTED' | 'WAITING_APPROVAL' | 'APPROVED'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(WIZARD_STATE_KEY);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          // Verify the request is still WAITING in the service
          const svcReq = CustomerConnectionService.getApprovalRequest(parsed.approvalRequestId);
          if (svcReq && svcReq.status === 'WAITING_APPROVAL') return 'WAITING_APPROVAL';
          if (svcReq && svcReq.status === 'APPROVED') return 'APPROVED';
        } catch { /* ignore */ }
      }
    }
    return 'NOT_SUBMITTED';
  });

  const [approvalRequestId, setApprovalRequestId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(WIZARD_STATE_KEY);
      if (saved) {
        try { return JSON.parse(saved).approvalRequestId || null; } catch { /* ignore */ }
      }
    }
    return null;
  });

  const [approvedBy, setApprovedBy] = useState<string>('Organization Admin (BD-CONNECT Governance)');
  const [approvedAt, setApprovedAt] = useState<string | null>(null);

  // Notification stats (re-read from service every render cycle)
  const notifStats = approvalRequestId
    ? CustomerConnectionService.getNotificationStats(approvalRequestId)
    : null;

  // Restore step if we loaded a saved approvalRequestId
  useEffect(() => {
    if (approvalRequestId && approvalStatus === 'WAITING_APPROVAL' && currentStep < 3) {
      setCurrentStep(3);
    }
    if (approvalRequestId && approvalStatus === 'APPROVED' && currentStep < 4) {
      setCurrentStep(4);
    }
  }, []); // only on mount

  // ── Reactive listener: same-tab Pub/Sub ───────────────────────────────
  useEffect(() => {
    if (!approvalRequestId || approvalStatus === 'APPROVED') return;

    const checkApprovalStatus = () => {
      const req = CustomerConnectionService.getApprovalRequest(approvalRequestId);
      if (req && req.status === 'APPROVED') {
        setApprovalStatus('APPROVED');
        if (req.approvedBy) setApprovedBy(req.approvedBy);
        setApprovedAt(req.approvedAt ? new Date(req.approvedAt).toLocaleTimeString('ar-EG') : new Date().toLocaleTimeString('ar-EG'));
        setCurrentStep(4);
        // Clear persisted waiting state
        localStorage.removeItem(WIZARD_STATE_KEY);
        toast.success(`تم إقرار وتفويض طلب الاتصال (${approvalRequestId}) بنجاح من مسؤول المنظمة! 🟢`);
      } else if (req && req.status === 'REJECTED') {
        setApprovalStatus('NOT_SUBMITTED');
        localStorage.removeItem(WIZARD_STATE_KEY);
        toast.error(`تم رفض طلب التوصيل (${approvalRequestId}) بواسطة مسؤول المنظمة 🔴`);
      }
    };

    checkApprovalStatus();
    const unsubscribe = CustomerConnectionService.subscribe(checkApprovalStatus);
    return () => unsubscribe();
  }, [approvalRequestId, approvalStatus]);

  // ── Cross-tab listener: detect approval from /connect in another browser tab ──
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorage = (e: StorageEvent) => {
      CustomerConnectionService.handleCrossTabStorageChange(e.key || '');
      // After syncing, re-check our specific request
      if (!approvalRequestId || approvalStatus === 'APPROVED') return;
      const req = CustomerConnectionService.getApprovalRequest(approvalRequestId);
      if (req && req.status === 'APPROVED') {
        setApprovalStatus('APPROVED');
        if (req.approvedBy) setApprovedBy(req.approvedBy);
        setApprovedAt(req.approvedAt ? new Date(req.approvedAt).toLocaleTimeString('ar-EG') : new Date().toLocaleTimeString('ar-EG'));
        setCurrentStep(4);
        localStorage.removeItem(WIZARD_STATE_KEY);
        toast.success(`✅ تم اعتماد الاتصال من مسؤول المنظمة! الربط جاهز 🎉`);
      } else if (req && req.status === 'REJECTED') {
        setApprovalStatus('NOT_SUBMITTED');
        localStorage.removeItem(WIZARD_STATE_KEY);
        toast.error('تم رفض طلب الاتصال من طرف مسؤول المنظمة');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [approvalRequestId, approvalStatus]);

  // ── 6-Hour Reminder Scheduler ───────────────────────────────────────────
  useEffect(() => {
    if (!approvalRequestId || approvalStatus !== 'WAITING_APPROVAL') return;
    // Check every 30 seconds if 6 hours have elapsed since last reminder
    const intervalId = setInterval(() => {
      const stats = CustomerConnectionService.getNotificationStats(approvalRequestId);
      if (!stats.nextAt) return;
      const isOverdue = new Date(stats.nextAt).getTime() <= Date.now();
      if (isOverdue) {
        CustomerConnectionService.sendReminder(approvalRequestId);
        toast.info(`🔔 تم إرسال تذكير #${(stats.count + 1)} لمسؤول المنظمة للموافقة على طلب الاتصال`, { duration: 6000 });
      }
    }, 30_000);
    return () => clearInterval(intervalId);
  }, [approvalRequestId, approvalStatus]);


  const handleSendApprovalRequest = () => {
    setIsSendingRequest(true);
    setTimeout(() => {
      setIsSendingRequest(false);
      const generatedReqId = `#CONN-REQ-${Math.floor(1000 + Math.random() * 9000)}`;
      setApprovalRequestId(generatedReqId);
      setApprovalStatus('WAITING_APPROVAL');

      // Submit to central BD-CONNECT Organization Admin Inbox
      CustomerConnectionService.submitApprovalRequest({
        requestId: generatedReqId,
        projectName,
        organizationName: orgName,
        systemName,
        systemType,
        requestedScope,
        developerId,
        environment,
      });

      toast.info(`تم إرسال طلب الاعتماد بنجاح برقم (${generatedReqId}) وتوجيهه إلى لوحة BD-CONNECT ⏳`);
    }, 600);
  };

  const handleSimulateApproval = () => {
    if (approvalRequestId) {
      try {
        CustomerConnectionService.approveRequest(approvalRequestId);
      } catch {
        // ignore if already approved
      }
    }
    setApprovalStatus('APPROVED');
    setApprovedAt(new Date().toLocaleTimeString('ar-EG'));
    setCurrentStep(4);
    toast.success('تم اعتماد موافقة المنظمة بنجاح! الاتصال أصبح جاهزاً 🎉');
  };

  const handleFinishIntegration = () => {
    if (onCompleteIntegration) {
      onCompleteIntegration({
        orgName,
        projectName,
        systemType,
        devEndpoint,
        approvedScope: requestedScope,
        approvalRequestId: approvalRequestId || undefined,
      });
    }
    if (onLaunchFirstCapabilityWizard) {
      onLaunchFirstCapabilityWizard();
    }
  };

  const stepsList = [
    { num: 1, title: 'Org & Project', desc: 'تحديد الكيان والمشروع' },
    { num: 2, title: 'Select System', desc: 'تحديد النظام المؤسسي' },
    { num: 3, title: 'Request Approval', desc: 'طلب اعتماد المنظمة' },
    { num: 4, title: 'Connection Ready', desc: 'جاهزية الربط' },
  ];

  return (
    <div className="space-y-6 bg-slate-950 p-6 rounded-3xl border border-slate-800 text-slate-100 font-sans shadow-2xl" dir="rtl">
      {/* Top Header */}
      <div className="flex justify-between items-center bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 p-6 rounded-2xl border border-indigo-500/30">
        <div className="flex items-center gap-3">
          <span className="p-2.5 bg-indigo-500/20 text-indigo-400 rounded-xl border border-indigo-500/30">
            <FiBriefcase className="w-6 h-6 animate-pulse" />
          </span>
          <div>
            <h2 className="text-2xl font-black text-white">Zoon Integration & Workspace Onboarding (Wizard A)</h2>
            <p className="text-xs text-indigo-300/80 mt-0.5 font-medium">
              تأسيس المشروع البيئي وربط النظام المؤسسي القائم بحوكمة Zoon OS
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Badge className="bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-xs px-3 py-1 font-mono">
            Level 1: Enterprise Setup
          </Badge>
          {onCancel && (
            <Button variant="ghost" size="sm" onClick={onCancel} className="text-slate-400 hover:text-white">
              إغلاق
            </Button>
          )}
        </div>
      </div>

      {/* Stepper Progress Bar */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
        <div className="flex justify-between items-center min-w-[600px]">
          {stepsList.map(step => (
            <div
              key={step.num}
              onClick={() => step.num < currentStep && setCurrentStep(step.num)}
              className={`flex flex-col items-center cursor-pointer transition-all ${
                currentStep === step.num
                  ? 'text-indigo-400 scale-105'
                  : currentStep > step.num
                  ? 'text-emerald-400'
                  : 'text-slate-600'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs border transition-all ${
                  currentStep === step.num
                    ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg shadow-indigo-900/50'
                    : currentStep > step.num
                    ? 'bg-emerald-950 text-emerald-400 border-emerald-500/40'
                    : 'bg-slate-900 text-slate-600 border-slate-800'
                }`}
              >
                {currentStep > step.num ? <FiCheck className="w-5 h-5" /> : step.num}
              </div>
              <span className="text-[10px] font-bold mt-1.5 whitespace-nowrap">{step.title}</span>
              <span className="text-[9px] text-slate-500 whitespace-nowrap">{step.desc}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── STEP 1: Org & Project Setup ──────────────────────────────────── */}
      {currentStep === 1 && (
        <Card className="bg-slate-900 border-slate-800 text-slate-100 shadow-xl">
          <CardHeader className="border-b border-slate-800">
            <div className="flex justify-between items-center">
              <div>
                <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 mb-2">Step 1 of 4</Badge>
                <CardTitle className="text-xl font-black text-white">🏢 Organization & Developer Project Setup</CardTitle>
                <CardDescription className="text-slate-400 text-xs">
                  تحديد حدود المنظمة (Organization)، اسم المشروع البرمجي (Developer Project)، والبيئة (Environment).
                </CardDescription>
              </div>
              <span className="text-4xl">🏢</span>
            </div>
          </CardHeader>
          <CardContent className="space-y-5 pt-6">
            <div className="p-4 rounded-xl bg-indigo-950/20 border border-indigo-500/30 text-xs space-y-2">
              <span className="font-extrabold text-white block">📌 البيانات المحولة تلقائياً من شاشة البداية (Landing Flow):</span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-indigo-200">
                <div className="p-2 rounded bg-slate-950 border border-slate-800">
                  <span className="text-slate-400 font-bold block">Organization:</span> {orgName}
                </div>
                <div className="p-2 rounded bg-slate-950 border border-slate-800">
                  <span className="text-slate-400 font-bold block">Developer Project:</span> {projectName}
                </div>
              </div>
            </div>

            <div className="space-y-4 bg-slate-950 p-5 rounded-2xl border border-slate-800">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">اسم المنظمة / المؤسسة (Organization Name):</label>
                <Input
                  value={orgName}
                  onChange={e => setOrgName(e.target.value)}
                  className="bg-slate-900 border-slate-800 text-white text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">اسم مشروع المطور (Developer Project Name):</label>
                <Input
                  value={projectName}
                  onChange={e => setProjectName(e.target.value)}
                  className="bg-slate-900 border-slate-800 text-white text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-2">بيئة التطوير (Developer Environment):</label>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setEnvironment('DEVELOPMENT')}
                    className={`flex-1 p-3 rounded-xl border text-xs font-bold text-right transition-all ${
                      environment === 'DEVELOPMENT'
                        ? 'bg-indigo-900/40 border-indigo-400 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <span>DEVELOPMENT (Dev Sandbox)</span>
                      <Badge className="bg-emerald-500/20 text-emerald-400 border-0 text-[9px]">معزول</Badge>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </CardContent>
          <CardFooter className="border-t border-slate-800 justify-between">
            <span className="text-xs text-slate-500">إنشاء المشروع لا يتيح أي وصول لبيانات العميل إلا بعد الاعتماد</span>
            <Button onClick={() => setCurrentStep(2)} className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold">
              متابعة لتحديد النظام المؤسسي <FiArrowRight className="mr-2" />
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* ── STEP 2: Select Enterprise System ─────────────────────────────── */}
      {currentStep === 2 && (
        <Card className="bg-slate-900 border-slate-800 text-slate-100 shadow-xl">
          <CardHeader className="border-b border-slate-800">
            <div className="flex justify-between items-center flex-wrap gap-4">
              <div>
                <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 mb-2">Step 2 of 4</Badge>
                <CardTitle className="text-xl font-black text-white">🔌 Connect Your Existing Enterprise System</CardTitle>
                <CardDescription className="text-slate-400 text-xs">
                  إدارة وإنشاء اتصالات قواعد البيانات وأنظمة المؤسسة القائمة (Developer System Connections).
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant={connectionViewMode === 'ADVANCED_CONFIGURATOR' ? 'default' : 'outline'}
                  onClick={() => setConnectionViewMode('ADVANCED_CONFIGURATOR')}
                  className={`text-xs font-bold rounded-xl ${
                    connectionViewMode === 'ADVANCED_CONFIGURATOR'
                      ? 'bg-sky-600 text-white shadow-lg'
                      : 'border-slate-700 text-slate-300'
                  }`}
                >
                  ⚙️ مدير الاتصالات وإضافة اتصال جديد (Full Configurator)
                </Button>
                <Button
                  size="sm"
                  variant={connectionViewMode === 'PRESETS' ? 'default' : 'outline'}
                  onClick={() => setConnectionViewMode('PRESETS')}
                  className={`text-xs font-bold rounded-xl ${
                    connectionViewMode === 'PRESETS'
                      ? 'bg-indigo-600 text-white shadow-lg'
                      : 'border-slate-700 text-slate-300'
                  }`}
                >
                  📋 القوالب السريعة للأنظمة (System Presets)
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5 pt-6">
            {connectionViewMode === 'ADVANCED_CONFIGURATOR' ? (
              /* Full WorkspaceConnections Component with selection callback */
              <div className="space-y-4">
                <WorkspaceConnections onSelectConnection={handleSelectConnectionFromCatalog} />
              </div>
            ) : (
              /* Type-Specific Enterprise Connector Builder */
              <div className="space-y-5 bg-slate-950 p-6 rounded-2xl border border-purple-500/30 shadow-2xl">
                <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🔌</span>
                    <div>
                      <h4 className="text-sm font-black text-white">توصيف موصل النظام المؤسسي (ENTERPRISE CONNECTOR SPEC)</h4>
                      <p className="text-[11px] text-purple-300">تحديد نوع النظام والبروتوكول وعقد المصادقة والعمليات المتاحة لاختبار الساندبوكس</p>
                    </div>
                  </div>
                  <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/30 text-[10px] font-mono">CONNECTOR SPEC</Badge>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">اسم الموصل / الاتصال (Connector Name):</label>
                    <Input
                      value={systemName}
                      onChange={e => setSystemName(e.target.value)}
                      placeholder="مثال: SAP HR Connector"
                      className="bg-slate-900 border-slate-800 text-white text-xs font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">نوع النظام المستهدف (System Type):</label>
                    <select
                      value={systemType}
                      onChange={e => handleSystemTypeChange(e.target.value as any)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-bold focus:outline-none focus:border-purple-500"
                    >
                      <option value="ODOO">Odoo Community & Enterprise ERP (JSON-RPC)</option>
                      <option value="SAP">SAP S/4HANA (ERP & Procurement)</option>
                      <option value="ORACLE">Oracle Fusion SCM & ERP</option>
                      <option value="WORKDAY">Workday Enterprise HCM</option>
                      <option value="POSTGRESQL">PostgreSQL / Supabase Database</option>
                      <option value="CUSTOM">Custom Enterprise REST / OData API</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">بروتوكول الاتصال (Protocol):</label>
                    <select
                      value={connectorProtocol}
                      onChange={e => setConnectorProtocol(e.target.value as any)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-purple-300 font-bold focus:outline-none focus:border-purple-500"
                    >
                      <option value="REST">REST API (JSON)</option>
                      <option value="ODATA">OData v2 / v4 Protocol</option>
                      <option value="GRAPHQL">GraphQL API</option>
                      <option value="SOAP">SOAP WebService (XML)</option>
                      <option value="POSTGRESQL">Database Native Connection</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">عقد المصادقة (Auth Contract):</label>
                    <select
                      value={connectorAuthType}
                      onChange={e => setConnectorAuthType(e.target.value as any)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-purple-300 font-bold focus:outline-none focus:border-purple-500"
                    >
                      <option value="OAUTH2">OAuth 2.0 Client Credentials</option>
                      <option value="API_KEY">API Key Header Token</option>
                      <option value="CERTIFICATE">Mutual TLS / Certificate</option>
                      <option value="MANAGED">Zoon Managed Credential Broker</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">عنوان نقطة اختبار الساندبوكس (Sandbox Endpoint Test URL):</label>
                  <Input
                    value={devEndpoint}
                    onChange={e => setDevEndpoint(e.target.value)}
                    className="bg-slate-900 border-slate-800 text-purple-300 font-mono text-xs font-bold"
                  />
                </div>
              </div>
            )}
          </CardContent>
          <CardFooter className="border-t border-slate-800 justify-between">
            <Button variant="outline" onClick={() => setCurrentStep(1)} className="border-slate-700 text-slate-300">
              <FiArrowLeft className="ml-2" /> العودة
            </Button>
            <Button onClick={() => setCurrentStep(3)} className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold">
              متابعة لطلب اعتماد المنظمة <FiArrowRight className="mr-2" />
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* ── STEP 3: Request Organization Approval (Formal WAITING_APPROVAL State) ── */}
      {currentStep === 3 && (
        <Card className="bg-slate-900 border-slate-800 text-slate-100 shadow-xl">
          <CardHeader className="border-b border-slate-800">
            <div className="flex justify-between items-center">
              <div>
                <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 mb-2">Step 3 of 4</Badge>
                <CardTitle className="text-xl font-black text-white">🔐 Request Organization Approval</CardTitle>
                <CardDescription className="text-slate-400 text-xs">
                  إرسال طلب الاعتماد لمسؤول المنظمة (Organization Admin) للتصريح بنطاق الربط.
                </CardDescription>
              </div>
              <span className="text-4xl">📜</span>
            </div>
          </CardHeader>
          <CardContent className="space-y-5 pt-6">

            {approvalStatus === 'NOT_SUBMITTED' ? (
              /* Request Form View */
              <>
                <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-4 text-xs">
                  <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                    <span className="text-slate-400 font-bold">الكيان المؤسسي المالك:</span>
                    <span className="text-white font-black text-sm">{orgName}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                    <span className="text-slate-400 font-bold">النظام المراد ربطه (Selected System):</span>
                    <span className="text-indigo-300 font-mono font-bold">{systemName}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                    <span className="text-slate-400 font-bold">النطاق المطلوب (Requested Scope):</span>
                    <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-bold">READ_ONLY Access</Badge>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">سبب ومبرر الطلب (Request Reason):</label>
                    <textarea
                      value={requestReason}
                      onChange={e => setRequestReason(e.target.value)}
                      rows={3}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-3">
                  <FiShield className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-extrabold text-white block">دستور Zoon OS للتفويض:</span>
                    المطور لا يملك سلطة إتاحة البيانات أو اعتماد الاتصالات بنفسه. الموافقة تصدر حصرياً من مشرف المنظمة عبر BD-CONNECT.
                  </div>
                </div>
              </>
            ) : (
              /* WAITING_APPROVAL Status Card View */
              <div className="space-y-4">
                {/* Prominent Action Bar for Skipping / Waiting Options */}
                <div className="p-4 rounded-2xl bg-gradient-to-r from-purple-950/80 via-slate-900 to-indigo-950/80 border border-purple-500/40 shadow-xl space-y-3">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <FiZap className="text-amber-400 text-lg animate-bounce" />
                      <span className="text-xs font-black text-white">⚡ خيارات التخطي المباشر أو الانتظار في الخلفية (Skip or Continue Options)</span>
                    </div>
                    <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/30 text-[10px]">جاهزية الربط</Badge>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <Button
                      onClick={handleSimulateApproval}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs py-3 rounded-xl shadow-lg shadow-emerald-950/50 gap-2"
                    >
                      <FiCheckCircle className="text-base" /> 🚀 تخطي الانتظار والذهاب لجاهزية الربط (Connection Ready)
                    </Button>
                    <Button
                      onClick={() => {
                        toast.info('تم حفظ الطلب في الخلفية، يمكنك إكمال باقي العمل من مساحة العمل ⏳');
                        if (onCancel) onCancel();
                        else if (onCompleteIntegration) handleFinishIntegration();
                      }}
                      variant="outline"
                      className="border-indigo-500/50 text-indigo-200 hover:bg-indigo-950 font-bold text-xs py-3 rounded-xl gap-2"
                    >
                      <FiClock className="text-base text-indigo-400" /> ⏳ الانتظار في الخلفية والمتابعة إلى مساحة العمل
                    </Button>
                  </div>
                </div>

                {/* Main Status Card */}
                <div className="p-6 rounded-2xl bg-amber-950/30 border border-amber-500/40 space-y-4">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <div className="flex items-center gap-3">
                      <span className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30 animate-pulse">
                        <FiClock className="w-6 h-6" />
                      </span>
                      <div>
                        <h3 className="text-lg font-black text-white">⏳ Integration Request Submitted</h3>
                        <p className="text-xs text-amber-200">الطلب قيد الانتظار لمراجعة مسؤول المنظمة (Organization Admin)</p>
                      </div>
                    </div>
                    <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-xs font-mono font-bold px-3 py-1 animate-pulse">
                      WAITING_APPROVAL
                    </Badge>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2">
                    <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800">
                      <span className="text-slate-400 font-bold block">رقم الطلب (Request ID):</span>
                      <span className="text-indigo-300 font-mono font-black text-sm">{approvalRequestId}</span>
                    </div>
                    <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800">
                      <span className="text-slate-400 font-bold block">المنظمة المستهدفة:</span>
                      <span className="text-white font-bold">{orgName}</span>
                    </div>
                    <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800">
                      <span className="text-slate-400 font-bold block">النظام المراد ربطه:</span>
                      <span className="text-purple-300 font-mono font-bold">{systemName}</span>
                    </div>
                    <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800">
                      <span className="text-slate-400 font-bold block">جهة المراجعة المطلوبة:</span>
                      <span className="text-emerald-300 font-bold">Organization Admin / Connection Owner</span>
                    </div>
                  </div>
                </div>

                {/* Live Auto-update Strip */}
                <div className="flex items-center gap-3 p-3.5 rounded-xl bg-indigo-950/40 border border-indigo-500/30">
                  <span className="flex gap-1 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                  </span>
                  <span className="text-[11px] text-indigo-300 font-bold">
                    هذه الصفحة تُحدَّث تلقائياً — بمجرد موافقة مسؤول المنظمة ستنتقل إلى Step 4 فوراً دون الحاجة للتحديث.
                  </span>
                </div>

                {/* /connect Guidance */}
                <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                  <p className="text-xs font-bold text-white">📋 ماذا يجب فعله الآن؟</p>
                  <ol className="text-[11px] text-slate-300 space-y-1.5 list-none">
                    <li className="flex items-start gap-2">
                      <span className="text-indigo-400 font-black shrink-0">1.</span>
                      انتقل إلى صفحة <code className="font-mono text-indigo-300 bg-indigo-950/60 px-1.5 py-0.5 rounded-md">/connect</code> (Customer Connection Studio)
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-indigo-400 font-black shrink-0">2.</span>
                      ابحث عن الطلب رقم <code className="font-mono text-amber-300 bg-amber-950/40 px-1.5 py-0.5 rounded-md">{approvalRequestId}</code> في بريد وارد مسؤول الاتصال
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-indigo-400 font-black shrink-0">3.</span>
                      اضغط على <span className="text-emerald-400 font-bold">"إقرار وتفويض الاتصال (Approve) 🚀"</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-400 font-black shrink-0">✓</span>
                      ستنتقل هذه الشاشة تلقائياً إلى Step 4 عند صدور الموافقة
                    </li>
                  </ol>
                </div>
              </div>
            )}

          </CardContent>
          <CardFooter className="border-t border-slate-800 justify-between flex-wrap gap-3">
            <Button variant="outline" onClick={() => setCurrentStep(2)} className="border-slate-700 text-slate-300">
              <FiArrowLeft className="ml-2" /> العودة
            </Button>
            {approvalStatus === 'WAITING_APPROVAL' ? (
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  variant="outline"
                  onClick={() => {
                    toast.info('الطلب قيد الانتظار في الخلفية ⏳');
                    if (onCancel) onCancel();
                  }}
                  className="border-slate-700 text-indigo-300 hover:bg-indigo-950/50 text-xs font-bold gap-1.5"
                >
                  <FiClock /> الانتظار في الخلفية والمتابعة
                </Button>
                <Button
                  onClick={handleSimulateApproval}
                  className="bg-purple-600 hover:bg-purple-500 text-white font-black text-xs gap-2 shadow-lg shadow-purple-950/60 rounded-xl px-5"
                >
                  🚀 تخطي للربط (Connection Ready) ←
                </Button>
              </div>
            ) : approvalStatus === 'NOT_SUBMITTED' ? (
              <Button
                onClick={handleSendApprovalRequest}
                disabled={isSendingRequest}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold"
              >
                {isSendingRequest ? 'جاري إرسال الطلب لمشرف المنظمة...' : 'إرسال طلب الاعتماد للمنظمة (Request Approval) ←'}
              </Button>
            ) : null}
          </CardFooter>
        </Card>
      )}

      {/* ── STEP 4: Connection Ready ─────────────────────────────────────── */}
      {currentStep === 4 && (
        <Card className="bg-slate-900 border-slate-800 text-slate-100 shadow-xl">
          <CardHeader className="border-b border-slate-800">
            <div className="flex justify-between items-center">
              <div>
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 mb-2">Step 4 of 4</Badge>
                <CardTitle className="text-xl font-black text-white">🎉 Integration Approved & Connection Ready!</CardTitle>
                <CardDescription className="text-slate-400 text-xs">
                  تم اعتماد الاتصال من مشرف المنظمة وتوثيق حدود الربط لدى Zoon Core.
                </CardDescription>
              </div>
              <span className="text-4xl">✅</span>
            </div>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <div className="p-6 rounded-2xl bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 border border-emerald-500/40 text-center space-y-3">
              <div className="w-14 h-14 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto border border-emerald-500/30">
                <FiUserCheck className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-black text-white">Organization Approval Granted</h3>
              <p className="text-xs text-emerald-200 max-w-lg mx-auto">
                تم اعتماد الربط للنظام المختار <code className="font-mono text-emerald-300 font-bold">{systemName}</code> بنطاق <code className="font-mono text-emerald-300 font-bold">{requestedScope}</code> لمنظمة <code className="font-mono text-emerald-300 font-bold">{orgName}</code>.
              </p>
              {approvalRequestId && (
                <div className="text-[11px] text-emerald-300/80 font-mono">
                  Approval Record: {approvalRequestId} | Approved By: {approvedBy} {approvedAt ? `| At: ${approvedAt}` : ''}
                </div>
              )}
            </div>

            <div className="p-5 rounded-2xl bg-purple-950/30 border border-purple-500/30 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FiZap className="text-purple-400 text-xl animate-pulse" />
                  <h4 className="text-sm font-black text-white">الخطوة القادمة: متطلب الأعمال وبناء القدرات (Business Capability Setup)</h4>
                </div>
                <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/30 text-[10px]">CG-1042</Badge>
              </div>
              <p className="text-xs text-purple-200 leading-relaxed">
                الآن وبعد جاهزية الاتصال المصرح به، يمكنك اختيار الانتقال لبناء أول قدرة عبر المعالج التفصيلي أو إدراج قدرة اختُبرت سابقاً من مكتبة المطور.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <Button
                  onClick={handleFinishIntegration}
                  className="bg-purple-600 hover:bg-purple-500 text-white font-black text-xs py-3.5 rounded-xl shadow-xl shadow-purple-950/60 flex items-center justify-center gap-2"
                >
                  🚀 بناء قدرة عبر Wizard B (CG-1042) →
                </Button>
                <Button
                  onClick={() => {
                    toast.success('تم اختيار إدراج قدرة من مكتبة المطور! جاري تحميل الكيانات الموثقة 📦');
                    handleFinishIntegration();
                  }}
                  variant="outline"
                  className="border-indigo-500/50 text-indigo-300 hover:bg-indigo-950 font-bold text-xs py-3.5 rounded-xl flex items-center justify-center gap-2"
                >
                  📦 إدراج قدرة مختبرة سابقة من المكتبة
                </Button>
              </div>
            </div>
          </CardContent>
          <CardFooter className="border-t border-slate-800 justify-between">
            <span className="text-xs text-slate-500">تم توثيق الاتصال بنجاح في سجل Zoon Core Governance</span>
            {onCancel && (
              <Button variant="ghost" onClick={onCancel} className="text-slate-400 hover:text-white">
                إغلاق والعودة للوحة التحكم
              </Button>
            )}
          </CardFooter>
        </Card>
      )}
    </div>
  );
};

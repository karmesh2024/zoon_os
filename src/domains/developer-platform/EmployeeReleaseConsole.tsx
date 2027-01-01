'use client';

import React, { useCallback, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  GitBranch,
  Layers,
  Loader2,
  Lock,
  Package,
  PackageCheck,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import { fetchWithZoonSession } from '@/lib/auth/fetch-with-zoon-session';
import { COMPONENT_TYPES, type ComponentType, type ExecutionMode } from '@/core/component-registry';
import type {
  EmployeeComponentBinding,
  EmployeeReleaseVerificationEvidence,
} from '@/core/employee-release';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

type ConsoleUiState =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'empty'
  | 'permission_denied'
  | 'unavailable'
  | 'error';

interface PublishedComponentOption {
  releaseId: string;
  organizationId: string;
  componentType: ComponentType;
  componentKey: string;
  version: string;
  legalPayloadDigest: string;
  visibility: string;
  publisherKey: string;
  displayName: string;
  description: string;
  declaredCapabilities: string[];
  requiredCapabilities: string[];
}

interface PackageSummary {
  packageId: string;
  organizationId: string;
  employeeKey: string;
  version: string;
  previousPackageId: string | null;
  previousPackageVersion: string | null;
  publisherKey: string;
  publisherDisplayName: string | null;
  employeeDisplayName: string;
  employeeRoleTitle: string;
  employeeResponsibilitySummary: string;
  operatingScope: string;
  lifecycleState: 'DRAFT' | 'VERIFIED' | 'ISSUED';
  packageDigest: string | null;
  dependencyClosureDigest: string | null;
  bindingCount: number;
  verifiedAt: string | null;
  issuedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface PackageTransition {
  transitionId: string;
  previousState: 'DRAFT' | 'VERIFIED' | 'ISSUED' | null;
  nextState: 'DRAFT' | 'VERIFIED' | 'ISSUED';
  actorUserId: string;
  occurredAt: string;
  reason: string | null;
}

interface PackageDetail extends PackageSummary {
  payloadFormat: string;
  componentBindings: EmployeeComponentBinding[];
  compatibility: {
    minRegistryPayloadFormat: 'ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2';
    requiredExecutionModes: ExecutionMode[];
    requiredCapabilities: string[];
    notes?: string;
  };
  verificationEvidence: EmployeeReleaseVerificationEvidence | null;
  integrityCheck:
    | { status: 'VALID'; recomputedDigest: string }
    | { status: 'TAMPERED'; expectedDigest: string; recomputedDigest: string }
    | { status: 'INVALID_PAYLOAD'; message: string }
    | null;
  transitions: PackageTransition[];
}

interface ValidationIssue {
  path: string;
  message: string;
}

interface DraftBindingRow {
  localId: string;
  slotKey: string;
  roleInEmployee: string;
  component: PublishedComponentOption;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function makeIdempotencyKey(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
  return `${prefix}:${rand}`.slice(0, 128);
}

function shortDigest(digest: string | null | undefined): string {
  if (!digest) return '—';
  return `${digest.slice(0, 12)}…${digest.slice(-8)}`;
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function statusBadge(state: 'DRAFT' | 'VERIFIED' | 'ISSUED') {
  if (state === 'ISSUED') {
    return (
      <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40">
        حزمة مُصدَرة (ISSUED)
      </Badge>
    );
  }
  if (state === 'VERIFIED') {
    return (
      <Badge className="bg-sky-500/20 text-sky-300 border-sky-500/40">
        حزمة جاهزة ومُتحقَّق منها (VERIFIED)
      </Badge>
    );
  }
  return (
    <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40">
      مسودة (DRAFT)
    </Badge>
  );
}

function componentTypeLabel(type: ComponentType): string {
  switch (type) {
    case 'Agent':
      return 'وكيل (Agent)';
    case 'Tool':
      return 'أداة (Tool)';
    case 'Skill':
      return 'مهارة (Skill)';
    case 'Workflow':
      return 'سير عمل (Workflow)';
    case 'Swarm':
      return 'سرب (Swarm)';
  }
}

function classifyHttpStatus(status: number): ConsoleUiState {
  if (status === 401 || status === 403) return 'permission_denied';
  if (status === 503) return 'unavailable';
  return 'error';
}

export function EmployeeReleaseConsole() {
  const [activeTab, setActiveTab] = useState<'builder' | 'releases'>('builder');
  const [organizationIdInput, setOrganizationIdInput] = useState('');
  const [activeOrganizationId, setActiveOrganizationId] = useState<string | null>(null);
  const [orgInputError, setOrgInputError] = useState<string | null>(null);

  const [componentsState, setComponentsState] = useState<ConsoleUiState>('idle');
  const [componentsMessage, setComponentsMessage] = useState<string | null>(null);
  const [publishedComponents, setPublishedComponents] = useState<PublishedComponentOption[]>([]);

  const [packagesState, setPackagesState] = useState<ConsoleUiState>('idle');
  const [packagesMessage, setPackagesMessage] = useState<string | null>(null);
  const [packages, setPackages] = useState<PackageSummary[]>([]);

  const [selectedPackageId, setSelectedPackageId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<PackageDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Builder form state (strictly empty defaults, no mock or demo data)
  const [employeeKey, setEmployeeKey] = useState('');
  const [version, setVersion] = useState('1.0.0');
  const [publisherKey, setPublisherKey] = useState('');
  const [publisherDisplayName, setPublisherDisplayName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [responsibilitySummary, setResponsibilitySummary] = useState('');
  const [operatingScope, setOperatingScope] = useState('');
  const [compatibilityNotes, setCompatibilityNotes] = useState('');
  const [executionModes, setExecutionModes] = useState<ExecutionMode[]>(['SANDBOX']);
  const [previousPackageId, setPreviousPackageId] = useState<string | null>(null);
  const [previousPackageVersion, setPreviousPackageVersion] = useState<string | null>(null);
  const [bindings, setBindings] = useState<DraftBindingRow[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [validationIssues, setValidationIssues] = useState<ValidationIssue[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [lastVerificationEvidence, setLastVerificationEvidence] =
    useState<EmployeeReleaseVerificationEvidence | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [issuing, setIssuing] = useState(false);

  const groupedComponents = useMemo(() => {
    const groups = new Map<ComponentType, PublishedComponentOption[]>();
    for (const type of COMPONENT_TYPES) {
      groups.set(type, []);
    }
    for (const comp of publishedComponents) {
      const bucket = groups.get(comp.componentType);
      if (bucket) {
        bucket.push(comp);
      }
    }
    return groups;
  }, [publishedComponents]);

  const loadWorkspaceData = useCallback(async (orgId: string) => {
    setComponentsState('loading');
    setPackagesState('loading');
    setComponentsMessage(null);
    setPackagesMessage(null);

    try {
      const [compRes, pkgRes] = await Promise.all([
        fetchWithZoonSession(
          `/api/developer/published-components?organizationId=${encodeURIComponent(orgId)}`,
          { method: 'GET', cache: 'no-store' }
        ),
        fetchWithZoonSession(
          `/api/developer/employee-packages?organizationId=${encodeURIComponent(orgId)}`,
          { method: 'GET', cache: 'no-store' }
        ),
      ]);

      if (!compRes.ok) {
        const errBody = await compRes.json().catch(() => ({}));
        setPublishedComponents([]);
        setComponentsState(classifyHttpStatus(compRes.status));
        setComponentsMessage(
          typeof errBody?.code === 'string'
            ? `تعذّر تحميل المكونات المنشورة (${errBody.code}).`
            : 'تعذّر تحميل المكونات المنشورة من سجل المكونات.'
        );
      } else {
        const data = (await compRes.json()) as {
          components?: PublishedComponentOption[];
        };
        const items = Array.isArray(data.components) ? data.components : [];
        setPublishedComponents(items);
        setComponentsState(items.length === 0 ? 'empty' : 'ready');
      }

      if (!pkgRes.ok) {
        const errBody = await pkgRes.json().catch(() => ({}));
        setPackages([]);
        setPackagesState(classifyHttpStatus(pkgRes.status));
        setPackagesMessage(
          typeof errBody?.code === 'string'
            ? `تعذّر تحميل حزم الموظفين (${errBody.code}).`
            : 'تعذّر تحميل حزم الموظفين من قاعدة البيانات.'
        );
      } else {
        const data = (await pkgRes.json()) as { packages?: PackageSummary[] };
        const items = Array.isArray(data.packages) ? data.packages : [];
        setPackages(items);
        setPackagesState(items.length === 0 ? 'empty' : 'ready');
      }
    } catch {
      setComponentsState('unavailable');
      setPackagesState('unavailable');
      setComponentsMessage('خدمة سجل المكونات غير متاحة حاليًا.');
      setPackagesMessage('خدمة حزم الموظفين غير متاحة حاليًا.');
    }
  }, []);

  const loadPackageDetail = useCallback(
    async (orgId: string, packageId: string) => {
      setDetailLoading(true);
      setActionError(null);
      try {
        const res = await fetchWithZoonSession(
          `/api/developer/employee-packages/${encodeURIComponent(packageId)}?organizationId=${encodeURIComponent(orgId)}`,
          { method: 'GET', cache: 'no-store' }
        );
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          setSelectedDetail(null);
          setActionError(
            res.status === 401 || res.status === 403
              ? 'ليس لديك صلاحية لقراءة تفاصيل هذه الحزمة.'
              : res.status === 503
                ? 'خدمة سجل الحزم غير متاحة حاليًا.'
                : `تعذّر تحميل تفاصيل الحزمة (${errBody?.code ?? res.status}).`
          );
          return;
        }
        const data = (await res.json()) as { package: PackageDetail };
        setSelectedDetail(data.package);
        setLastVerificationEvidence(data.package.verificationEvidence ?? null);
      } catch {
        setSelectedDetail(null);
        setActionError('حدث خطأ أثناء الاتصال بخادم تفاصيل الحزمة.');
      } finally {
        setDetailLoading(false);
      }
    },
    []
  );

  const handleSelectPackage = (packageId: string) => {
    setSelectedPackageId(packageId);
    if (activeOrganizationId) {
      void loadPackageDetail(activeOrganizationId, packageId);
    }
  };

  const handleConnectOrganization = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = organizationIdInput.trim();
    if (!UUID_REGEX.test(trimmed)) {
      setOrgInputError('أدخل معرّف مؤسسة (UUID) صالح للمتابعة.');
      return;
    }
    setOrgInputError(null);
    setSelectedPackageId(null);
    setSelectedDetail(null);
    setActionError(null);
    setActionSuccess(null);
    setValidationIssues([]);
    setActiveOrganizationId(trimmed);
    void loadWorkspaceData(trimmed);
  };

  const toggleExecutionMode = (mode: ExecutionMode) => {
    setExecutionModes((prev) =>
      prev.includes(mode) ? prev.filter((m) => m !== mode) : [...prev, mode]
    );
  };

  const handleAddComponentBinding = (comp: PublishedComponentOption) => {
    const alreadyAdded = bindings.some(
      (b) =>
        b.component.organizationId === comp.organizationId &&
        b.component.componentType === comp.componentType &&
        b.component.componentKey === comp.componentKey &&
        b.component.version === comp.version &&
        b.component.legalPayloadDigest === comp.legalPayloadDigest
    );
    if (alreadyAdded) return;

    const normalizedSlot = comp.componentKey
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);

    setBindings((prev) => [
      ...prev,
      {
        localId: `${comp.releaseId}-${prev.length}`,
        slotKey: normalizedSlot.length >= 2 ? normalizedSlot : `slot-${prev.length + 1}`,
        roleInEmployee: comp.displayName || comp.componentKey,
        component: comp,
      },
    ]);
  };

  const handleUpdateBinding = (
    localId: string,
    field: 'slotKey' | 'roleInEmployee',
    value: string
  ) => {
    setBindings((prev) =>
      prev.map((row) => (row.localId === localId ? { ...row, [field]: value } : row))
    );
  };

  const handleRemoveBinding = (localId: string) => {
    setBindings((prev) => prev.filter((row) => row.localId !== localId));
  };

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrganizationId) {
      setOrgInputError('اربط معرّف المؤسسة أولًا قبل إنشاء مسودة الحزمة.');
      return;
    }

    const clientIssues: ValidationIssue[] = [];
    if (employeeKey.trim().length < 2) {
      clientIssues.push({ path: 'employeeKey', message: 'أدخل معرّفًا برمجيًا صالحًا للموظف (employeeKey).' });
    }
    if (publisherKey.trim().length < 2) {
      clientIssues.push({ path: 'publisherKey', message: 'أدخل معرّف الناشر (publisherKey).' });
    }
    if (displayName.trim().length < 2) {
      clientIssues.push({ path: 'employeeProfile.displayName', message: 'أدخل الاسم الظاهر للموظف.' });
    }
    if (roleTitle.trim().length < 2) {
      clientIssues.push({ path: 'employeeProfile.roleTitle', message: 'أدخل المسمى الوظيفي للموظف.' });
    }
    if (responsibilitySummary.trim().length < 10) {
      clientIssues.push({ path: 'employeeProfile.responsibilitySummary', message: 'أدخل ملخص المسؤوليات (10 أحرف على الأقل).' });
    }
    if (operatingScope.trim().length < 5) {
      clientIssues.push({ path: 'employeeProfile.operatingScope', message: 'أدخل نطاق التشغيل (5 أحرف على الأقل).' });
    }
    if (executionModes.length === 0) {
      clientIssues.push({ path: 'compatibility.requiredExecutionModes', message: 'اختر وضع تشغيل واحدًا على الأقل.' });
    }
    if (bindings.length === 0) {
      clientIssues.push({ path: 'componentBindings', message: 'اربط مكونًا منشورًا ومثبّت البصمة واحدًا على الأقل.' });
    }

    if (clientIssues.length > 0) {
      setValidationIssues(clientIssues);
      setActionError(null);
      setActionSuccess(null);
      return;
    }

    setSubmitting(true);
    setValidationIssues([]);
    setActionError(null);
    setActionSuccess(null);

    const requiredCapabilities = Array.from(
      new Set(bindings.flatMap((b) => b.component.requiredCapabilities))
    );

    const payload = {
      organizationId: activeOrganizationId,
      employeeKey: employeeKey.trim(),
      version: version.trim(),
      publisherKey: publisherKey.trim(),
      ...(publisherDisplayName.trim()
        ? { publisherDisplayName: publisherDisplayName.trim() }
        : {}),
      ...(previousPackageId && previousPackageVersion
        ? { previousPackageId, previousPackageVersion }
        : {}),
      employeeProfile: {
        displayName: displayName.trim(),
        roleTitle: roleTitle.trim(),
        responsibilitySummary: responsibilitySummary.trim(),
        operatingScope: operatingScope.trim(),
      },
      componentBindings: bindings.map((b) => ({
        slotKey: b.slotKey.trim(),
        roleInEmployee: b.roleInEmployee.trim(),
        componentRef: {
          organizationId: b.component.organizationId,
          componentType: b.component.componentType,
          componentKey: b.component.componentKey,
          version: b.component.version,
          digest: b.component.legalPayloadDigest,
        },
      })),
      compatibility: {
        minRegistryPayloadFormat: 'ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2' as const,
        requiredExecutionModes: executionModes,
        requiredCapabilities,
        ...(compatibilityNotes.trim() ? { notes: compatibilityNotes.trim() } : {}),
      },
    };

    try {
      const res = await fetchWithZoonSession('/api/developer/employee-packages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': makeIdempotencyKey('emp-draft'),
        },
        body: JSON.stringify(payload),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 400 && Array.isArray(body?.issues)) {
          setValidationIssues(body.issues);
        } else if (res.status === 401 || res.status === 403) {
          setActionError('ليس لديك صلاحية إنشاء مسودات حزم الموظفين في هذه المؤسسة.');
        } else if (res.status === 503) {
          setActionError('قاعدة بيانات سجل الحزم غير متاحة حاليًا.');
        } else {
          setActionError(
            typeof body?.message === 'string'
              ? body.message
              : `تعذّر إنشاء المسودة (${body?.code ?? res.status}).`
          );
        }
        return;
      }

      const created = body.package as PackageDetail;
      setActionSuccess(`تم إنشاء مسودة الحزمة ${created.employeeKey}@${created.version} بنجاح.`);
      setSelectedPackageId(created.packageId);
      setSelectedDetail(created);
      setLastVerificationEvidence(null);
      setActiveTab('releases');
      await loadWorkspaceData(activeOrganizationId);
    } catch {
      setActionError('تعذّر إرسال طلب إنشاء المسودة إلى الخادم.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPackage = async () => {
    if (!activeOrganizationId || !selectedDetail) return;
    setVerifying(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await fetchWithZoonSession(
        `/api/developer/employee-packages/${encodeURIComponent(selectedDetail.packageId)}/verify`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'idempotency-key': makeIdempotencyKey('emp-verify'),
          },
          body: JSON.stringify({ organizationId: activeOrganizationId }),
        }
      );

      const body = await res.json().catch(() => ({}));
      if (body?.evidence) {
        setLastVerificationEvidence(body.evidence as EmployeeReleaseVerificationEvidence);
      }

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setActionError('ليس لديك صلاحية التحقق من هذه الحزمة.');
        } else if (res.status === 503) {
          setActionError('خدمة التحقق أو سجل المكونات غير متاحة حاليًا.');
        } else {
          setActionError(
            typeof body?.message === 'string'
              ? body.message
              : `فشل التحقق من الحزمة (${body?.code ?? res.status}).`
          );
        }
        return;
      }

      const updated = body.package as PackageDetail;
      setSelectedDetail(updated);
      setActionSuccess('تم التحقق من الحزمة وتثبيت البصمة وإغلاق الاعتماديات بنجاح. الحزمة جاهزة للإصدار.');
      await loadWorkspaceData(activeOrganizationId);
    } catch {
      setActionError('تعذّر الاتصال بخادم التحقق من الحزمة.');
    } finally {
      setVerifying(false);
    }
  };

  const handleIssuePackage = async () => {
    if (!activeOrganizationId || !selectedDetail || !selectedDetail.packageDigest) return;
    setIssuing(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await fetchWithZoonSession(
        `/api/developer/employee-packages/${encodeURIComponent(selectedDetail.packageId)}/issue`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'idempotency-key': makeIdempotencyKey('emp-issue'),
          },
          body: JSON.stringify({
            organizationId: activeOrganizationId,
            expectedPackageDigest: selectedDetail.packageDigest,
            reason: 'إصدار رسمي من لوحة المطور بعد اكتمال التحقق',
          }),
        }
      );

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setActionError('ليس لديك صلاحية إصدار هذه الحزمة.');
        } else if (res.status === 503) {
          setActionError('خدمة إصدار الحزم غير متاحة حاليًا.');
        } else {
          setActionError(
            typeof body?.message === 'string'
              ? body.message
              : `تعذّر إصدار الحزمة (${body?.code ?? res.status}).`
          );
        }
        return;
      }

      const issued = body.package as PackageDetail;
      setSelectedDetail(issued);
      setActionSuccess(`تم إصدار الحزمة ${issued.employeeKey}@${issued.version} رسميًا وأصبحت غير قابلة للتعديل.`);
      await loadWorkspaceData(activeOrganizationId);
    } catch {
      setActionError('تعذّر الاتصال بخادم إصدار الحزمة.');
    } finally {
      setIssuing(false);
    }
  };

  const handleStartNewVersionFromSelected = () => {
    if (!selectedDetail) return;
    setEmployeeKey(selectedDetail.employeeKey);
    setVersion('');
    setPublisherKey(selectedDetail.publisherKey);
    setPublisherDisplayName(selectedDetail.publisherDisplayName ?? '');
    setDisplayName(selectedDetail.employeeDisplayName);
    setRoleTitle(selectedDetail.employeeRoleTitle);
    setResponsibilitySummary(selectedDetail.employeeResponsibilitySummary);
    setOperatingScope(selectedDetail.operatingScope);
    setExecutionModes([...selectedDetail.compatibility.requiredExecutionModes]);
    setCompatibilityNotes(selectedDetail.compatibility.notes ?? '');
    setPreviousPackageId(selectedDetail.packageId);
    setPreviousPackageVersion(selectedDetail.version);
    setValidationIssues([]);
    setActionError(null);
    setActionSuccess(
      `تم تجهيز نسخة جديدة مرتبطة بالإصدار السابق ${selectedDetail.version}. أدخل رقم SemVer جديدًا وحدّث الارتباطات.`
    );
    setActiveTab('builder');
  };

  const clearLineage = () => {
    setPreviousPackageId(null);
    setPreviousPackageVersion(null);
  };

  return (
    <div dir="rtl" className="mx-auto max-w-7xl space-y-6 px-6 py-8 text-slate-100">
      <div className="flex flex-col gap-3 border-b border-slate-800 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium tracking-wider text-sky-400">
            <Package className="h-4 w-4" />
            <span>ZOON · DEVELOPER DOMAIN · EMPLOYEE RELEASE PACKAGE</span>
          </div>
          <h1 className="text-2xl font-bold text-white">
            حزم الموظف الرقمي (Employee Release Packages)
          </h1>
          <p className="text-sm text-slate-400">
            كيان مستقل مملوك لمجال المطوّر يجمع مكونات منشورة ومثبّتة البصمة دون أي بيانات تجريبية أو تخزين محلي.
          </p>
        </div>

        <form onSubmit={handleConnectOrganization} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <Label htmlFor="zoon-org-id" className="text-xs text-slate-300">
              معرّف مؤسسة المطوّر (Organization UUID)
            </Label>
            <Input
              id="zoon-org-id"
              dir="ltr"
              value={organizationIdInput}
              onChange={(e) => setOrganizationIdInput(e.target.value)}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              className="w-80 border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500"
            />
          </div>
          <Button type="submit" className="bg-sky-600 text-white hover:bg-sky-500">
            <RefreshCw className="ml-2 h-4 w-4" />
            تحميل السجل
          </Button>
        </form>
      </div>

      {orgInputError && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{orgInputError}</span>
        </div>
      )}

      {actionError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {actionSuccess && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {validationIssues.length > 0 && (
        <Card className="border-amber-500/40 bg-amber-950/30">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base text-amber-200">
              <AlertCircle className="h-4 w-4" />
              أخطاء التحقق قبل الحفظ ({validationIssues.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm text-amber-100">
            {validationIssues.map((issue, idx) => (
              <div key={`${issue.path}-${idx}`} className="flex gap-2">
                <code className="rounded bg-amber-900/60 px-1.5 py-0.5 text-xs" dir="ltr">
                  {issue.path}
                </code>
                <span>{issue.message}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v === 'releases' ? 'releases' : 'builder')}
        className="space-y-4"
      >
        <TabsList className="bg-slate-900 border border-slate-800">
          <TabsTrigger value="builder" className="data-[state=active]:bg-sky-600 data-[state=active]:text-white">
            <Wrench className="ml-2 h-4 w-4" />
            مُنشئ الموظف الرقمي (Employee Builder)
          </TabsTrigger>
          <TabsTrigger value="releases" className="data-[state=active]:bg-sky-600 data-[state=active]:text-white">
            <PackageCheck className="ml-2 h-4 w-4" />
            إصدارات الحزم والتحقق (Employee Release)
          </TabsTrigger>
        </TabsList>

        {/* ===================== TAB 1: BUILDER ===================== */}
        <TabsContent value="builder" className="space-y-6">
          {previousPackageId && previousPackageVersion && (
            <div className="flex items-center justify-between rounded-lg border border-sky-500/40 bg-sky-500/10 px-4 py-3 text-sm text-sky-200">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 shrink-0" />
                <span>
                  إنشاء إصدار جديد مرتبط بالسلسلة السابقة:{' '}
                  <code dir="ltr" className="font-mono text-xs">
                    {previousPackageId} (v{previousPackageVersion})
                  </code>
                </span>
              </div>
              <Button variant="ghost" size="sm" onClick={clearLineage} className="text-sky-200 hover:text-white">
                إلغاء الربط
              </Button>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left column: Published Components Catalog */}
            <Card className="border-slate-800 bg-slate-900/70 lg:col-span-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg text-white">
                  <Layers className="h-5 w-5 text-sky-400" />
                  المكونات المنشورة المثبّتة
                </CardTitle>
                <CardDescription className="text-slate-400">
                  يُسمح بربط المكونات في حالة PUBLISHED فقط مع تثبيت الإصدار وبصمة SHA-256.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {componentsState === 'idle' && (
                  <div className="rounded-lg border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
                    أدخل معرّف المؤسسة واضغط «تحميل السجل» لجلب المكونات المنشورة الحقيقية.
                  </div>
                )}

                {componentsState === 'loading' && (
                  <div className="flex items-center justify-center gap-2 p-8 text-sm text-slate-300">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>جاري تحميل المكونات المنشورة...</span>
                  </div>
                )}

                {componentsState === 'permission_denied' && (
                  <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
                    <div className="flex items-center gap-2 font-semibold">
                      <Lock className="h-4 w-4" />
                      <span>تم رفض الوصول (Permission Denied)</span>
                    </div>
                    <p className="mt-1 text-xs">{componentsMessage}</p>
                  </div>
                )}

                {(componentsState === 'unavailable' || componentsState === 'error') && (
                  <div className="rounded-lg border border-orange-500/40 bg-orange-500/10 p-4 text-sm text-orange-200">
                    <div className="flex items-center gap-2 font-semibold">
                      <ShieldAlert className="h-4 w-4" />
                      <span>سجل المكونات غير متاح (Registry Unavailable)</span>
                    </div>
                    <p className="mt-1 text-xs">{componentsMessage}</p>
                  </div>
                )}

                {componentsState === 'empty' && (
                  <div className="rounded-lg border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
                    لا توجد مكونات منشورة (PUBLISHED) متاحة حاليًا لهذه المؤسسة.
                  </div>
                )}

                {componentsState === 'ready' && (
                  <div className="space-y-4 max-h-[540px] overflow-y-auto pl-1">
                    {COMPONENT_TYPES.map((type) => {
                      const items = groupedComponents.get(type) ?? [];
                      if (items.length === 0) return null;
                      return (
                        <div key={type} className="space-y-2">
                          <div className="text-xs font-semibold text-slate-300">
                            {componentTypeLabel(type)} ({items.length})
                          </div>
                          {items.map((comp) => (
                            <div
                              key={comp.releaseId}
                              className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="text-sm font-medium text-white">
                                    {comp.displayName}
                                  </div>
                                  <div dir="ltr" className="text-xs text-slate-400 font-mono">
                                    {comp.componentKey}@{comp.version}
                                  </div>
                                </div>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleAddComponentBinding(comp)}
                                  className="border-sky-500/40 text-sky-300 hover:bg-sky-500/20"
                                >
                                  <Plus className="ml-1 h-3 w-3" />
                                  ربط
                                </Button>
                              </div>
                              <div dir="ltr" className="text-[11px] text-slate-500 font-mono">
                                SHA-256: {shortDigest(comp.legalPayloadDigest)}
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Right column: Employee Package Draft Form */}
            <Card className="border-slate-800 bg-slate-900/70 lg:col-span-7">
              <CardHeader>
                <CardTitle className="text-lg text-white">
                  تكوين مسودة حزمة الموظف الرقمي
                </CardTitle>
                <CardDescription className="text-slate-400">
                  عرّف هوية الموظف والملف الوظيفي والتوافق وارتباطات المكونات المثبّتة.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateDraft} className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="emp-key">المعرّف البرمجي للموظف (employeeKey)</Label>
                      <Input
                        id="emp-key"
                        dir="ltr"
                        value={employeeKey}
                        onChange={(e) => setEmployeeKey(e.target.value)}
                        placeholder="support-analyst"
                        className="border-slate-700 bg-slate-950 text-slate-100"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="emp-version">الإصدار (SemVer)</Label>
                      <Input
                        id="emp-version"
                        dir="ltr"
                        value={version}
                        onChange={(e) => setVersion(e.target.value)}
                        placeholder="1.0.0"
                        className="border-slate-700 bg-slate-950 text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="pub-key">معرّف الناشر (publisherKey)</Label>
                      <Input
                        id="pub-key"
                        dir="ltr"
                        value={publisherKey}
                        onChange={(e) => setPublisherKey(e.target.value)}
                        placeholder="zoon-developer"
                        className="border-slate-700 bg-slate-950 text-slate-100"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pub-name">الاسم الظاهر للناشر (اختياري)</Label>
                      <Input
                        id="pub-name"
                        value={publisherDisplayName}
                        onChange={(e) => setPublisherDisplayName(e.target.value)}
                        className="border-slate-700 bg-slate-950 text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="emp-display-name">الاسم الظاهر للموظف</Label>
                      <Input
                        id="emp-display-name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="border-slate-700 bg-slate-950 text-slate-100"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="emp-role">المسمى الوظيفي</Label>
                      <Input
                        id="emp-role"
                        value={roleTitle}
                        onChange={(e) => setRoleTitle(e.target.value)}
                        className="border-slate-700 bg-slate-950 text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="emp-resp">ملخص المسؤوليات</Label>
                    <Textarea
                      id="emp-resp"
                      rows={3}
                      value={responsibilitySummary}
                      onChange={(e) => setResponsibilitySummary(e.target.value)}
                      className="border-slate-700 bg-slate-950 text-slate-100"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="emp-scope">نطاق التشغيل</Label>
                    <Input
                      id="emp-scope"
                      value={operatingScope}
                      onChange={(e) => setOperatingScope(e.target.value)}
                      className="border-slate-700 bg-slate-950 text-slate-100"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>أوضاع التشغيل المتوافقة</Label>
                    <div className="flex flex-wrap gap-3">
                      {(['SANDBOX', 'PRODUCTION'] as ExecutionMode[]).map((mode) => {
                        const checked = executionModes.includes(mode);
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => toggleExecutionMode(mode)}
                            className={`rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                              checked
                                ? 'border-sky-500 bg-sky-500/20 text-sky-200'
                                : 'border-slate-700 bg-slate-950 text-slate-400'
                            }`}
                          >
                            {mode}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="compat-notes">ملاحظات التوافق (اختياري)</Label>
                    <Input
                      id="compat-notes"
                      value={compatibilityNotes}
                      onChange={(e) => setCompatibilityNotes(e.target.value)}
                      className="border-slate-700 bg-slate-950 text-slate-100"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>ارتباطات المكونات المختارة ({bindings.length})</Label>
                    {bindings.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
                        اختر مكونًا واحدًا على الأقل من قائمة المكونات المنشورة على الجانب.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {bindings.map((b) => (
                          <div
                            key={b.localId}
                            className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-mono text-sky-300" dir="ltr">
                                {b.component.componentType}: {b.component.componentKey}@{b.component.version} ({shortDigest(b.component.legalPayloadDigest)})
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => handleRemoveBinding(b.localId)}
                                className="h-7 px-2 text-red-400 hover:bg-red-500/10 hover:text-red-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2">
                              <Input
                                dir="ltr"
                                value={b.slotKey}
                                onChange={(e) => handleUpdateBinding(b.localId, 'slotKey', e.target.value)}
                                placeholder="slot-key"
                                className="h-8 border-slate-700 bg-slate-900 text-xs text-slate-100"
                              />
                              <Input
                                value={b.roleInEmployee}
                                onChange={(e) => handleUpdateBinding(b.localId, 'roleInEmployee', e.target.value)}
                                placeholder="دور المكون داخل الموظف"
                                className="h-8 border-slate-700 bg-slate-900 text-xs text-slate-100"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      disabled={submitting || !activeOrganizationId}
                      className="bg-sky-600 text-white hover:bg-sky-500"
                    >
                      {submitting && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                      إنشاء المسودة
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ===================== TAB 2: RELEASES ===================== */}
        <TabsContent value="releases" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="border-slate-800 bg-slate-900/70 lg:col-span-5">
              <CardHeader>
                <CardTitle className="text-lg text-white">سجل حزم الموظفين</CardTitle>
                <CardDescription className="text-slate-400">
                  الحزم المسجّلة فعليًا في قاعدة البيانات لهذه المؤسسة.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {packagesState === 'idle' && (
                  <div className="rounded-lg border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
                    اربط معرّف المؤسسة أولًا لعرض الحزم المسجّلة.
                  </div>
                )}

                {packagesState === 'loading' && (
                  <div className="flex items-center justify-center gap-2 p-8 text-sm text-slate-300">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>جاري تحميل الحزم...</span>
                  </div>
                )}

                {packagesState === 'permission_denied' && (
                  <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
                    <div className="flex items-center gap-2 font-semibold">
                      <Lock className="h-4 w-4" />
                      <span>تم رفض الوصول (Permission Denied)</span>
                    </div>
                    <p className="mt-1 text-xs">{packagesMessage}</p>
                  </div>
                )}

                {(packagesState === 'unavailable' || packagesState === 'error') && (
                  <div className="rounded-lg border border-orange-500/40 bg-orange-500/10 p-4 text-sm text-orange-200">
                    <div className="flex items-center gap-2 font-semibold">
                      <ShieldAlert className="h-4 w-4" />
                      <span>السجل غير متاح (Registry Unavailable)</span>
                    </div>
                    <p className="mt-1 text-xs">{packagesMessage}</p>
                  </div>
                )}

                {packagesState === 'empty' && (
                  <div className="rounded-lg border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
                    لا توجد حزم موظفين مسجّلة لهذه المؤسسة حتى الآن.
                  </div>
                )}

                {packagesState === 'ready' && (
                  <div className="space-y-2 max-h-[540px] overflow-y-auto pl-1">
                    {packages.map((pkg) => {
                      const active = selectedPackageId === pkg.packageId;
                      return (
                        <button
                          key={pkg.packageId}
                          type="button"
                          onClick={() => handleSelectPackage(pkg.packageId)}
                          className={`w-full rounded-lg border p-3 text-right transition ${
                            active
                              ? 'border-sky-500 bg-sky-500/10'
                              : 'border-slate-800 bg-slate-950/70 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">
                              {pkg.employeeDisplayName}
                            </span>
                            {statusBadge(pkg.lifecycleState)}
                          </div>
                          <div dir="ltr" className="mt-1 text-xs font-mono text-slate-400">
                            {pkg.employeeKey}@{pkg.version}
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                            <span>مكونات مربوطة: {pkg.bindingCount}</span>
                            <span dir="ltr" className="font-mono">
                              {shortDigest(pkg.packageDigest)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-800 bg-slate-900/70 lg:col-span-7">
              <CardHeader>
                <CardTitle className="text-lg text-white">تفاصيل الحزمة والتحقق والإصدار</CardTitle>
                <CardDescription className="text-slate-400">
                  فحص البصمة الحتمية وإغلاق الاعتماديات وأدلة التحقق وسجل الانتقالات.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {detailLoading && (
                  <div className="flex items-center justify-center gap-2 p-8 text-sm text-slate-300">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>جاري تحميل تفاصيل الحزمة...</span>
                  </div>
                )}

                {!detailLoading && !selectedDetail && (
                  <div className="rounded-lg border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
                    اختر حزمة من السجل لعرض تفاصيلها والتحقق منها أو إصدارها.
                  </div>
                )}

                {!detailLoading && selectedDetail && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                      <div>
                        <h3 className="text-xl font-bold text-white">
                          {selectedDetail.employeeDisplayName}
                        </h3>
                        <p className="text-sm text-slate-400">
                          {selectedDetail.employeeRoleTitle} ·{' '}
                          <span dir="ltr" className="font-mono text-xs">
                            {selectedDetail.employeeKey}@{selectedDetail.version}
                          </span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {statusBadge(selectedDetail.lifecycleState)}
                        {selectedDetail.integrityCheck && (
                          <Badge
                            className={
                              selectedDetail.integrityCheck.status === 'VALID'
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                : 'bg-red-500/20 text-red-300 border-red-500/40'
                            }
                          >
                            <ShieldCheck className="ml-1 h-3 w-3" />
                            سلامة المحتوى: {selectedDetail.integrityCheck.status}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 text-xs">
                      <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1">
                        <div className="text-slate-400">بصمة الحزمة (Package SHA-256)</div>
                        <div dir="ltr" className="font-mono text-slate-200 break-all">
                          {selectedDetail.packageDigest ?? 'لم تُثبَّت بعد (مسودة)'}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1">
                        <div className="text-slate-400">بصمة إغلاق الاعتماديات (Closure Digest)</div>
                        <div dir="ltr" className="font-mono text-slate-200 break-all">
                          {selectedDetail.dependencyClosureDigest ?? '—'}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {selectedDetail.lifecycleState === 'DRAFT' && (
                        <Button
                          type="button"
                          disabled={verifying}
                          onClick={handleVerifyPackage}
                          className="bg-sky-600 text-white hover:bg-sky-500"
                        >
                          {verifying && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                          تحقق من الحزمة
                        </Button>
                      )}
                      {selectedDetail.lifecycleState === 'VERIFIED' && (
                        <Button
                          type="button"
                          disabled={issuing || !selectedDetail.packageDigest}
                          onClick={handleIssuePackage}
                          className="bg-emerald-600 text-white hover:bg-emerald-500"
                        >
                          {issuing && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                          إصدار الحزمة
                        </Button>
                      )}
                      {selectedDetail.lifecycleState === 'ISSUED' && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleStartNewVersionFromSelected}
                          className="border-sky-500/40 text-sky-300 hover:bg-sky-500/20"
                        >
                          <GitBranch className="ml-2 h-4 w-4" />
                          إنشاء إصدار جديد
                        </Button>
                      )}
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-sm font-semibold text-white">
                        المكونات المثبّتة ({selectedDetail.componentBindings.length})
                      </h4>
                      <div className="space-y-2">
                        {selectedDetail.componentBindings.map((b) => (
                          <div
                            key={b.slotKey}
                            className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-sky-300" dir="ltr">
                                {b.slotKey}
                              </span>
                              <span className="text-slate-300">{b.roleInEmployee}</span>
                            </div>
                            <div dir="ltr" className="font-mono text-slate-400">
                              {b.componentRef.componentType}:{b.componentRef.componentKey}@{b.componentRef.version}
                            </div>
                            <div dir="ltr" className="font-mono text-slate-500 break-all">
                              {b.componentRef.digest}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {lastVerificationEvidence && (
                      <div className="space-y-2">
                        <h4 className="text-sm font-semibold text-white">
                          أدلة التحقق ({lastVerificationEvidence.overallStatus})
                        </h4>
                        <div className="overflow-x-auto rounded-lg border border-slate-800">
                          <table className="w-full text-right text-xs">
                            <thead className="bg-slate-950 text-slate-400">
                              <tr>
                                <th className="px-3 py-2">Slot</th>
                                <th className="px-3 py-2">الحالة</th>
                                <th className="px-3 py-2">الفئة / السبب</th>
                                <th className="px-3 py-2">التفاصيل</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800 bg-slate-900/60">
                              {lastVerificationEvidence.bindingResults.map((item) => (
                                <tr key={item.slotKey}>
                                  <td dir="ltr" className="px-3 py-2 font-mono text-slate-200">
                                    {item.slotKey}
                                  </td>
                                  <td className="px-3 py-2">
                                    <Badge
                                      className={
                                        item.status === 'VERIFIED'
                                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                          : 'bg-red-500/20 text-red-300 border-red-500/40'
                                      }
                                    >
                                      {item.status}
                                    </Badge>
                                  </td>
                                  <td dir="ltr" className="px-3 py-2 font-mono text-slate-300">
                                    {item.diagnosticCategory ?? item.reasonCode ?? '—'}
                                  </td>
                                  <td className="px-3 py-2 text-slate-300">{item.message}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <h4 className="text-sm font-semibold text-white">سجل الانتقالات</h4>
                      <div className="space-y-1.5 text-xs">
                        {selectedDetail.transitions.map((tx) => (
                          <div
                            key={tx.transitionId}
                            className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-slate-950 px-3 py-2"
                          >
                            <span dir="ltr" className="font-mono text-slate-200">
                              {tx.previousState ?? 'NONE'} → {tx.nextState}
                            </span>
                            <span className="text-slate-400">{tx.reason ?? '—'}</span>
                            <span className="text-slate-500">{formatDate(tx.occurredAt)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

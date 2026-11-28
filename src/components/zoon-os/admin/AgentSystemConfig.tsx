/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Agent System & Behavioral Config (إعدادات الأدوار والسلوكيات)
 * ═══════════════════════════════════════════════════════════════
 * 
 * لوحة التحكم المتقدمة لإدارة سياسات الأدوار المؤسسية (Role Policies)،
 * الجداول والبيانات الدقيقة، حرس الأمان وعتبات الثقة، وأساليب الرد ومنهج التنفيذ.
 */

'use client';

import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  MessageSquare, 
  Plus, 
  Save, 
  Trash2, 
  Sparkles, 
  Check, 
  BrainCircuit, 
  FileText, 
  Sliders, 
  Lock, 
  Unlock,
  Globe,
  Database,
  X,
  ListOrdered,
  AlertTriangle,
  FileCheck,
  Zap,
  Activity,
  Layers,
  Table,
  Loader2,
  Upload,
  Brain
} from 'lucide-react';
import { toast } from 'sonner';
import { ROLE_TOOL_MATRIX, SYSTEM_TOOLS, SystemTool } from '@/core/swarm/role-tool-matrix';
import KnowledgeVaultPage from '@/app/admin/knowledge-vault/page';
import type { AgentRole } from '@/core/swarm/universal-agent-roles';
import { DatabaseConnectorsTab } from './DatabaseConnectorsTab';

export interface FewShotExample {
  id: string;
  userPrompt: string;
  executionSummary: string[];
  verificationChecklist: string[];
  idealResponse: string;
}

export interface ResponseStyleItem {
  id: string;
  name: string;
  description: string;
  tone: 'analytical' | 'balanced' | 'creative';
  language: string;
  dialect: string;
  systemInstructions: string;
  examples: FewShotExample[];
  knowledgeDocs: string[];
}

export interface TablePermission {
  name: string;
  operations: ('read' | 'aggregate')[];
  allowedColumns?: string[];
}

export interface RolePolicyItem {
  role: AgentRole;
  label: string;
  description: string;
  domain: string;
  primaryObjective: string;
  allowedTasks: string[];
  prohibitedTasks: string[];
  expectedOutputs: string[];
  toolAllowlist: SystemTool[];
  allowedDataDomains: string[];
  dataAccessPolicy: {
    connectionIds: string[];
    tables: TablePermission[];
  };
  knowledgeDocName?: string;
  knowledgeDocContent?: string;
  knowledgeDocUrl?: string;
  minRoutingThreshold: number;
  lowConfidenceAction: 'ask_clarification' | 'draft_only' | 'escalate' | 'reject';
  requiresApproval: boolean;
  approvalPolicy: {
    required: boolean;
    mode?: string;
    triggers: string[];
    approverRole?: string;
  };
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  escalationTriggers: string[];
  executionPolicy: string[];
  defaultResponseStyle: 'executive' | 'analytical' | 'operational' | 'advisory';
  responseRequirements: {
    citeDataSources: boolean;
    discloseAssumptions: boolean;
    showConfidence: boolean;
    showWarnings: boolean;
  };
  auditLevel: 'basic' | 'extended' | 'full';
  icon: string;
}

const SYSTEM_TOOLS_LIST = Object.values(SYSTEM_TOOLS) as SystemTool[];

const SYSTEM_TABLES_LIST = [
  { name: 'wallets', label: 'المحافظ المالية والأرصدة' },
  { name: 'warehouse_inventory', label: 'مخزون المستودعات والمنتجات' },
  { name: 'financial_reports', label: 'التقارير والإحصاءات المالية' },
  { name: 'customer_invoices', label: 'فواتير ومستحقات العملاء' },
  { name: 'operations_log', label: 'سجلات العمليات التشغيلية' },
  { name: 'audit_logs', label: 'سجلات التدقيق الأمني' }
];

const DIALECT_OPTIONS = [
  'العربية الفصحى الرسمية',
  'اللكنة المصرية العامية',
  'اللكنة السعودية والخليجية',
  'اللكنة الشامية',
  'الإنجليزية الرسمية (Business English)',
  'مزدوج (عربي / إنجليزي)',
  'لكنة مخصصة'
];

export function AgentSystemConfig() {
  const [activeTab, setActiveTab] = useState<'matrix' | 'styles' | 'connectors' | 'vault'>('matrix');
  const [loadingDb, setLoadingDb] = useState(false);
  const [savingDb, setSavingDb] = useState(false);

  // ── 4-Tab Role Modal State ────────────────────────────────
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [modalTab, setModalTab] = useState<1 | 2 | 3 | 4>(1);

  // Form State for Role Specification
  const [roleForm, setRoleForm] = useState<RolePolicyItem>({
    role: 'data_fetcher',
    label: 'مجلب البيانات (Data Fetcher)',
    description: 'استخرج البيانات الحقيقية فقط دون تعديل أو هلوسة',
    domain: 'finance',
    primaryObjective: 'توفير الأرقام الدقيقة من قاعدة البيانات المعرفية',
    allowedTasks: ['قراءة سجلات المحفظة', 'استعلام الفواتير غير المسواة'],
    prohibitedTasks: ['تعديل أي سجل في DB', 'تصدير ملفات بدون موافقة'],
    expectedOutputs: ['تقرير نصي', 'مسودة توصية'],
    toolAllowlist: [SYSTEM_TOOLS.READ_DB, SYSTEM_TOOLS.FINANCIAL],
    allowedDataDomains: ['finance', 'inventory'],
    dataAccessPolicy: {
      connectionIds: ['erp_primary'],
      tables: [
        { name: 'wallets', operations: ['read'] },
        { name: 'warehouse_inventory', operations: ['read', 'aggregate'] }
      ]
    },
    minRoutingThreshold: 0.70,
    lowConfidenceAction: 'escalate',
    requiresApproval: false,
    approvalPolicy: {
      required: false,
      triggers: ['عمليات كتابة'],
      approverRole: 'finance_manager'
    },
    riskLevel: 'medium',
    escalationTriggers: ['وجود تضارب في الرصيد'],
    executionPolicy: [
      'التحقق من أن الطلب داخل نطاق الدور المصرح به',
      'فحص صلاحية الأداة ومطابقة جدول البيانات',
      'قراءة البيانات المسموحة فقط وتجنب أي كتابة',
      'تطبيق عتبة الثقة وقواعد التصعيد البشري الفوري',
      'إنتاج الرد النهائي مرفقاً بالأدلة والمصادر'
    ],
    defaultResponseStyle: 'analytical',
    responseRequirements: {
      citeDataSources: true,
      discloseAssumptions: true,
      showConfidence: true,
      showWarnings: true
    },
    auditLevel: 'full',
    icon: '🗄️'
  });

  // Task & Rule Input Buffers
  const [taskBuffer, setTaskBuffer] = useState('');
  const [prohibitedBuffer, setProhibitedBuffer] = useState('');
  const [execStepBuffer, setExecStepBuffer] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const handleRoleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingDoc(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('roleKey', roleForm.role);

      const res = await fetch('/api/admin/agent-config/upload-doc', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (data.success) {
        setRoleForm(prev => ({
          ...prev,
          knowledgeDocName: data.fileName,
          knowledgeDocContent: data.content,
        }));
        toast.success(`تم رفع ملف المعرفة "${data.fileName}" بنجاح لدور ${roleForm.label || roleForm.role}`);
      } else {
        toast.error(data.error || 'فشل رفع مستند المعرفة');
      }
    } catch (err: any) {
      toast.error('خطأ في رفع الملف: ' + err.message);
    } finally {
      setUploadingDoc(false);
    }
  };

  // ── Tab 1 State: Roles ────────────────────────────────────
  const [rolesState, setRolesState] = useState<RolePolicyItem[]>(
    Object.entries(ROLE_TOOL_MATRIX).map(([key, val]) => ({
      role: key as AgentRole,
      label: val.label,
      description: 'سياسة دور وظيفي حتمية للمؤسسة',
      domain: 'general',
      primaryObjective: 'تنفيذ المهام المسندة ضمن حدود الأمان الصارمة',
      allowedTasks: ['قراءة السجلات الحقيقية'],
      prohibitedTasks: ['التعديل غير المصرح به'],
      expectedOutputs: ['تقرير نصي'],
      toolAllowlist: [...val.toolAllowlist],
      allowedDataDomains: ['finance', 'inventory'],
      dataAccessPolicy: { connectionIds: [], tables: [] }, // Deny By Default
      minRoutingThreshold: val.minRoutingThreshold,
      lowConfidenceAction: 'escalate',
      requiresApproval: val.requiresApproval,
      approvalPolicy: { required: val.requiresApproval, triggers: [], approverRole: 'manager' },
      riskLevel: 'medium',
      escalationTriggers: ['وجود تضارب في الرصيد'],
      executionPolicy: [
        'التحقق من نطاق الدور',
        'فحص صلاحية الأداة ومطابقة البيانات',
        'إنتاج الرد مع الأدلة'
      ],
      defaultResponseStyle: 'analytical',
      responseRequirements: {
        citeDataSources: true,
        discloseAssumptions: true,
        showConfidence: true,
        showWarnings: true
      },
      auditLevel: 'full',
      icon: val.icon,
    }))
  );

  const [selectedRoleKey, setSelectedRoleKey] = useState<AgentRole>('data_fetcher');

  // ── Tab 2 State: Styles ───────────────────────────────────
  const [styles, setStyles] = useState<ResponseStyleItem[]>([
    {
      id: 'analytical',
      name: '📊 التحليلي الصارم (Analytical)',
      description: 'صارم بالأرقام والمستندات، متقيد بمخرجات الأدوات، ممنوع التخمين أو التجميل.',
      tone: 'analytical',
      language: 'ar',
      dialect: 'العربية الفصحى الرسمية',
      systemInstructions: 'أنت وكيل تحليلي صارم. أجب دائماً بالاعتماد 100% على البيانات المستخرجة من الأدوات بدون أي ثرثرة تعاطفية أو أرقام افتراضية.',
      knowledgeDocs: ['دليل_الحوكمة_المالية.pdf', 'سياسة_تصنيف_المخزون.docx'],
      examples: [
        {
          id: 'ex1',
          userPrompt: 'ما إجمالي مستحقات المورد شركة الخليج حتى اليوم؟',
          executionSummary: [
            'استدعاء أداة get_real_data لقراءة جدول suppliers و wallet_transactions',
            'مطابقة اسم المورد واحتساب المبالغ المستحقة غير المكسورة',
            'تطبيق عتبة الثقة واحتساب النتيجة بالأرقام المحددة'
          ],
          verificationChecklist: ['البيانات محدثة خلال 24 ساعة', 'عدم وجود تضارب مالي'],
          idealResponse: 'إجمالي المستحقات المالية المتبقية لشركة الخليج هي: 45,250 ريال سعودي حتى تاريخ اليوم، بناءً على 3 فواتير توريد غير مسددة.'
        }
      ]
    },
    {
      id: 'balanced',
      name: '⚖️ المتوازن المهني (Balanced)',
      description: 'مهني، متعاون، يوازن بين الدقة الرقمية والصياغة السلسة للأعمال.',
      tone: 'balanced',
      language: 'ar',
      dialect: 'العربية الفصحى الرسمية',
      systemInstructions: 'أنت وكيل أعمال متوازن. قدّم ملخصاً مهنياً مع التوضيحات والتوصيات عند الحاجة بأسلوب رسمي وعملي.',
      knowledgeDocs: ['دليل_الموارد_البشرية.pdf'],
      examples: [
        {
          id: 'ex2',
          userPrompt: 'ملخص أداء فريق المبيعات هذا الأسبوع؟',
          executionSummary: [
            'جلب مؤشرات الأداء الحالية ومعدل التحويل',
            'صياغة التوجيه والملخص الإحصائي المباشر'
          ],
          verificationChecklist: ['مطابقة مستهدفات المبيعات'],
          idealResponse: 'حقّق الفريق 85% من الهدف الأسبوعي بصافي 120 طلب. يُوصى بالتركيز على العملاء المحتملين لزيادة الإغلاق.'
        }
      ]
    }
  ]);

  const [selectedStyleId, setSelectedStyleId] = useState<string>('analytical');

  // Fetch real configuration on mount
  useEffect(() => {
    fetchConfigFromDb();
  }, []);

  const fetchConfigFromDb = async () => {
    setLoadingDb(true);
    try {
      const res = await fetch('/api/admin/agent-config');
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.roles && data.roles.length > 0) setRolesState(data.roles);
        if (data.styles && data.styles.length > 0) setStyles(data.styles);
        if (data.source === 'supabase_db') {
          toast.success('تم تحميل سياسات الأدوار والحوكمة مباشرة من Supabase DB 🗄️');
        }
      }
    } catch (err: any) {
      console.warn('[AgentSystemConfig] Error fetching config:', err);
    } finally {
      setLoadingDb(false);
    }
  };

  const activeRole = rolesState.find(r => r.role === selectedRoleKey) || rolesState[0];
  const activeStyle = styles.find(s => s.id === selectedStyleId) || styles[0];

  // ── Handlers for Role Matrix ──────────────────────────────
  const toggleToolForRole = (roleKey: AgentRole, toolId: SystemTool) => {
    setRolesState(prev => prev.map(r => {
      if (r.role !== roleKey) return r;
      const exists = (r.toolAllowlist || []).includes(toolId);
      const updatedTools = exists 
        ? (r.toolAllowlist || []).filter(t => t !== toolId)
        : [...(r.toolAllowlist || []), toolId];
      return { ...r, toolAllowlist: updatedTools };
    }));
  };

  const handleSaveMatrix = async () => {
    setSavingDb(true);
    try {
      const res = await fetch('/api/admin/agent-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_roles', roles: rolesState }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'فشل حفظ السياسات في DB');

      toast.success(data.message || 'تم حفظ ونشر سياسات الأدوار الحتمية في Supabase DB بنجاح! 🛡️');
    } catch (err: any) {
      toast.error(err.message || 'حدث خطأ أثناء الاتصال بقاعدة البيانات');
    } finally {
      setSavingDb(false);
    }
  };

  // ── Handler for Saving Role Policy Modal ──────────────────
  const handleSaveRoleFormModal = async () => {
    if (!roleForm.label.trim()) {
      toast.error('أدخل اسم الدور المعروض صراحة');
      return;
    }

    const updatedRoles = rolesState.some(r => r.role === roleForm.role)
      ? rolesState.map(r => r.role === roleForm.role ? roleForm : r)
      : [...rolesState, roleForm];

    setRolesState(updatedRoles);
    setShowRoleModal(false);

    // الحفظ والتطوير المباشر بـ Supabase DB
    try {
      const res = await fetch('/api/admin/agent-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_roles', roles: updatedRoles }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(`تم اعتماد ونشر مواصفة السياسة للدور "${roleForm.label}" مباشرة بـ Supabase DB! 🛡️`);
      } else {
        toast.success(`تم اعتماد مواصفة السياسة للدور "${roleForm.label}" محلياً 🎯`);
      }
    } catch {
      toast.success(`تم حفظ مواصفة السياسة للدور "${roleForm.label}" محلياً 🎯`);
    }
  };

  // Open Modal for Edit
  const handleOpenEditRoleModal = (rItem: RolePolicyItem) => {
    setRoleForm({
      ...rItem,
      allowedTasks: rItem.allowedTasks || [],
      prohibitedTasks: rItem.prohibitedTasks || [],
      expectedOutputs: rItem.expectedOutputs || [],
      toolAllowlist: rItem.toolAllowlist || [],
      allowedDataDomains: rItem.allowedDataDomains || [],
      escalationTriggers: rItem.escalationTriggers || [],
      executionPolicy: rItem.executionPolicy || [],
      dataAccessPolicy: rItem.dataAccessPolicy || { connectionIds: [], tables: [] },
    });
    setModalTab(1);
    setShowRoleModal(true);
  };

  // Open Modal for New
  const handleOpenNewRoleModal = () => {
    setRoleForm({
      role: 'custom_role' as any,
      label: 'دور وظيفي مخصص جديد',
      description: 'وصف إداري حتمي للدور الوظيفي',
      domain: 'finance',
      primaryObjective: 'الهدف الرئيسي القابل للقياس للدور',
      allowedTasks: ['مهمة 1'],
      prohibitedTasks: ['مهمة ممنوعة 1'],
      expectedOutputs: ['تقرير نصي'],
      toolAllowlist: [SYSTEM_TOOLS.READ_DB],
      allowedDataDomains: ['finance'],
      dataAccessPolicy: { connectionIds: [], tables: [{ name: 'wallets', operations: ['read'] }] },
      minRoutingThreshold: 0.75,
      lowConfidenceAction: 'escalate',
      requiresApproval: true,
      approvalPolicy: { required: true, mode: 'pre_execution', triggers: ['أي عملية كتابة'], approverRole: 'manager' },
      riskLevel: 'high',
      escalationTriggers: ['تضارب بيانات'],
      executionPolicy: ['التحقق من الصلاحيات', 'قراءة البيانات المسموحة'],
      defaultResponseStyle: 'analytical',
      responseRequirements: { citeDataSources: true, discloseAssumptions: true, showConfidence: true, showWarnings: true },
      auditLevel: 'full',
      icon: '🛡️'
    });
    setModalTab(1);
    setShowRoleModal(true);
  };

  const handleSaveStyles = async () => {
    setSavingDb(true);
    try {
      const res = await fetch('/api/admin/agent-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_style', style: activeStyle }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'فشل الحفظ في DB');

      toast.success(data.message || 'تم حفظ أسلوب الرد واللكنة ونماذج الاستجابة في Supabase DB بنجاح! 🗄️');
    } catch (err: any) {
      toast.error(err.message || 'حدث خطأ أثناء الاتصال بقاعدة البيانات');
    } finally {
      setSavingDb(false);
    }
  };

  // Helper to toggle table permissions
  const toggleTableOperation = (tableName: string, op: 'read' | 'aggregate') => {
    const currentTables = roleForm.dataAccessPolicy?.tables || [];
    const existingTable = currentTables.find(t => t.name === tableName);

    let updatedTables: TablePermission[];
    if (existingTable) {
      const hasOp = existingTable.operations.includes(op);
      const updatedOps = hasOp 
        ? existingTable.operations.filter(o => o !== op)
        : [...existingTable.operations, op];

      if (updatedOps.length === 0) {
        updatedTables = currentTables.filter(t => t.name !== tableName);
      } else {
        updatedTables = currentTables.map(t => t.name === tableName ? { ...t, operations: updatedOps } : t);
      }
    } else {
      updatedTables = [...currentTables, { name: tableName, operations: [op] }];
    }

    setRoleForm({
      ...roleForm,
      dataAccessPolicy: {
        ...roleForm.dataAccessPolicy,
        tables: updatedTables,
      }
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* ── Page Header Banner ──────────────────────────────────────── */}
      <div className="bg-gradient-to-r from-slate-900 via-purple-950/40 to-slate-900 border border-purple-500/20 rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Sliders className="w-6 h-6 text-purple-400" />
            حكم وسلوكيات المنظومة (Enterprise Role Governance Platform)
          </h2>
          <p className="text-xs text-slate-400 flex items-center gap-2">
            <Database className="w-3.5 h-3.5 text-emerald-400" />
            حوكمة حتمية بـ Deny By Default مع مواصفات الأدوار الـ 4 ودعم الـ Execution & Validation Policy.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-slate-950/80 p-1.5 rounded-xl border border-slate-800">
          <button
            onClick={() => setActiveTab('matrix')}
            className={`px-4 py-2 rounded-lg font-semibold text-xs flex items-center gap-2 transition-all ${
              activeTab === 'matrix'
                ? 'bg-purple-600 text-white shadow shadow-purple-900/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            سياسات الأدوار والحوكمة
          </button>
          <button
            onClick={() => setActiveTab('styles')}
            className={`px-4 py-2 rounded-lg font-semibold text-xs flex items-center gap-2 transition-all ${
              activeTab === 'styles'
                ? 'bg-pink-600 text-white shadow shadow-pink-900/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            أساليب الرد ومنهج التحقق
          </button>
          <button
            onClick={() => setActiveTab('connectors')}
            className={`px-4 py-2 rounded-lg font-semibold text-xs flex items-center gap-2 transition-all ${
              activeTab === 'connectors'
                ? 'bg-emerald-600 text-white shadow shadow-emerald-900/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Database className="w-4 h-4" />
            موصل قواعد البيانات والكتالوج
          </button>
          <button
            onClick={() => setActiveTab('vault')}
            className={`px-4 py-2 rounded-lg font-semibold text-xs flex items-center gap-2 transition-all ${
              activeTab === 'vault'
                ? 'bg-teal-600 text-white shadow shadow-teal-900/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Brain className="w-4 h-4 text-teal-300" />
            خزينة المعرفة والحوكمة (Knowledge Vault)
          </button>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════
          TAB 1: ROLE GOVERNANCE POLICIES
         ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'matrix' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Side List: Roles */}
          <div className="lg:col-span-4 space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-bold text-slate-300">الأدوار المعتمدة ({rolesState.length}):</h3>
              <button 
                onClick={handleOpenNewRoleModal}
                className="text-[11px] px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold flex items-center gap-1 shadow-md transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                توصيف دور جديد +
              </button>
            </div>

            <div className="space-y-2">
              {rolesState.map(r => (
                <div
                  key={r.role}
                  onClick={() => setSelectedRoleKey(r.role)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                    selectedRoleKey === r.role
                      ? 'bg-purple-600/20 border-purple-500 text-white shadow-md'
                      : 'bg-slate-950/60 border-slate-800/80 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{r.icon}</span>
                    <div>
                      <h4 className="font-bold text-xs">{r.label}</h4>
                      <span className="text-[10px] font-mono text-purple-300">{r.role}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono ${
                      r.riskLevel === 'critical' ? 'bg-red-500/20 text-red-300 border border-red-500/30' :
                      r.riskLevel === 'high' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                      'bg-slate-900 border border-slate-800 text-slate-300'
                    }`}>
                      {r.riskLevel || 'medium'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Main Area: Role Policy Details */}
          <div className="lg:col-span-8 space-y-4 bg-slate-950/80 border border-slate-800/80 rounded-2xl p-6 shadow-xl">
            {activeRole && (
              <>
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{activeRole.icon}</span>
                    <div>
                      <h3 className="text-base font-bold text-white flex items-center gap-2">
                        {activeRole.label}
                        <button
                          onClick={() => handleOpenEditRoleModal(activeRole)}
                          className="text-[11px] px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 hover:bg-purple-500/30 border border-purple-500/30"
                        >
                          ✏️ تعديل المواصفة 4-Tab
                        </button>
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">{activeRole.description}</p>
                    </div>
                  </div>

                  <button
                    onClick={handleSaveMatrix}
                    disabled={savingDb}
                    className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-lg shadow-purple-600/30 transition-all disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {savingDb ? 'جاري الحفظ في DB...' : 'حفظ ونشر السياسات في Supabase DB'}
                  </button>
                </div>

                {/* Governance Summary Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 space-y-1">
                    <p className="text-slate-400 text-[11px]">الهدف الرئيسي للقياس:</p>
                    <p className="font-semibold text-white text-xs">{activeRole.primaryObjective || 'غير محدد'}</p>
                  </div>

                  <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 space-y-1">
                    <p className="text-slate-400 text-[11px]">عتبة الثقة والتصعيد:</p>
                    <p className="font-semibold text-emerald-300 font-mono">
                      {activeRole.minRoutingThreshold} ──► Action: <strong className="text-amber-300">{activeRole.lowConfidenceAction}</strong>
                    </p>
                  </div>

                  <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 space-y-1">
                    <p className="text-slate-400 text-[11px]">سياسة الموافقة البشرية:</p>
                    <p className={`font-bold ${activeRole.requiresApproval ? 'text-amber-400' : 'text-emerald-400'}`}>
                      {activeRole.requiresApproval ? '⚠️ تقتضي موافقة مسبقة (Pre-Execution)' : '✅ تنفيذ تلقائي'}
                    </p>
                  </div>
                </div>

                {/* Allowed vs Prohibited Tasks */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="bg-emerald-950/20 border border-emerald-500/30 rounded-xl p-3 space-y-2">
                    <p className="font-bold text-emerald-300 flex items-center gap-1.5">
                      <Check className="w-4 h-4 text-emerald-400" />
                      المهام المسنودة والمسموحة:
                    </p>
                    <ul className="space-y-1 text-slate-300">
                      {(activeRole.allowedTasks || []).map((t, idx) => (
                        <li key={idx} className="flex items-center gap-1.5">• {t}</li>
                      ))}
                      {(!activeRole.allowedTasks || activeRole.allowedTasks.length === 0) && (
                        <li className="text-slate-500">لا توجد مهام محددة</li>
                      )}
                    </ul>
                  </div>

                  <div className="bg-red-950/20 border border-red-500/30 rounded-xl p-3 space-y-2">
                    <p className="font-bold text-red-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-red-400" />
                      الممنوعات الصارمة الحتمية:
                    </p>
                    <ul className="space-y-1 text-slate-300">
                      {(activeRole.prohibitedTasks || []).map((t, idx) => (
                        <li key={idx} className="flex items-center gap-1.5">⛔ {t}</li>
                      ))}
                      {(!activeRole.prohibitedTasks || activeRole.prohibitedTasks.length === 0) && (
                        <li className="text-slate-500">لا توجد ممنوعات محددة</li>
                      )}
                    </ul>
                  </div>
                </div>

                {/* Tools Binding Grid */}
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-300 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      سقف الصلاحيات المعتمد (Tool Allowlist Ceiling):
                    </h4>
                    <span className="text-[10px] text-slate-400 font-mono">
                      المسموحة: {(activeRole.toolAllowlist || []).length} من أصل {SYSTEM_TOOLS_LIST.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[300px] overflow-y-auto p-1">
                    {SYSTEM_TOOLS_LIST.map(toolId => {
                      const isAllowed = (activeRole.toolAllowlist || []).includes(toolId);
                      return (
                        <div
                          key={toolId}
                          onClick={() => toggleToolForRole(activeRole.role, toolId)}
                          className={`p-2.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                            isAllowed
                              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                              : 'bg-slate-900/60 border-slate-800 text-slate-500 hover:border-slate-700'
                          }`}
                        >
                          <span className="font-mono text-xs font-semibold">{toolId}</span>
                          <div className={`w-5 h-5 rounded-md border flex items-center justify-center ${isAllowed ? 'bg-emerald-600 border-emerald-500 text-white' : 'border-slate-700'}`}>
                            {isAllowed && <Check className="w-3.5 h-3.5" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          TAB 2: RESPONSE STYLES, DIALECTS & EXECUTION POLICY
         ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'styles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Side List: Styles */}
          <div className="lg:col-span-4 space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-bold text-slate-300">أساليب الرد المتاحة ({styles.length}):</h3>
              <button
                onClick={() => toast.info('يمكنك إضافة أسلوب رد جديد')}
                className="text-[11px] px-2.5 py-1 rounded-lg bg-pink-500/20 text-pink-300 border border-pink-500/30 hover:bg-pink-500/30 flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                أسلوب جديد
              </button>
            </div>

            <div className="space-y-2">
              {styles.map(s => (
                <div
                  key={s.id}
                  onClick={() => setSelectedStyleId(s.id)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                    selectedStyleId === s.id
                      ? 'bg-pink-600/20 border-pink-500 text-white shadow-md'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <h4 className="font-bold text-xs text-white">{s.name}</h4>
                  <p className="text-[11px] text-pink-300 font-mono mt-0.5">🗣️ {s.dialect}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Main Area: Style Details & Verification Summary */}
          <div className="lg:col-span-8 space-y-6 bg-slate-950/80 border border-slate-800/80 rounded-2xl p-6 shadow-xl">
            {activeStyle && (
              <>
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div>
                    <h3 className="text-base font-bold text-white">{activeStyle.name}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">{activeStyle.description}</p>
                  </div>

                  <button
                    onClick={handleSaveStyles}
                    disabled={savingDb}
                    className="px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-lg shadow-pink-600/30 transition-all disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {savingDb ? 'جاري الحفظ في DB...' : 'حفظ أسلوب الرد ونماذج الاستجابة في DB'}
                  </button>
                </div>

                {/* Language & Dialect / Accent Selector */}
                <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-3">
                  <label className="block text-xs font-bold text-white flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-pink-400" />
                    اللغة واللكنة المخصصة لهذا الأسلوب (Language & Dialect / Accent):
                  </label>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-slate-400 mb-1">اللكنة والنبرة المعتمدة:</label>
                      <select
                        value={activeStyle.dialect}
                        onChange={(e) => {
                          const val = e.target.value;
                          setStyles(prev => prev.map(s => s.id === activeStyle.id ? { ...s, dialect: val } : s));
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                      >
                        {DIALECT_OPTIONS.map(d => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-400 mb-1">اللغة المستهدفة:</label>
                      <select
                        value={activeStyle.language}
                        onChange={(e) => {
                          const val = e.target.value;
                          setStyles(prev => prev.map(s => s.id === activeStyle.id ? { ...s, language: val } : s));
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="ar">العربية (Arabic)</option>
                        <option value="en">الإنجليزية (English)</option>
                        <option value="ar_en">مزدوج (العربية + الإنجليزية)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Few-Shot Execution Summary Examples */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-300 flex items-center gap-2">
                      <FileCheck className="w-4 h-4 text-emerald-400" />
                      نماذج الاستجابة المعتمدة ومخطط التحقق (Execution Summary Examples):
                    </h4>
                  </div>

                  <div className="space-y-4">
                    {(activeStyle.examples || []).map((ex, idx) => (
                      <div key={ex.id} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
                        <p className="font-bold text-pink-300">مثال استجابة #{idx + 1}:</p>
                        <div>
                          <p className="text-slate-400 mb-1">❓ طلب المستخدم:</p>
                          <p className="bg-slate-950 p-2.5 rounded-xl text-white font-medium">{ex.userPrompt}</p>
                        </div>

                        <div>
                          <p className="text-purple-300 mb-1">📋 ملخص خطوات التحقق (Execution Summary):</p>
                          <ul className="bg-slate-950 p-2.5 rounded-xl text-slate-300 space-y-1 font-mono text-[11px]">
                            {(ex.executionSummary || []).map((st, sIdx) => (
                              <li key={sIdx}>✓ {st}</li>
                            ))}
                            {(!ex.executionSummary || ex.executionSummary.length === 0) && (
                              <li>✓ تم الفحص وتأكيد النطاق</li>
                            )}
                          </ul>
                        </div>

                        <div>
                          <p className="text-emerald-300 mb-1">✅ الإجابة النموذجية:</p>
                          <p className="bg-slate-950 p-2.5 rounded-xl text-emerald-200">{ex.idealResponse}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          TAB 3: DATABASE CONNECTORS & SCHEMA CATALOG
         ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'connectors' && (
        <DatabaseConnectorsTab />
      )}

      {/* ═══════════════════════════════════════════════════════════════
          TAB 4: KNOWLEDGE VAULT (خزينة المعرفة والحوكمة)
         ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'vault' && (
        <KnowledgeVaultPage />
      )}

      {/* ═══════════════════════════════════════════════════════════════
          MODAL: 4-TAB ROLE POLICY SPECIFICATION MODAL
         ═══════════════════════════════════════════════════════════════ */}
      {showRoleModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-purple-500/40 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl animate-in fade-in">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{roleForm.icon}</span>
                <div>
                  <h3 className="font-bold text-white text-base">مواصفة السياسة للدور (Role Policy Specification)</h3>
                  <p className="text-xs font-mono text-purple-400">{roleForm.role}</p>
                </div>
              </div>

              <button onClick={() => setShowRoleModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 4 Tabs Stepper Bar */}
            <div className="px-6 py-2.5 bg-slate-950/60 border-b border-slate-800 flex items-center gap-2 text-xs">
              {[
                { tab: 1, label: '1. التعريف والنطاق', icon: '📌' },
                { tab: 2, label: '2. الصلاحيات والبيانات (Deny Default)', icon: '🛡️' },
                { tab: 3, label: '3. القرار والحوكمة', icon: '⚖️' },
                { tab: 4, label: '4. منهج التنفيذ والتدقيق', icon: '📝' },
              ].map(t => (
                <button
                  key={t.tab}
                  onClick={() => setModalTab(t.tab as any)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all ${
                    modalTab === t.tab
                      ? 'bg-purple-600/30 border-purple-500 text-purple-200 font-bold'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <span>{t.icon}</span>
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4 text-xs">
              {/* TAB 1: DEFINITION & SCOPE */}
              {modalTab === 1 && (
                <div className="space-y-4 animate-in fade-in">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-slate-400 mb-1">رمز الدور الثابت (Role Key):</label>
                      <input
                        type="text"
                        value={roleForm.role}
                        onChange={(e) => setRoleForm({ ...roleForm, role: e.target.value as any })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">اسم الدور المعروض (Display Label):</label>
                      <input
                        type="text"
                        value={roleForm.label}
                        onChange={(e) => setRoleForm({ ...roleForm, label: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1">الوصف الإداري للدور:</label>
                    <input
                      type="text"
                      value={roleForm.description}
                      onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1">الهدف الرئيسي القابل للقياس (Primary Objective):</label>
                    <textarea
                      value={roleForm.primaryObjective}
                      onChange={(e) => setRoleForm({ ...roleForm, primaryObjective: e.target.value })}
                      rows={2}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white"
                    />
                  </div>

                  {/* Allowed Tasks List */}
                  <div className="space-y-2 bg-emerald-950/20 border border-emerald-500/30 rounded-xl p-3">
                    <label className="block font-bold text-emerald-300">المهام المسموحة للدور:</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={taskBuffer}
                        onChange={(e) => setTaskBuffer(e.target.value)}
                        placeholder="أدخل أداة/مهمة واضغط إضافة..."
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-white"
                      />
                      <button
                        onClick={() => {
                          if (taskBuffer.trim()) {
                            setRoleForm({ ...roleForm, allowedTasks: [...(roleForm.allowedTasks || []), taskBuffer.trim()] });
                            setTaskBuffer('');
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold"
                      >
                        إضافة
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(roleForm.allowedTasks || []).map((t, idx) => (
                        <span key={idx} className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5">
                          {t}
                          <button onClick={() => setRoleForm({ ...roleForm, allowedTasks: (roleForm.allowedTasks || []).filter((_, i) => i !== idx) })} className="hover:text-white">×</button>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Prohibited Tasks List */}
                  <div className="space-y-2 bg-red-950/20 border border-red-500/30 rounded-xl p-3">
                    <label className="block font-bold text-red-300">الممنوعات الصارمة صراحة:</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={prohibitedBuffer}
                        onChange={(e) => setProhibitedBuffer(e.target.value)}
                        placeholder="أدخل قيد ممنوع واضغط إضافة..."
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-white"
                      />
                      <button
                        onClick={() => {
                          if (prohibitedBuffer.trim()) {
                            setRoleForm({ ...roleForm, prohibitedTasks: [...(roleForm.prohibitedTasks || []), prohibitedBuffer.trim()] });
                            setProhibitedBuffer('');
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-bold"
                      >
                        إضافة
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(roleForm.prohibitedTasks || []).map((t, idx) => (
                        <span key={idx} className="px-2.5 py-1 rounded-lg bg-red-500/20 text-red-300 border border-red-500/30 flex items-center gap-1.5">
                          ⛔ {t}
                          <button onClick={() => setRoleForm({ ...roleForm, prohibitedTasks: (roleForm.prohibitedTasks || []).filter((_, i) => i !== idx) })} className="hover:text-white">×</button>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: PERMISSIONS & ROLE KNOWLEDGE BASE DOCUMENT */}
              {modalTab === 2 && (
                <div className="space-y-4 animate-in fade-in">
                  {/* Role Directive & Knowledge Document Upload Section */}
                  <div className="bg-slate-950 border border-purple-500/30 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                      <div>
                        <p className="font-bold text-purple-300 text-xs flex items-center gap-2">
                          <FileText className="w-4 h-4 text-purple-400" />
                          مستند المعرفة والدستور الإرشادي للدور (Role Knowledge Directive):
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          قم برفع مستند معرفي (.txt أو .md أو .pdf) يحدد قواعد ودستور هذا الدور ونمط التفكير والحدود:
                        </p>
                      </div>
                      {roleForm.knowledgeDocName && (
                        <span className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1 font-mono shrink-0">
                          📄 {roleForm.knowledgeDocName}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col md:flex-row items-stretch gap-3">
                      <label className="flex-1 border-2 border-dashed border-purple-500/30 hover:border-purple-500/60 bg-slate-900/60 rounded-xl p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-all">
                        {uploadingDoc ? (
                          <Loader2 className="w-6 h-6 text-purple-400 animate-spin" />
                        ) : (
                          <Upload className="w-6 h-6 text-purple-400 mb-1" />
                        )}
                        <span className="text-xs font-bold text-slate-200">
                          {uploadingDoc ? 'جاري رفع الملف واكتشاف المحتوى...' : 'اضغط لرفع مستند معرفة جديد (.txt, .md, .pdf)'}
                        </span>
                        <span className="text-[10px] text-slate-500 mt-1">يُحفظ كمرجع حاكم لدستور الدور وقواعده</span>
                        <input type="file" accept=".txt,.md,.pdf" onChange={handleRoleDocUpload} className="hidden" disabled={uploadingDoc} />
                      </label>
                    </div>

                    {/* محرر أو عارض نص المستند المعرفي المرفوع */}
                    <div className="space-y-1.5 pt-1">
                      <label className="block text-slate-400 text-[11px]">محتوى دستور المعرفة المعتمد للدور (Directive Context):</label>
                      <textarea
                        value={roleForm.knowledgeDocContent || ''}
                        onChange={(e) => setRoleForm({ ...roleForm, knowledgeDocContent: e.target.value })}
                        placeholder="محتوى مستند المعرفة المرفوع سيظهر هنا، ويمكنك تعديله وتخصيصه مباشرة..."
                        rows={5}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 font-mono focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-slate-300 font-semibold">الأدوات المعتمدة حصراً (Tool Allowlist):</label>
                    <div className="grid grid-cols-2 gap-2 max-h-[200px] overflow-y-auto p-1">
                      {SYSTEM_TOOLS_LIST.map(tId => {
                        const isChecked = (roleForm.toolAllowlist || []).includes(tId);
                        return (
                          <label key={tId} className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer ${isChecked ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300 font-bold' : 'bg-slate-950 border-slate-800 text-slate-500'}`}>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                const current = roleForm.toolAllowlist || [];
                                const updated = isChecked ? current.filter(t => t !== tId) : [...current, tId];
                                setRoleForm({ ...roleForm, toolAllowlist: updated });
                              }}
                              className="accent-emerald-500"
                            />
                            <span className="font-mono text-xs">{tId}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: DECISION & GOVERNANCE */}
              {modalTab === 3 && (
                <div className="space-y-4 animate-in fade-in">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-slate-400 mb-1">عتبة الثقة (Confidence Threshold):</label>
                      <input
                        type="number"
                        step="0.05"
                        min="0.5"
                        max="1.0"
                        value={roleForm.minRoutingThreshold}
                        onChange={(e) => setRoleForm({ ...roleForm, minRoutingThreshold: parseFloat(e.target.value) })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-400 mb-1">إجراء الثقة المنخفضة (Low Confidence Action):</label>
                      <select
                        value={roleForm.lowConfidenceAction}
                        onChange={(e) => setRoleForm({ ...roleForm, lowConfidenceAction: e.target.value as any })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="ask_clarification">طرح سؤال توضيحي (ask_clarification)</option>
                        <option value="draft_only">إخراج مسودة فقط (draft_only)</option>
                        <option value="escalate">تصعيد للمشرف البشري (escalate)</option>
                        <option value="reject">الرفض الصريح الإجباري (reject)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-slate-400 mb-1">مستوى المخاطر (Risk Level):</label>
                      <select
                        value={roleForm.riskLevel}
                        onChange={(e) => setRoleForm({ ...roleForm, riskLevel: e.target.value as any })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="low">منخفض (Low)</option>
                        <option value="medium">متوسط (Medium)</option>
                        <option value="high">مرتفع (High)</option>
                        <option value="critical">حرج جداً (Critical)</option>
                      </select>
                    </div>

                    <div className="flex items-center justify-between bg-slate-950 p-3 rounded-xl border border-slate-800 mt-5">
                      <div>
                        <p className="font-semibold text-white">اشتراط الموافقة البشرية:</p>
                        <p className="text-[10px] text-slate-400">هل الإجراءات تطلب موافقة مسبقة؟</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={roleForm.requiresApproval}
                        onChange={(e) => setRoleForm({ ...roleForm, requiresApproval: e.target.checked })}
                        className="w-5 h-5 accent-pink-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: EXECUTION & VALIDATION POLICY & AUDIT */}
              {modalTab === 4 && (
                <div className="space-y-4 animate-in fade-in">
                  <div className="space-y-2 bg-slate-950 border border-purple-500/30 rounded-xl p-3">
                    <label className="block font-bold text-purple-300">منهج التنفيذ والتحقق (Execution & Validation Policy):</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={execStepBuffer}
                        onChange={(e) => setExecStepBuffer(e.target.value)}
                        placeholder="أدخل خطوة تحقق نظامية واضغط إضافة..."
                        className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-white"
                      />
                      <button
                        onClick={() => {
                          if (execStepBuffer.trim()) {
                            setRoleForm({ ...roleForm, executionPolicy: [...(roleForm.executionPolicy || []), execStepBuffer.trim()] });
                            setExecStepBuffer('');
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-purple-600 text-white font-bold"
                      >
                        إضافة
                      </button>
                    </div>

                    <div className="space-y-1.5 pt-2 font-mono text-[11px]">
                      {(roleForm.executionPolicy || []).map((st, idx) => (
                        <div key={idx} className="bg-slate-900 border border-slate-800 p-2 rounded-lg flex items-center justify-between text-slate-200">
                          <span>{idx + 1}. {st}</span>
                          <button onClick={() => setRoleForm({ ...roleForm, executionPolicy: (roleForm.executionPolicy || []).filter((_, i) => i !== idx) })} className="text-red-400 hover:text-white">×</button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-slate-400 mb-1">أسلوب الرد الافتراضي للدور:</label>
                      <select
                        value={roleForm.defaultResponseStyle}
                        onChange={(e) => setRoleForm({ ...roleForm, defaultResponseStyle: e.target.value as any })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="analytical">📊 تحليلي (Analytical)</option>
                        <option value="executive">👔 تنفيذي مختصر (Executive)</option>
                        <option value="operational">⚙️ تشغيلي (Operational)</option>
                        <option value="advisory">💡 استشاري (Advisory)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-400 mb-1">مستوى سجل التدقيق (Audit Level):</label>
                      <select
                        value={roleForm.auditLevel}
                        onChange={(e) => setRoleForm({ ...roleForm, auditLevel: e.target.value as any })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="basic">أساسي (Basic)</option>
                        <option value="extended">موسع (Extended)</option>
                        <option value="full">كامل مع المدخلات والقرارات (Full Audit)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-800 flex items-center justify-between">
              <span className="text-[11px] text-slate-500 font-mono">التبويب {modalTab} من 4</span>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowRoleModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs"
                >
                  إلغاء
                </button>
                <button
                  onClick={handleSaveRoleFormModal}
                  className="px-6 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-lg shadow-purple-600/30"
                >
                  اعتماد وتحديث مواصفة السياسة
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

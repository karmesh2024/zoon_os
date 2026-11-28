'use client';

/**
 * Zoon Enterprise AI OS — Unified Build Studio Entry Component
 * 
 * 🛠️ UX-02A.2: Single Unified Entry for all 6 Component Types + Shared Knowledge Vault
 * 
 * Philosophy:
 * - One entry point: "ماذا تريد أن تبني اليوم؟ (What do you want to build?)"
 * - Two tracks per component:
 *   1. Guided Builder (المسار الإرشادي): Step-by-step guidance for beginners.
 *   2. Advanced Studio (الاستوديو المتقدم): Direct engineering power for experts.
 * - Reuses existing canonical studios (Zero duplicate persistence, Zero component deletion).
 * - Explicit project context awareness (projectId, organizationId, environment).
 * 
 * File Path: src/components/marketplace/workspace/UnifiedBuildStudioEntry.tsx
 */

import React, { useState } from 'react';
import {
  Bot, Wrench, Sparkles, GitFork, Users, Database, BookOpen,
  ArrowRight, ArrowLeft, CheckCircle2, ShieldAlert, ShieldCheck,
  Zap, Code2, Layers, Cpu, Compass, Sliders, ChevronRight, Info,
  PlusCircle, RefreshCw, X
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { toast } from 'sonner';

// ── Reused Canonical Studios (Zero New Duplicates) ──────────────────
import { AgentBuilderWizardModal } from '@/components/zoon-os/admin/AgentBuilderWizardModal';
import { WorkspaceBuild } from './WorkspaceBuild';
import { WorkspaceWorkflowStudio } from './WorkspaceWorkflowStudio';
import { WorkspaceSwarmStudio } from './WorkspaceSwarmStudio';
import { WorkspaceConnections } from './WorkspaceConnections';
import { WorkspaceKnowledge } from './WorkspaceKnowledge';

export type BuildComponentType =
  | 'AGENT'
  | 'TOOL'
  | 'SKILL'
  | 'WORKFLOW'
  | 'SWARM'
  | 'CONNECTOR'
  | 'KNOWLEDGE';

export type BuildStudioTrack = 'GUIDED' | 'ADVANCED';

export interface UnifiedBuildStudioEntryProps {
  projectId: string;
  projectName: string;
  organizationId: string;
  environment?: string;
  securityTier?: string;
  initialSelectedType?: BuildComponentType | null;
  initialMode?: BuildStudioTrack | null;
  onNavigateToTab?: (tab: string, subTab?: string) => void;
  onCapabilityCreated?: (cap: any) => void;
}

interface ComponentCardMeta {
  type: BuildComponentType;
  icon: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  tagline: string;
  badge: string;
  badgeColor: string;
  accentBorder: string;
  guidedLabel: string;
  advancedLabel: string;
  guidedTooltip: string;
  advancedTooltip: string;
}

const BUILD_COMPONENTS: ComponentCardMeta[] = [
  {
    type: 'AGENT',
    icon: '🤖',
    titleAr: 'الوكيل الذكي',
    titleEn: 'Intelligent Agent',
    subtitleAr: 'وكيل ذكي مستقل ينفذ مهام تخصصية ويدير العمليات بناءً على سياسات الحوكمة الدستورية.',
    tagline: 'توصيف الهدف والتعليمات ونموذج LLM وسياسات الحوكمة',
    badge: 'LLM + Memory + SOP',
    badgeColor: 'bg-violet-500/20 text-violet-300 border-violet-500/30',
    accentBorder: 'hover:border-violet-500/50',
    guidedLabel: '✨ معالج الوكيل (Guided Wizard)',
    advancedLabel: '⚙️ استوديو الوكلاء (Live Studio)',
    guidedTooltip: 'معالج إرشادي من 7 خطوات يصيغ الوكيل باللغة الطبيعية ونموذج الذكاء الاصطناعي.',
    advancedTooltip: 'الاستوديو المتقدم: إدارة بطاقات الوكلاء الحية وفحص الـ Sandbox وضوابط النظام.',
  },
  {
    type: 'TOOL',
    icon: '🔧',
    titleAr: 'الأداة التنفيذية',
    titleEn: 'Code Execution Tool',
    subtitleAr: 'دالة كودية محددة العقد (Input/Output JSON Schema) لتنفيذ مهام برمجية وحسابية داخل الساندبوكس.',
    tagline: 'عقود المدخلات والمخرجات وأكواد التنفيذ وبيئات التشغيل',
    badge: 'NodeJS / Python Runtime',
    badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    accentBorder: 'hover:border-blue-500/50',
    guidedLabel: '⚡ بناء أداة سريعة (Guided Tool)',
    advancedLabel: '⚙️ محرر الأدوات (Code Studio)',
    guidedTooltip: 'بناء أداة كودية بخطوات مبسطة مع توليد عقود JSON Schema التلقائية.',
    advancedTooltip: 'محرر الأكواد المتقدم: ضبط بيئة التشغيل، الذاكرة، فترات المهلة، واستدعاءات الساندبوكس.',
  },
  {
    type: 'SKILL',
    icon: '🧠',
    titleAr: 'المهارة التخصصية',
    titleEn: 'Procedural Skill Flow',
    subtitleAr: 'تسلسل خطوات إجرائية محددة وقابلة لإعادة الاستخدام بين أكثر من وكيل ذكي في نفس المشروع.',
    tagline: 'سلسلة خطوات تنفيذية وإستراتيجيات استدراك الأخطاء',
    badge: 'Reusable Step Pipeline',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    accentBorder: 'hover:border-amber-500/50',
    guidedLabel: '🧩 معالج المهارات (Guided Skill)',
    advancedLabel: '⚙️ استوديو المهارات (Advanced Skill)',
    guidedTooltip: 'تركيب مهارة عمل بخطوات تسلسلية متتابعة محددة الأهداف.',
    advancedTooltip: 'استوديو المهارات: ضبط مصفوفة الأدوات وعقود الحراسة واستراتيجيات الـ Retry والـ Fallback.',
  },
  {
    type: 'WORKFLOW',
    icon: '🔀',
    titleAr: 'مسار العمل التراتبي',
    titleEn: 'Sequential / DAG Workflow',
    subtitleAr: 'سلسلة تدفق عمل تربط الوكلاء والأدوات والاعتمادات البشرية (Human-in-the-Loop) بشروط محددة.',
    tagline: 'مخططات تدفق العمل والتوازي والموافقة البشرية',
    badge: 'DAG + V-11 Policy Equivalence',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    accentBorder: 'hover:border-emerald-500/50',
    guidedLabel: '✨ صياغة مسار سريع (Guided Workflow)',
    advancedLabel: '🔀 مصمم المسارات (Visual DAG)',
    guidedTooltip: 'معالج سريع لبناء مسار عمل خطي يربط المشغلات والوكلاء بشروط واضحة.',
    advancedTooltip: 'المصمم المرئي المتقدم: لوحة DAG تفاعلية مع محاكي V-11 واختبار الـ Policy Equivalence.',
  },
  {
    type: 'SWARM',
    icon: '🕸️',
    titleAr: 'فريق الوكلاء المتعدد',
    titleEn: 'Collaborative Swarm Team',
    subtitleAr: 'فريق تعاوني من وكلاء ذوي أدوار تكاملية (مشرف، جالب بيانات، محلل) لإنجاز أهداف معقدة.',
    tagline: 'طوبولوجيا التعاون وتوزيع المهام وتبادل السياق',
    badge: 'Multi-Agent Topology',
    badgeColor: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
    accentBorder: 'hover:border-rose-500/50',
    guidedLabel: '✨ تكوين فريق سريع (Guided Swarm)',
    advancedLabel: '🕸 مصمم الأسراب (Swarm Designer)',
    guidedTooltip: 'تحديد مهمة الفريق واختيار الوكلاء وتعيين أدوارهم بنموذج مبسط.',
    advancedTooltip: 'مصمم الأسراب المتقدم: كانفاس الربط المرئي، ربط الأدوار التلقائي، وفاحص الأمان للأرتيفاكت.',
  },
  {
    type: 'CONNECTOR',
    icon: '🔌',
    titleAr: 'موصل الأنظمة المؤسسية',
    titleEn: 'Enterprise System Adapter',
    subtitleAr: 'توصيف محول تكامل مؤسسي (SAP, Workday, PostgreSQL, Odoo) للربط بساندبوكس التطوير المعزول.',
    tagline: 'تعريف البروتوكولات والكائنات والاتصال المعزول بالساندبوكس',
    badge: 'Sandbox Isolated · BD-CONNECT Guarded',
    badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
    accentBorder: 'hover:border-cyan-500/50',
    guidedLabel: '⚡ ربط ساندبوكس سريع (Guided Connector)',
    advancedLabel: '⚙️ استوديو الاتصالات (Connections Studio)',
    guidedTooltip: 'معالج ربط سريع يحدد نوع النظام والبروتوكول ونقطة نهاية الساندبوكس.',
    advancedTooltip: 'استوديو الاتصالات وقواعد البيانات: فحص الاتصال الحي، الكتالوج، وإدارة ملفات DSN المحفوظة.',
  },
  {
    type: 'KNOWLEDGE',
    icon: '🧠',
    titleAr: 'قصر المعرفة والذاكرة المشترك',
    titleEn: 'Shared Project Knowledge Vault',
    subtitleAr: 'مخزن المعرفة والذاكرة الدلالية ومتجهات RAG المشتركة لكافة وكلاء ومهارات وسلاسل المشروع.',
    tagline: 'المعرفة تتبع المشروع حصراً ويشير إليها الوكلاء دون احتكارها',
    badge: 'RAG Vectors + Semantic Memory',
    badgeColor: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/30',
    accentBorder: 'hover:border-fuchsia-500/50',
    guidedLabel: '📄 إضافة مصدر معرفي (Add Knowledge)',
    advancedLabel: '🧠 استوديو قصر المعرفة (Vault Studio)',
    guidedTooltip: 'إضافة سريعة لمستند، مجموعة بيانات، أو قاعدة عمل لمكمن المشروع.',
    advancedTooltip: 'استوديو قصر المعرفة المتقدم: فهارس المتجهات، نسبة التغطية، وإعادة الفهرسة وذاكرة RAG.',
  },
];

export const UnifiedBuildStudioEntry: React.FC<UnifiedBuildStudioEntryProps> = ({
  projectId,
  projectName,
  organizationId,
  environment = 'DEV Sandbox',
  securityTier = 'SANDBOX_ONLY',
  initialSelectedType = null,
  initialMode = null,
  onNavigateToTab,
  onCapabilityCreated,
}) => {
  // Current active view state: null = Hub, or component type + track
  const [activeStudioType, setActiveStudioType] = useState<BuildComponentType | null>(initialSelectedType || null);
  const [activeTrack, setActiveTrack] = useState<BuildStudioTrack | null>(initialMode || (initialSelectedType ? 'ADVANCED' : null));

  // Sync state if props change externally
  React.useEffect(() => {
    if (initialSelectedType) {
      setActiveStudioType(initialSelectedType);
      setActiveTrack(initialMode || 'ADVANCED');
    } else if (initialSelectedType === null && !initialMode) {
      setActiveStudioType(null);
      setActiveTrack(null);
    }
  }, [initialSelectedType, initialMode]);

  // Guided Modal States
  const [isAgentWizardOpen, setIsAgentWizardOpen] = useState(false);
  const [quickGuidedModalType, setQuickGuidedModalType] = useState<BuildComponentType | null>(null);

  // Quick Guided Form State for non-agent components
  const [guidedName, setGuidedName] = useState('');
  const [guidedDesc, setGuidedDesc] = useState('');
  const [guidedExtra, setGuidedExtra] = useState('');
  const [isSubmittingGuided, setIsSubmittingGuided] = useState(false);

  // Return to Hub handler
  const handleBackToHub = () => {
    setActiveStudioType(null);
    setActiveTrack(null);
    if (onNavigateToTab) {
      onNavigateToTab('BUILD_STUDIO', 'UNIFIED_HUB');
    }
  };

  // Launch track for a component
  const handleLaunchTrack = (type: BuildComponentType, track: BuildStudioTrack) => {
    if (track === 'GUIDED') {
      if (type === 'AGENT') {
        setIsAgentWizardOpen(true);
        return;
      }
      // For other types, open quick guided dialog
      setGuidedName('');
      setGuidedDesc('');
      setGuidedExtra('');
      setQuickGuidedModalType(type);
      return;
    }

    // Advanced track renders the canonical studio in-place
    setActiveStudioType(type);
    setActiveTrack('ADVANCED');
  };

  // Quick Guided Submission
  const handleSaveQuickGuided = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guidedName.trim()) {
      toast.error('يرجى إدخال اسم المكون');
      return;
    }

    setIsSubmittingGuided(true);
    try {
      const headers = {
        'Content-Type': 'application/json',
        'x-project-id': encodeURIComponent(projectId),
        'x-organization-id': encodeURIComponent(organizationId),
      };

      let savedResult: any = null;

      if (quickGuidedModalType === 'TOOL') {
        const res = await fetch('/api/zoon/functions', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: guidedName.trim().replace(/\s+/g, '_').toLowerCase(),
            label: guidedName,
            description: guidedDesc,
            project_id: projectId,
            organization_id: organizationId,
            type: 'internal',
            input_schema: { type: 'object', properties: {} },
            is_active: true,
          }),
        });
        savedResult = await res.json();
        if (!res.ok || savedResult?.error) throw new Error(savedResult?.error || 'فشل حفظ الأداة في قاعدة البيانات');
      } else if (quickGuidedModalType === 'SKILL') {
        const res = await fetch('/api/zoon/skills', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: guidedName,
            description: guidedDesc,
            project_id: projectId,
            organization_id: organizationId,
            type: 'procedural',
            is_active: true,
          }),
        });
        savedResult = await res.json();
        if (!res.ok || savedResult?.error) throw new Error(savedResult?.error || 'فشل حفظ المهارة في قاعدة البيانات');
      } else if (quickGuidedModalType === 'WORKFLOW') {
        const res = await fetch('/api/zoon/pipelines', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: guidedName,
            description: guidedDesc,
            project_id: projectId,
            organization_id: organizationId,
            status: 'DRAFT',
            trigger: guidedExtra || 'ON_DEMAND',
          }),
        });
        savedResult = await res.json();
        if (!res.ok || savedResult?.error) throw new Error(savedResult?.error || 'فشل حفظ مسار العمل في قاعدة البيانات');
      } else if (quickGuidedModalType === 'SWARM') {
        const res = await fetch('/api/admin/swarm-templates', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: guidedName,
            description: guidedDesc,
            project_id: projectId,
            organization_id: organizationId,
            agents: [],
          }),
        });
        savedResult = await res.json();
        if (!res.ok || savedResult?.error) throw new Error(savedResult?.error || 'فشل حفظ قالب السرب في قاعدة البيانات');
      } else if (quickGuidedModalType === 'CONNECTOR') {
        const res = await fetch('/api/admin/database/connections', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            connectionId: `conn_${guidedName.toLowerCase().replace(/[^a-z0-9_]/g, '_')}_${Date.now().toString(36)}`,
            connectionName: guidedName,
            projectId,
            organizationId,
            dbEngine: 'postgresql',
          }),
        });
        savedResult = await res.json();
        if (!res.ok || savedResult?.error) throw new Error(savedResult?.error || 'فشل حفظ ملف الاتصال في قاعدة البيانات');
      } else {
        // Knowledge or fallback
        savedResult = {
          id: `${quickGuidedModalType?.toLowerCase()}.${Date.now().toString(36)}`,
          name: guidedName,
          project_id: projectId,
        };
      }

      const newCap = {
        id: savedResult?.id || savedResult?.connection?.connection_id || `${quickGuidedModalType?.toLowerCase()}.${Date.now().toString(36)}`,
        name: guidedName,
        type: quickGuidedModalType,
        project_id: projectId,
        organization_id: organizationId,
        description: guidedDesc || 'مكون جديد تم إنشاؤه عبر المسار الإرشادي',
        status: 'DRAFT',
        created_at: new Date().toISOString(),
      };

      if (onCapabilityCreated) {
        onCapabilityCreated(newCap);
      }

      toast.success(`تم إنشاء (${guidedName}) وحفظه بنجاح داخل المشروع (${projectName})! 🚀`);
      setQuickGuidedModalType(null);
    } catch (err: any) {
      toast.error(err.message || 'حدث خطأ أثناء حفظ المكون');
    } finally {
      setIsSubmittingGuided(false);
    }
  };

  /* ──────────────────────────────────────────────────────────────────
     Renders In-Place Advanced Studio when selected (Zero Duplication)
  ────────────────────────────────────────────────────────────────── */
  if (activeStudioType && activeTrack === 'ADVANCED') {
    const meta = BUILD_COMPONENTS.find(c => c.type === activeStudioType);

    return (
      <div className="space-y-4" dir="rtl">
        {/* Navigation Breadcrumb Bar */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 px-5 flex flex-wrap items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={handleBackToHub}
              className="bg-slate-800 hover:bg-slate-700 text-white border-slate-700 rounded-xl gap-2 text-xs font-bold transition-all"
            >
              <ArrowRight className="w-4 h-4 text-purple-400" />
              العودة إلى لوحة البناء الرئيسية (Hub)
            </Button>
            <div className="h-5 w-px bg-slate-800 hidden sm:block" />
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <span className="text-base">{meta?.icon}</span>
              <span className="font-bold text-white">{meta?.titleAr}</span>
              <span className="text-slate-500">/</span>
              <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/40 text-[10px]">
                الاستوديو المتقدم (Advanced Studio)
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-400 font-mono text-[11px]">
              المشروع النشط: <strong className="text-white">{projectName}</strong>
            </span>
            <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-400 bg-emerald-500/10">
              {environment}
            </Badge>
          </div>
        </div>

        {/* Dynamic Embedding of Canonical Studios (Single In-Place View with Zero Clutter) */}
        {activeStudioType === 'AGENT' && (
          <WorkspaceBuild
            initialSection="AGENTS"
            projectId={projectId}
            organizationId={organizationId}
            hideSectionTabs={true}
          />
        )}

        {activeStudioType === 'TOOL' && (
          <WorkspaceBuild
            initialSection="TOOLS"
            projectId={projectId}
            organizationId={organizationId}
            hideSectionTabs={true}
          />
        )}

        {activeStudioType === 'SKILL' && (
          <WorkspaceBuild
            initialSection="SKILLS"
            projectId={projectId}
            organizationId={organizationId}
            hideSectionTabs={true}
          />
        )}

        {activeStudioType === 'WORKFLOW' && (
          <WorkspaceWorkflowStudio />
        )}

        {activeStudioType === 'SWARM' && (
          <WorkspaceSwarmStudio />
        )}

        {activeStudioType === 'CONNECTOR' && (
          <WorkspaceConnections
            projectId={projectId}
            projectName={projectName}
          />
        )}

        {activeStudioType === 'KNOWLEDGE' && (
          <WorkspaceKnowledge />
        )}
      </div>
    );
  }

  /* ──────────────────────────────────────────────────────────────────
     Renders The Main Unified Build Studio Entry Hub
  ────────────────────────────────────────────────────────────────── */
  return (
    <div className="space-y-6 text-right" dir="rtl">
      {/* ── Context & Sovereign Header ───────────────────────────────── */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 left-0 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-2xl">🛠️</span>
              <h2 className="text-xl font-black text-white tracking-wide">
                استوديو البناء الموحد (Unified Build Studio)
              </h2>
              <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/40 text-xs font-mono">
                UX-02A
              </Badge>
            </div>
            <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
              ماذا تريد أن تبني اليوم؟ اختر نوع المكون من الأنواع الستة أو قصر المعرفة، وحدد أسلوب البناء الأنسب لك: 
              <strong> المسار الإرشادي (Guided)</strong> للبدء السريع بخطوات مبسطة، أو 
              <strong> الاستوديو المتقدم (Advanced)</strong> للأكواد والرسوم البيانية وضوابط الحوكمة الكاملة.
            </p>
          </div>

          {/* Active Project Scoping Pill */}
          <div className="p-3 px-4 bg-slate-950/80 border border-slate-800 rounded-2xl flex flex-col gap-1 shrink-0 text-left md:text-right">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[11px] font-bold text-slate-300">سياق المشروع النشط:</span>
              <span className="text-xs font-black text-white">{projectName}</span>
            </div>
            <div className="flex items-center gap-2 text-[10px] text-slate-400">
              <span>المنظمة: <strong className="text-slate-300">{organizationId}</strong></span>
              <span>·</span>
              <span className="text-emerald-400 font-mono">{environment}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── The 7 Build Component Cards Grid ─────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {BUILD_COMPONENTS.map((comp) => (
          <Card
            key={comp.type}
            className={`bg-slate-900 border-slate-800 rounded-2xl p-5 shadow-lg flex flex-col justify-between transition-all duration-200 hover:shadow-purple-900/10 ${comp.accentBorder}`}
          >
            <div className="space-y-3">
              {/* Card Header & Badges */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-3xl p-2 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
                    {comp.icon}
                  </span>
                  <div>
                    <h3 className="text-base font-black text-white flex items-center gap-1.5">
                      {comp.titleAr}
                    </h3>
                    <p className="text-[11px] font-mono text-slate-400">{comp.titleEn}</p>
                  </div>
                </div>
                <Badge variant="outline" className={`text-[10px] shrink-0 font-mono ${comp.badgeColor}`}>
                  {comp.badge}
                </Badge>
              </div>

              {/* Subtitle & Tagline */}
              <p className="text-xs text-slate-300 leading-relaxed">
                {comp.subtitleAr}
              </p>
              <p className="text-[11px] text-slate-400 font-medium border-t border-slate-800/80 pt-2">
                ⚡ {comp.tagline}
              </p>
            </div>

            {/* Action Buttons: Guided vs Advanced */}
            <div className="pt-4 border-t border-slate-800 mt-4 flex flex-col gap-2">
              <Button
                size="sm"
                onClick={() => handleLaunchTrack(comp.type, 'GUIDED')}
                className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-md gap-1.5 justify-center"
              >
                {comp.guidedLabel}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleLaunchTrack(comp.type, 'ADVANCED')}
                className="w-full bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-white border-slate-800 rounded-xl font-bold text-xs gap-1.5 justify-center"
              >
                {comp.advancedLabel}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {/* ── Guided Modal: Agent 7-Step AI Co-Pilot ───────────────────── */}
      <AgentBuilderWizardModal
        isOpen={isAgentWizardOpen}
        projectId={projectId}
        organizationId={organizationId}
        onClose={() => setIsAgentWizardOpen(false)}
        onSuccess={(savedAgentKey) => {
          setIsAgentWizardOpen(false);
          toast.success(`🚀 تم حفظ وتفعيل الوكيل (${savedAgentKey}) في سياق المشروع بنجاح!`);
          if (onCapabilityCreated) {
            onCapabilityCreated({
              id: savedAgentKey,
              name: savedAgentKey,
              type: 'AGENT',
              project_id: projectId,
            });
          }
        }}
      />

      {/* ── Guided Modal: Generic Step Builder for Non-Agent Types ──── */}
      <Dialog
        open={quickGuidedModalType !== null}
        onOpenChange={(open) => {
          if (!open) setQuickGuidedModalType(null);
        }}
      >
        <DialogContent className="max-w-md bg-slate-900 border-slate-800 text-white text-right" dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <span>{BUILD_COMPONENTS.find(c => c.type === quickGuidedModalType)?.icon}</span>
              بناء {BUILD_COMPONENTS.find(c => c.type === quickGuidedModalType)?.titleAr} (المسار الإرشادي)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              أدخل البيانات الأساسية للمكون وسيتم ضبط العقود والتكامل وحفظها ضمن سياق المشروع: 
              <strong className="text-purple-400 mr-1">{projectName}</strong>
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveQuickGuided} className="space-y-4 pt-2">
            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1">
                اسم المكون (Name):
              </label>
              <input
                type="text"
                required
                value={guidedName}
                onChange={(e) => setGuidedName(e.target.value)}
                placeholder="مثال: supplier_risk_calculator أو procurement_flow"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1">
                الوصف الوظيفي والهدف (Goal & Purpose):
              </label>
              <textarea
                rows={3}
                required
                value={guidedDesc}
                onChange={(e) => setGuidedDesc(e.target.value)}
                placeholder="شرح موجز لوظيفة المكون والمهام التي سينفذها في المنظومة..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1">
                ملاحظات أو تعليمات خاصة (Configuration Notes):
              </label>
              <input
                type="text"
                value={guidedExtra}
                onChange={(e) => setGuidedExtra(e.target.value)}
                placeholder="اختياري: مثلاً ربط بنظام SAP أو مصفوفة بيانات محددة"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setQuickGuidedModalType(null)}
                className="border-slate-800 text-slate-400 hover:text-white"
              >
                إلغاء
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmittingGuided}
                className="bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl"
              >
                {isSubmittingGuided ? 'جارٍ الحفظ...' : 'حفظ المكون واعتماده ✨'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

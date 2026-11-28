/**
 * Zoon Enterprise AI OS — Project Command Center Overview (UX-01D)
 *
 * Operational Command Center transforming the Developer Overview into an
 * explainable, action-oriented workspace that understands project health,
 * unmasks blockers, and prescribes the deterministic Next Best Action.
 *
 * File Path: src/components/marketplace/workspace/ProjectCommandCenterOverview.tsx
 */

'use client';

import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  FiShield,
  FiCheckCircle,
  FiAlertCircle,
  FiActivity,
  FiLayers,
  FiCpu,
  FiTerminal,
  FiZap,
  FiPlay,
  FiPlus,
  FiArrowLeft,
  FiClock,
  FiDatabase,
  FiBox,
  FiAward,
  FiPackage,
  FiRefreshCw,
  FiExternalLink,
  FiAlertTriangle,
  FiLock,
  FiCheck,
} from 'react-icons/fi';
import {
  ActiveDeveloperProject,
  DeveloperCapabilityItem,
  getProjectSecurityTier,
  SecurityTierEvaluation,
} from '@/domains/developer-platform/project-context-governance';
import {
  calculateProjectHealth,
  evaluateNextBestAction,
  deriveProjectWorkstreams,
  deriveRecentActivity,
  ProjectHealthIndicator,
  NextBestAction,
  ProjectWorkstream,
  ProjectActivityEvent,
} from '@/domains/developer-platform/overview-governance';

export interface ProjectCommandCenterOverviewProps {
  project: ActiveDeveloperProject;
  capabilities: DeveloperCapabilityItem[];
  onNavigatePillar: (
    pillar: 'HOME_PROJECTS' | 'INTEGRATION' | 'BUILD_STUDIO' | 'TEST_RELEASE' | 'SETTINGS_ADVANCED' | 'MARKETPLACE',
    subTab: string,
    legacyTab?: any
  ) => void;
  onOpenNewProjectModal: () => void;
  onOpenWizardA?: () => void;
  onOpenWizardB?: () => void;
  recentTestLog?: any;
  openGaps?: string[];
}

export const ProjectCommandCenterOverview: React.FC<ProjectCommandCenterOverviewProps> = ({
  project,
  capabilities,
  onNavigatePillar,
  onOpenNewProjectModal,
  onOpenWizardA,
  onOpenWizardB,
  recentTestLog,
  openGaps = ['CG-1042'],
}) => {
  // 1. Authoritative Governance Derivations
  const securityTier: SecurityTierEvaluation = React.useMemo(() => {
    return getProjectSecurityTier(project);
  }, [project]);

  const healthIndicators: ProjectHealthIndicator[] = React.useMemo(() => {
    return calculateProjectHealth(project, capabilities, securityTier);
  }, [project, capabilities, securityTier]);

  const nextAction: NextBestAction = React.useMemo(() => {
    return evaluateNextBestAction(project, capabilities, securityTier, openGaps);
  }, [project, capabilities, securityTier, openGaps]);

  const workstreams: ProjectWorkstream[] = React.useMemo(() => {
    return deriveProjectWorkstreams(project, capabilities);
  }, [project, capabilities]);

  const recentActivity: ProjectActivityEvent[] = React.useMemo(() => {
    return deriveRecentActivity(project, capabilities, recentTestLog);
  }, [project, capabilities, recentTestLog]);

  // Handle recommendation click
  const handleExecuteNextAction = () => {
    if (nextAction.targetSubTab === 'WIZARD_A' && onOpenWizardA) {
      onOpenWizardA();
      return;
    }
    if (nextAction.targetSubTab === 'WIZARD_B' && onOpenWizardB) {
      onOpenWizardB();
      return;
    }
    onNavigatePillar(nextAction.targetPillar, nextAction.targetSubTab);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300" dir="rtl">
      {/* ── SECTION A: Project Context Header Bar ────────────────────────── */}
      <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950/80 rounded-3xl p-6 border border-slate-800 shadow-2xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge className="bg-violet-500/20 text-violet-300 border-violet-500/30 text-xs font-bold">
                🏢 {project.organization || 'منظمة غير محددة'}
              </Badge>
              <span className="text-slate-600 font-bold">/</span>
              <span className="text-white text-lg font-black tracking-wide">{project.name}</span>
              <Badge className="bg-slate-800 text-slate-300 border-slate-700 font-mono text-[11px]">
                ID: {project.id}
              </Badge>
            </div>
            <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
              {project.description || 'مشروع برمجي مؤسسي لإدارة وتطوير وكلاء وقدرات الذكاء الاصطناعي.'}
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex flex-col items-end gap-1">
              <span className="text-[10px] text-slate-400 font-bold uppercase">البيئة الحالية (Environment):</span>
              <Badge className="bg-sky-950 text-sky-300 border-sky-800 font-mono text-xs font-bold">
                🛡️ {project.environment || 'Development Sandbox (*-dev)'}
              </Badge>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="text-[10px] text-slate-400 font-bold uppercase">الحالة الأمنية الموثوقة:</span>
              <Badge className={`${securityTier.badgeClass} text-xs font-bold px-3 py-1`}>
                {securityTier.label}
              </Badge>
            </div>
          </div>
        </div>
      </div>

      {/* ── SECTION B: Next Best Action (Hero Recommendation Banner) ─────── */}
      <div
        className={`relative overflow-hidden rounded-3xl border p-6 shadow-2xl transition-all ${
          nextAction.priority === 'BLOCKER'
            ? 'bg-gradient-to-br from-rose-950/70 via-slate-900 to-slate-950 border-rose-500/50 shadow-rose-950/30'
            : nextAction.priority === 'HIGH'
            ? 'bg-gradient-to-br from-amber-950/70 via-slate-900 to-indigo-950 border-amber-500/50 shadow-amber-950/30'
            : 'bg-gradient-to-br from-indigo-950/70 via-slate-900 to-purple-950 border-indigo-500/40 shadow-indigo-950/30'
        }`}
      >
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
          <div className="flex items-start gap-4 flex-1">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center text-3xl shadow-xl shrink-0 ${
                nextAction.priority === 'BLOCKER'
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                  : nextAction.priority === 'HIGH'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
              }`}
            >
              {nextAction.priority === 'BLOCKER' ? '🚫' : nextAction.priority === 'HIGH' ? '⚡' : '🎯'}
            </div>

            <div className="space-y-1.5 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge
                  className={`text-[10px] font-black uppercase ${
                    nextAction.priority === 'BLOCKER'
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse'
                      : nextAction.priority === 'HIGH'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                  }`}
                >
                  {nextAction.badgeText}
                </Badge>
                <span className="text-[11px] text-slate-400 font-bold">
                  الوجهة: <code className="text-indigo-300 font-mono">{nextAction.targetPillar} / {nextAction.targetSubTab}</code>
                </span>
              </div>

              <h3 className="text-xl font-black text-white">{nextAction.title}</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{nextAction.reason}</p>

              <div className="pt-1 flex items-center gap-2 text-[11px] text-slate-400">
                <span className="font-bold text-slate-500">الدليل البرمجي:</span>
                <span className="font-mono text-slate-300">{nextAction.evidence}</span>
              </div>
            </div>
          </div>

          <div className="shrink-0 flex flex-col gap-2 w-full md:w-auto">
            <Button
              onClick={handleExecuteNextAction}
              className={`font-black text-xs py-5 px-6 rounded-2xl shadow-xl transition-all ${
                nextAction.priority === 'BLOCKER'
                  ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-950/60'
                  : nextAction.priority === 'HIGH'
                  ? 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-950/60'
                  : 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white shadow-violet-950/60'
              }`}
            >
              <span>{nextAction.actionLabel}</span>
              <FiArrowLeft className="mr-2" />
            </Button>
            {nextAction.blocking && (
              <span className="text-[10px] text-rose-300 text-center font-bold">
                ⚠️ إجراء حاجز يمنع استكمال المشروع
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── SECTION C: Project Health Indicators (Independent 6 Facets) ──── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <h3 className="text-sm font-black text-slate-300 flex items-center gap-2">
            <FiActivity className="text-sky-400" />
            مؤشرات صحة وجاهزية المشروع (Project Health Matrix)
          </h3>
          <span className="text-[11px] text-slate-500">
            فصل دستوري صارم بين الاتصال التقني والتفويض المؤسسي
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {healthIndicators.map((indicator) => (
            <Card key={indicator.id} className="bg-slate-900/80 border-slate-800 shadow-lg">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold text-slate-300">{indicator.title}</span>
                  <Badge className={`${indicator.badgeClass} text-[10px] font-bold`}>
                    {indicator.label}
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed min-h-[34px]">
                  {indicator.detail}
                </p>
                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px]">
                  <span className="text-slate-500">نطاق الصلاحية:</span>
                  <span
                    className={`font-mono font-bold ${
                      indicator.isProductionReady
                        ? 'text-emerald-400'
                        : indicator.isSandboxOnly
                        ? 'text-sky-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {indicator.isProductionReady ? '✓ Production Authorized' : '🛡️ Sandbox Only (*-dev)'}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* ── SECTION D: Project Workstreams (N:M Multiplicity) ────────────── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <div>
            <h3 className="text-sm font-black text-slate-300 flex items-center gap-2">
              <FiLayers className="text-purple-400" />
              مسارات عمل المشروع (Project Workstreams)
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              يدعم النموذج علاقات N:M (تكاملات متعددة، وكلاء متعددين، وقدرات متنوعة بلا فرض مسار خطي وحيد)
            </p>
          </div>
          <Badge className="bg-slate-800 text-slate-400 border-slate-700 text-[10px]">
            {workstreams.length} مسارات مستقلة
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {workstreams.map((stream) => (
            <div
              key={stream.id}
              className="bg-slate-900/60 border border-slate-800/90 rounded-2xl p-4 space-y-3 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-white">{stream.name}</span>
                  <Badge
                    className={`text-[10px] font-bold ${
                      stream.status === 'ACTIVE'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        : stream.status === 'PENDING'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        : 'bg-slate-800 text-slate-500 border-slate-700'
                    }`}
                  >
                    {stream.summary}
                  </Badge>
                </div>

                <div className="space-y-2 mt-3">
                  {stream.items.length === 0 ? (
                    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/50 text-center text-[11px] text-slate-500">
                      لا توجد عناصر في هذا المسار بعد.
                    </div>
                  ) : (
                    stream.items.slice(0, 3).map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div className="truncate">
                          <p className="text-xs font-bold text-slate-200 truncate">{item.name}</p>
                          <p className="text-[10px] text-slate-500 truncate">{item.detail}</p>
                        </div>
                        <Badge className={`${item.badgeClass} text-[9px] font-bold shrink-0`}>
                          {item.status}
                        </Badge>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800/60 flex items-center justify-end">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (stream.type === 'INTEGRATIONS') onNavigatePillar('INTEGRATION', 'CONNECTIONS');
                    else if (stream.type === 'CAPABILITIES') onNavigatePillar('BUILD_STUDIO', 'BUILD_ALL');
                    else if (stream.type === 'AGENTS') onNavigatePillar('BUILD_STUDIO', 'AGENTS');
                    else if (stream.type === 'WORKFLOWS') onNavigatePillar('BUILD_STUDIO', 'WORKFLOWS');
                    else if (stream.type === 'TESTS') onNavigatePillar('TEST_RELEASE', 'TEST_RUN');
                    else if (stream.type === 'RELEASES') onNavigatePillar('TEST_RELEASE', 'CERTIFICATION');
                  }}
                  className="text-xs text-indigo-400 hover:text-indigo-300 font-bold p-1 h-auto"
                >
                  إدارة المسار ←
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── SECTION E: Quick Actions & Workstream Shortcuts ──────────────── */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-5 space-y-4">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
          <FiZap className="text-amber-400" /> الإجراءات السريعة في مساحة المطور (Quick Shortcuts)
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Button
            onClick={() => onNavigatePillar('INTEGRATION', 'CONNECTIONS')}
            variant="outline"
            className="bg-slate-950 border-slate-800 hover:border-sky-500/50 hover:bg-sky-950/20 text-slate-200 text-xs py-5 rounded-xl font-bold flex items-center justify-center gap-2 shadow"
          >
            <FiDatabase className="text-sky-400" />
            + إضافة اتصال مؤسسي
          </Button>

          <Button
            onClick={() => onNavigatePillar('BUILD_STUDIO', 'BUILD_ALL')}
            variant="outline"
            className="bg-slate-950 border-slate-800 hover:border-purple-500/50 hover:bg-purple-950/20 text-slate-200 text-xs py-5 rounded-xl font-bold flex items-center justify-center gap-2 shadow"
          >
            <FiLayers className="text-purple-400" />
            + تصميم قدرة جديدة
          </Button>

          <Button
            onClick={() => onNavigatePillar('TEST_RELEASE', 'TEST_RUN')}
            variant="outline"
            className="bg-slate-950 border-slate-800 hover:border-emerald-500/50 hover:bg-emerald-950/20 text-slate-200 text-xs py-5 rounded-xl font-bold flex items-center justify-center gap-2 shadow"
          >
            <FiPlay className="text-emerald-400" />
            🧪 تشغيل محاكاة الساندبوكس
          </Button>

          <Button
            onClick={() => onNavigatePillar('MARKETPLACE', 'DISCOVERY')}
            variant="outline"
            className="bg-slate-950 border-slate-800 hover:border-amber-500/50 hover:bg-amber-950/20 text-slate-200 text-xs py-5 rounded-xl font-bold flex items-center justify-center gap-2 shadow"
          >
            <FiBox className="text-amber-400" />
            🛒 استكشاف سوق المكونات
          </Button>
        </div>
      </div>

      {/* ── SECTION F: Recent Project Activity (Scoped Timeline) ─────────── */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <h3 className="text-sm font-black text-slate-300 flex items-center gap-2">
            <FiClock className="text-indigo-400" />
            سجل النشاط التشغيلي الحديث (Project Activity Log)
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            مقيد بمشروع ({project.name}) · بيئة ({project.environment})
          </span>
        </div>

        <div className="space-y-3">
          {recentActivity.slice(0, 5).map((event) => (
            <div
              key={event.id}
              className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 flex items-start justify-between gap-3 text-xs"
            >
              <div className="flex items-start gap-3">
                <span className="text-base mt-0.5">
                  {event.type === 'AUTHORIZATION'
                    ? '🛡️'
                    : event.type === 'INTEGRATION'
                    ? '🔌'
                    : event.type === 'RELEASE'
                    ? '🚀'
                    : event.type === 'TEST'
                    ? '🧪'
                    : '🧩'}
                </span>
                <div className="space-y-1">
                  <p className="font-bold text-white">{event.title}</p>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{event.description}</p>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1 shrink-0">
                <Badge className="bg-slate-900 text-slate-400 border-slate-800 font-mono text-[9px]">
                  {event.environment}
                </Badge>
                <span className="text-[10px] text-slate-500 font-mono">
                  {event.timestamp ? new Date(event.timestamp).toLocaleDateString('ar-EG') : 'الآن'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

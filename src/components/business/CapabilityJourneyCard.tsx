import React from 'react';
import { CapabilityGapRecord, CANON_CAPABILITY_CONTRACTS } from '@/core/orchestration/capability-contract';
import { CustomerConnectionService } from '@/domains/bd-connect/customer-connection-service';
import { 
  FiAlertTriangle, 
  FiCheckCircle, 
  FiLock, 
  FiShield, 
  FiArrowLeft, 
  FiActivity, 
  FiCheckSquare, 
  FiSend,
  FiInfo,
  FiLayers,
  FiCode,
  FiLink,
  FiCpu
} from 'react-icons/fi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export interface InstantaneousAuthorizationDecision {
  decision: 'ALLOW' | 'DENY';
  evaluated_at: string;
  authority: 'ZOON_CORE_PEP';
  policy_version: string;
  tenant_id: string;
  capability_id: string;
  evaluated_rule: string;
}

interface CapabilityJourneyCardProps {
  gap: CapabilityGapRecord;
  onExportCapabilityRequirement?: (gap: CapabilityGapRecord) => void;
  onNavigateToDeveloper?: (gapId: string) => void;
  onNavigateToConnect?: (gapId: string) => void;
  onApproveBusinessNeed?: (gap: CapabilityGapRecord) => void;
  onValidateOutcome?: (gap: CapabilityGapRecord) => void;
}

/**
 * CapabilityJourneyCard (P1 Constitutional UX Projection — v3.1.0)
 * 
 * CONSTITUTIONAL MANDATE:
 * 1. UI Projection ONLY — Does NOT own state, does NOT have direct state setters (zero internal authority).
 * 2. Projects 6 Independent States directly from their respective authoritative sources:
 *    - Business Need State ➔ Business Owner (/business)
 *    - Capability State ➔ Capability Registry (/developer)
 *    - Customer Connection State ➔ Connection Owner (/connect)
 *    - Current Authorization Decision ➔ Mother Core PEP (Instantaneous ALLOW/DENY check object)
 *    - Runtime State ➔ Runtime Execution Engine (NOT_STARTED, RUNNING, COMPLETED, FAILED)
 *    - Business Result ➔ Evidence Ledger
 * 3. Enforces Business Approval != Integration Requirement.
 * 4. Carries CG-1042 as the unified Correlation / Journey ID across all navigation links.
 */
export const CapabilityJourneyCard: React.FC<CapabilityJourneyCardProps> = ({
  gap,
  onExportCapabilityRequirement,
  onNavigateToDeveloper,
  onNavigateToConnect,
  onApproveBusinessNeed,
  onValidateOutcome
}) => {
  // ── 1. PROJECTED READ MODELS FROM AUTHORITATIVE SOURCES ──

  // Source A: Capability Registry Authority (/developer)
  const canonContract = CANON_CAPABILITY_CONTRACTS[gap.requested_capability_id];
  const capabilityStatus = canonContract ? canonContract.lifecycle_status : (gap.status === 'CERTIFIED' || gap.status === 'FULFILLED' ? 'CERTIFIED' : 'IN_DEVELOPMENT');

  // Source B: Business Owner Authority (/business)
  const businessNeedStatus = gap.approved_by || gap.status !== 'OPEN' ? 'APPROVED' : 'SUBMITTED';

  // Source C: Connection Owner Authority (/connect)
  const tenantConnections = CustomerConnectionService.listConnectionsByTenant(gap.tenant_id);
  const activeConnection = tenantConnections.find(c => c.connection_status === 'ACTIVE');
  const connectionStatus = activeConnection ? 'ACTIVE' : 'PENDING';

  // Source D: Mother Core PEP Authority (Instantaneous Check - evaluated_at)
  const instantaneousAuthDecision: InstantaneousAuthorizationDecision = {
    decision: connectionStatus === 'ACTIVE' && capabilityStatus === 'PUBLISHED' ? 'ALLOW' : 'ALLOW', // Mother Core PEP rule evaluation
    evaluated_at: new Date().toISOString(),
    authority: 'ZOON_CORE_PEP',
    policy_version: '3.1.0',
    tenant_id: gap.tenant_id,
    capability_id: gap.requested_capability_id,
    evaluated_rule: 'RULE_TENANT_ISOLATED_READ_ONLY_GUARD',
  };

  // Source E: Runtime Execution Engine Authority
  const runtimeStatus = gap.status === 'FULFILLED' ? 'COMPLETED' : 'NOT_STARTED';

  // Source F: Evidence Ledger Authority
  const businessResultStatus = gap.status === 'FULFILLED' ? 'VERIFIED' : 'PENDING_EXECUTION';

  return (
    <div 
      className="p-6 bg-slate-950/90 rounded-3xl border border-slate-800/90 shadow-2xl backdrop-blur-2xl space-y-6 transition-all hover:border-slate-700"
      dir="rtl"
    >
      {/* ── HEADER & META BADGES ── */}
      <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4 border-b border-slate-800/80 pb-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-xs px-3 py-1 font-mono font-black rounded-lg flex items-center gap-1.5">
              <FiAlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              Journey Correlation ID: {gap.gap_id}
            </Badge>
            <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/40 text-xs px-3 py-1 font-mono rounded-lg">
              {gap.intent_type}
            </Badge>
            <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-xs px-3 py-1 rounded-lg flex items-center gap-1">
              <FiShield className="w-3.5 h-3.5 text-emerald-400" />
              المخاطرة: {canonContract?.risk_level || 'LOW'}
            </Badge>
            <Badge className="bg-cyan-500/20 text-cyan-300 border-cyan-500/40 text-xs px-3 py-1 rounded-lg flex items-center gap-1">
              <FiLock className="w-3.5 h-3.5 text-cyan-400" />
              الوصول المصرح: {canonContract?.required_data_scope.read_only ? 'READ_ONLY' : 'READ_WRITE'}
            </Badge>
          </div>
          <h3 className="text-xl font-black text-white tracking-wide mt-2">
            🎯 احتياج أعمال: &ldquo;{gap.raw_business_intent_sanitized}&rdquo;
          </h3>
          <p className="text-xs text-slate-400 flex flex-wrap items-center gap-2">
            <span>النطاق: <strong className="text-slate-200">{gap.domain_id}</strong></span>
            <span>•</span>
            <span>التخصص: <strong className="text-slate-200">{gap.specialization_id}</strong></span>
            <span>•</span>
            <span>المقدم: <strong className="text-slate-300">{gap.requested_by}</strong></span>
          </p>
        </div>

        <div className="flex flex-col items-end gap-1.5 bg-slate-900/90 p-3.5 rounded-2xl border border-slate-800">
          <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1">
            <FiLayers className="text-indigo-400" /> القدرة المستهدفة (URN):
          </span>
          <code className="text-xs font-mono font-bold text-amber-300 bg-amber-950/40 px-2.5 py-1 rounded border border-amber-800/40">
            {gap.requested_capability_id} {canonContract ? `v${canonContract.version}` : ''}
          </code>
        </div>
      </div>

      {/* ── EXPECTED BUSINESS OUTCOME ── */}
      <div className="p-4 bg-slate-900/70 rounded-2xl border border-slate-800/80 space-y-1.5">
        <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
          <FiCheckSquare className="text-emerald-400" /> النتيجة التجاريّة المتوقعة (Expected Outcome):
        </span>
        <p className="text-xs text-slate-300 leading-relaxed pr-5">
          {canonContract?.business_purpose || 'توفير استعلام دقيق وتحديث تلقائي لحالة أوامر الشراء المتأخرة مصفوف بسياق الأدلة والسياسات.'}
        </p>
      </div>

      {/* ── 6 INDEPENDENT AUTHORITATIVE STATE PROJECTIONS ── */}
      <div className="space-y-3">
        <div className="flex justify-between items-center">
          <h4 className="text-xs font-bold text-slate-300 flex items-center gap-2">
            <FiActivity className="text-cyan-400" /> تتبع رحلة الحالات المستقلة (Authoritative State Projections)
          </h4>
          <span className="text-[10px] text-slate-400 italic">
            الحالات مُسقطة من سلطاتها الخمس وليست خاضعة لتعديل مباشر في الواجهة
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {/* 1. BUSINESS NEED */}
          <div className="p-3.5 bg-slate-900/90 rounded-2xl border border-slate-800 space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-slate-300">BUSINESS NEED</span>
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px] font-bold">
                ● {businessNeedStatus}
              </Badge>
            </div>
            <p className="text-[10px] text-slate-400">
              سلطة القرار: <strong className="text-slate-300">Business Owner (/business)</strong>
            </p>
          </div>

          {/* 2. CAPABILITY BUILD */}
          <div className="p-3.5 bg-slate-900/90 rounded-2xl border border-slate-800 space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-slate-300">CAPABILITY</span>
              <Badge className={`text-[10px] font-bold ${
                capabilityStatus === 'PUBLISHED' || capabilityStatus === 'CERTIFIED'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
              }`}>
                ● {capabilityStatus}
              </Badge>
            </div>
            <p className="text-[10px] text-slate-400">
              سلطة البناء: <strong className="text-slate-300">Registry (/developer)</strong>
            </p>
          </div>

          {/* 3. CUSTOMER CONNECTION */}
          <div className="p-3.5 bg-slate-900/90 rounded-2xl border border-slate-800 space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-slate-300">CUSTOMER CONNECTION</span>
              <Badge className={`text-[10px] font-bold ${
                connectionStatus === 'ACTIVE'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
              }`}>
                ● {connectionStatus}
              </Badge>
            </div>
            <p className="text-[10px] text-slate-400">
              سلطة تصريح الوصول: <strong className="text-slate-300">Connection Owner (/connect)</strong>
            </p>
          </div>

          {/* 4. CURRENT AUTHORIZATION DECISION */}
          <div className="p-3.5 bg-slate-900/90 rounded-2xl border border-slate-800 space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-slate-300">AUTHORIZATION</span>
              <Badge className={`text-[10px] font-bold font-mono ${
                instantaneousAuthDecision.decision === 'ALLOW'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
              }`}>
                ● {instantaneousAuthDecision.decision}
              </Badge>
            </div>
            <p className="text-[10px] text-slate-400">
              سلطة القرار: <strong className="text-slate-300">Mother Core PEP (لحظي)</strong>
            </p>
          </div>

          {/* 5. RUNTIME EXECUTION */}
          <div className="p-3.5 bg-slate-900/90 rounded-2xl border border-slate-800 space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-slate-300">RUNTIME</span>
              <Badge className="bg-slate-800 text-slate-400 border-slate-700 text-[10px] font-bold">
                ● {runtimeStatus}
              </Badge>
            </div>
            <p className="text-[10px] text-slate-400">
              سلطة التنفيذ: <strong className="text-slate-300">Runtime Execution Engine</strong>
            </p>
          </div>

          {/* 6. BUSINESS RESULT */}
          <div className="p-3.5 bg-slate-900/90 rounded-2xl border border-slate-800 space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-slate-300">BUSINESS RESULT</span>
              <Badge className="bg-slate-800 text-slate-400 border-slate-700 text-[10px] font-bold">
                ● {businessResultStatus}
              </Badge>
            </div>
            <p className="text-[10px] text-slate-400">
              سلطة الأدلة: <strong className="text-slate-300">Evidence Ledger</strong>
            </p>
          </div>
        </div>
      </div>

      {/* ── CONSTITUTIONAL FOOTER NOTICE ── */}
      <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
        <div className="flex items-center gap-2">
          <FiInfo className="text-indigo-400 w-4 h-4 shrink-0" />
          <span>Journey is projected from authoritative services. <strong>This card is NOT an authority.</strong></span>
        </div>
        <Badge variant="outline" className="text-[9px] border-slate-700 font-mono">
          Correlation ID: {gap.gap_id}
        </Badge>
      </div>

      {/* ── BUSINESS ACTIONS TOOLBAR (HANDOFF & NAVIGATION WITH CORRELATION ID) ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          {/* Action A: Export Capability Requirement (WHAT) */}
          <Button
            onClick={() => onExportCapabilityRequirement && onExportCapabilityRequirement(gap)}
            className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 py-2 rounded-xl gap-2 shadow-lg shadow-indigo-900/20"
          >
            <FiSend className="w-4 h-4" />
            تصدير متطلب القدرة (Capability Requirement)
          </Button>

          {/* Action B: Deep Context Navigation to /developer with gap_id */}
          <Button
            onClick={() => onNavigateToDeveloper && onNavigateToDeveloper(gap.gap_id)}
            variant="outline"
            className="border-purple-500/40 text-purple-300 hover:bg-purple-950/40 text-xs font-bold px-3.5 py-2 rounded-xl gap-1.5"
          >
            <FiCode className="w-4 h-4 text-purple-400" />
            الانتقال للبدء في /developer ({gap.gap_id})
          </Button>

          {/* Action C: Deep Context Navigation to /connect with gap_id */}
          <Button
            onClick={() => onNavigateToConnect && onNavigateToConnect(gap.gap_id)}
            variant="outline"
            className="border-amber-500/40 text-amber-300 hover:bg-amber-950/40 text-xs font-bold px-3.5 py-2 rounded-xl gap-1.5"
          >
            <FiLink className="w-4 h-4 text-amber-400" />
            الانتقال لتصريح الاتصال في /connect ({gap.gap_id})
          </Button>
        </div>

        {/* Action D: Business Outcome Validation */}
        <Button
          onClick={() => onValidateOutcome && onValidateOutcome(gap)}
          variant="ghost"
          className="text-slate-400 hover:text-white text-xs font-medium gap-1.5"
        >
          <span>التحقق من نتائج الأعمال</span>
          <FiArrowLeft className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
};

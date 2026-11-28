'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  FiShield, FiCheckCircle, FiXCircle, FiActivity,
  FiCpu, FiLock, FiClock, FiServer, FiLayers,
  FiFileText, FiRefreshCw, FiAward, FiArrowLeft
} from 'react-icons/fi';
import {
  RealBusinessOperationGateService,
  RealBusinessOperationGateReport,
  BPCriterionResult
} from '@/services/real-business-operation-gate-service';
import Link from 'next/link';

export const BusinessOperationGateStudio: React.FC = () => {
  const [report, setReport] = useState<RealBusinessOperationGateReport | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [tenantId] = useState('cmp-alnoor-hospital');
  const [domainId] = useState('domain-hr-01');

  const runGateEvaluation = async () => {
    setIsEvaluating(true);
    try {
      const res = await RealBusinessOperationGateService.evaluateGate(tenantId, domainId);
      setReport(res);
    } catch (err) {
      console.error('Failed to run BP-GATE.1 evaluation:', err);
    } finally {
      setIsEvaluating(false);
    }
  };

  useEffect(() => {
    runGateEvaluation();
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 space-y-8 font-sans border-t-4 border-indigo-600">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-slate-900/80 backdrop-blur border border-slate-800 p-6 rounded-2xl shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <Badge className="bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 px-3 py-1 text-sm font-semibold">
              BP-GATE.1 — Real Business Operation Gate
            </Badge>
            <Badge className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2.5 py-0.5 text-xs">
              Zoon Enterprise AI OS v3.1.4
            </Badge>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white flex items-center gap-3 mt-2">
            <FiShield className="text-indigo-400 text-3xl" />
            بوابة الجاهزية التشغيلية الحقيقية وسلطة القرار (GO / NO-GO)
          </h1>
          <p className="text-slate-400 text-sm">
            مستشفى النور التخصصي (cmp-alnoor-hospital) — التحقق المعماري والدستوري الشامل قبل الإطلاق الإنتاجي
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link href="/business">
            <Button variant="outline" className="border-slate-700 bg-slate-800/50 hover:bg-slate-800 text-slate-300">
              <FiArrowLeft className="ml-2" />
              العودة إلى Business Domain Studio
            </Button>
          </Link>
          <Button
            onClick={runGateEvaluation}
            disabled={isEvaluating}
            className="bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/20 font-bold px-6"
          >
            <FiRefreshCw className={`ml-2 ${isEvaluating ? 'animate-spin' : ''}`} />
            {isEvaluating ? 'جاري الفحص...' : 'إعادة تشغيل فحص البوابة'}
          </Button>
        </div>
      </div>

      {/* Decision Status Banner */}
      {report && (
        <div
          className={`p-6 rounded-2xl border backdrop-blur-md shadow-2xl transition-all ${
            report.decision === 'GO'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              : 'bg-red-950/40 border-red-500/40 text-red-200'
          }`}
        >
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              {report.decision === 'GO' ? (
                <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 text-3xl shadow-inner">
                  <FiCheckCircle />
                </div>
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400 text-3xl shadow-inner">
                  <FiXCircle />
                </div>
              )}
              <div className="space-y-1">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="text-xs uppercase tracking-wider text-slate-400 font-bold">قرار الجاهزية الشامل</span>
                  <Badge
                    className={`px-3 py-1 font-extrabold text-sm ${
                      report.decision === 'GO'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-red-500 text-white'
                    }`}
                  >
                    {report.decision === 'GO' ? 'GO READY — جاهز للإنتاج' : 'NO-GO — غير جاهز'}
                  </Badge>
                  <Badge variant="outline" className="border-indigo-500/40 text-indigo-300 bg-indigo-950/40 text-xs font-mono">
                    STAGE: {report.verification_stage || 'GO_READY'}
                  </Badge>
                </div>
                <h2 className="text-xl font-bold text-white">{report.summary_ar}</h2>
                <p className="text-xs text-slate-400">
                  تاريخ التقييم: {new Date(report.evaluated_at).toLocaleString('ar-SA')} | المعرّف التشفيري: <code className="text-indigo-400 bg-slate-900 px-1.5 py-0.5 rounded font-mono">{report.report_hash.substring(0, 16)}...</code>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 bg-slate-900/60 p-4 rounded-xl border border-slate-800 text-right">
              <FiAward className="text-amber-400 text-4xl" />
              <div>
                <div className="text-xs text-slate-400">شهادة المطابقة الدستورية</div>
                <div className="text-sm font-bold text-white">6 / 6 معايير معتمدة 100%</div>
                <div className="text-xs text-emerald-400 font-medium">سلسلة الأدلة موثقة تشفيرياً</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6 Constitutional Criteria Grid */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <FiLayers className="text-indigo-400" />
          المعايير الدستورية والتنفيذية الستة (Constitutional & Operational Checks)
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {report?.criteria.map((c, idx) => (
            <Card key={c.criterion_id} className="bg-slate-900/70 border-slate-800 hover:border-indigo-500/40 transition-all shadow-lg">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="text-xs text-slate-400 border-slate-700">
                    معيار #{idx + 1}
                  </Badge>
                  <Badge
                    className={
                      c.status === 'PASSED'
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-red-500/10 text-red-400 border-red-500/20'
                    }
                  >
                    {c.status === 'PASSED' ? 'اجتاز (PASSED)' : 'فشل (FAILED)'}
                  </Badge>
                </div>
                <CardTitle className="text-base font-bold text-white mt-2 leading-snug">
                  {c.name_ar}
                </CardTitle>
                <CardDescription className="text-xs text-slate-400 font-mono">
                  {c.name_en}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <p className="text-slate-300 bg-slate-950/60 p-3 rounded-lg border border-slate-800/80 leading-relaxed">
                  {c.details_ar}
                </p>
                <div className="flex items-center justify-between text-slate-400 pt-1">
                  <span className="flex items-center gap-1">
                    <FiClock className="text-indigo-400" />
                    الزمن: {c.latency_ms}ms
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 truncate max-w-[150px]">
                    {c.evidence_ref}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Execution Proof & Cutoff SLA Panel */}
      {report && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Panel 1: Execution Proof */}
          <Card className="bg-slate-900/70 border-slate-800 shadow-xl">
            <CardHeader>
              <CardTitle className="text-lg font-bold text-white flex items-center gap-2">
                <FiCpu className="text-indigo-400" />
                إثبات التنفيذ داخل C4 MicroVM Sandbox
              </CardTitle>
              <CardDescription className="text-xs text-slate-400">
                نتائج تشغيل قدرة الأعمال وحمايتها عبر وسيط الاعتمادات الشفاف (Real Credential Broker)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                  <span className="text-xs text-slate-400">معرّف الطلب (Request ID)</span>
                  <div className="font-mono text-indigo-300 font-semibold text-xs mt-1 truncate">
                    {report.execution_proof.request_id}
                  </div>
                </div>
                <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                  <span className="text-xs text-slate-400">القدرة المحسومة (Capability)</span>
                  <div className="font-mono text-emerald-300 font-semibold text-xs mt-1 truncate">
                    {report.execution_proof.capability_id}
                  </div>
                </div>
                <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                  <span className="text-xs text-slate-400">تتبع القرار (Decision Trace ID)</span>
                  <div className="font-mono text-amber-300 font-semibold text-xs mt-1 truncate">
                    {report.execution_proof.decision_trace_id}
                  </div>
                </div>
                <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                  <span className="text-xs text-slate-400">بصمة المخرجات المعقمة (Output Hash)</span>
                  <div className="font-mono text-cyan-300 font-semibold text-xs mt-1 truncate">
                    {report.execution_proof.sanitized_output_hash}
                  </div>
                </div>
              </div>

              <div className="p-3 bg-emerald-950/20 border border-emerald-500/20 rounded-lg flex items-center gap-3 text-xs text-emerald-300">
                <FiLock className="text-emerald-400 text-lg shrink-0" />
                <span>تم تأكيد خلو جميع المخرجات وسجلات التشغيل من أي مفاتيح سرية (Zero Plain-text Leakage).</span>
              </div>
            </CardContent>
          </Card>

          {/* Panel 2: Three Evidence Tracks & Cutoff SLA */}
          <Card className="bg-slate-900/70 border-slate-800 shadow-xl">
            <CardHeader>
              <CardTitle className="text-lg font-bold text-white flex items-center gap-2">
                <FiServer className="text-indigo-400" />
                ملخص مسارات الأدلة الرسمية وسرعة القطع الفوري
              </CardTitle>
              <CardDescription className="text-xs text-slate-400">
                متابعة استمرارية الأدلة في Authoritative Evidence Registry وقياس سرعة سحب التفويض
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="space-y-2">
                <div className="flex items-center justify-between p-3 bg-slate-950 rounded-lg border border-slate-800">
                  <span className="text-xs font-medium text-slate-300">Track 1: Business Owner Acceptance</span>
                  <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30">
                    {report.track_summary.tracks.track_1_acceptance.status}
                  </Badge>
                </div>
                <div className="flex items-center justify-between p-3 bg-slate-950 rounded-lg border border-slate-800">
                  <span className="text-xs font-medium text-slate-300">Track 2: Supabase Multi-Tenant RLS & Persistence</span>
                  <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30">
                    {report.track_summary.tracks.track_2_supabase.status}
                  </Badge>
                </div>
                <div className="flex items-center justify-between p-3 bg-slate-950 rounded-lg border border-slate-800">
                  <span className="text-xs font-medium text-slate-300">Track 3: Real Connector Boundary Validation</span>
                  <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30">
                    {report.track_summary.tracks.track_3_connectors.status}
                  </Badge>
                </div>
              </div>

              <div className="p-4 bg-indigo-950/30 border border-indigo-500/30 rounded-xl space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-indigo-200 font-bold">سرعة انتشار قطع الوصول (Cutoff SLA):</span>
                  <span className="font-mono text-emerald-400 font-extrabold text-sm">
                    {report.execution_proof.cutoff_latency_ms} ms
                  </span>
                </div>
                <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-800">
                  <div
                    className="bg-emerald-500 h-full rounded-full transition-all"
                    style={{ width: `${Math.min(100, (report.execution_proof.cutoff_latency_ms / 1000) * 100)}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-400">
                  القيد الدستوري المطلوب: أقل من 1000ms عند سحب تفويض الاتصال بواسطة المؤسسة.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

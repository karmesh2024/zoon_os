'use client';

import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Code, Database, Globe, FileText, Edit3, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';

export function KnowledgeCards({ sources, onRefresh }: { sources: any; onRefresh?: () => void }) {
  const [showConstitutionModal, setShowConstitutionModal] = useState(false);
  const [antiHallucinationText, setAntiHallucinationText] = useState(
    sources?.globalRules?.antiHallucination || 'محظور صارماً: لا تخترع أو تُؤلف أي أرقام أو أسعار ما لم تكن مستخرجة من نتائج الأدوات الفعلية.'
  );
  const [complianceText, setComplianceText] = useState(
    sources?.globalRules?.compliance || 'الدستور العام: يُمنع تعديل أو حذف أي سجلات مالية بدون صريح موافقة الباك إند والمشرف.'
  );
  const [saving, setSaving] = useState(false);

  if (!sources) return null;

  const handleSaveConstitution = async () => {
    setSaving(true);
    try {
      // 1. حفظ قاعدة حظر الهلوسة
      const res1 = await fetch('/api/admin/knowledge-vault/constitution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ruleKey: 'anti_hallucination_core',
          title: 'حظر الهلوسة والتخمين المالي',
          category: 'anti_hallucination',
          content: antiHallucinationText.trim(),
          severity: 'blocked',
        }),
      });

      // 2. حفظ قاعدة الامتثال
      const res2 = await fetch('/api/admin/knowledge-vault/constitution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ruleKey: 'compliance_deny_default',
          title: 'حوكمة Deny Default والصلاحيات',
          category: 'compliance',
          content: complianceText.trim(),
          severity: 'blocked',
        }),
      });

      const json1 = await res1.json();
      const json2 = await res2.json();

      if (json1.success && json2.success) {
        toast.success('تم تحديث ونشر قواعد الدستور العام الموحد بـ Supabase DB بنجاح! 🏆');
        setShowConstitutionModal(false);
        if (onRefresh) onRefresh();
      } else {
        toast.error('فشل تحديث قواعد الدستور العام');
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6" dir="rtl">
      {/* ── 1. Hard Code Matrix ── */}
      <Card className="border-l-4 border-l-blue-500 shadow-sm bg-white">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-800">
            <Code className="w-5 h-5 text-blue-500" />
            Hard Code Matrix
          </CardTitle>
          <p className="text-xs text-slate-400 font-mono">role-tool-matrix.ts — TypeScript</p>
          <p className="text-xs text-slate-500 mt-1">
            🔒 غير قابل للتعديل من الواجهة — يتطلب مراجعة برمجة الكود
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <span className="text-xs font-semibold text-slate-600 block mb-2">
              الأدوات المسموحة المعتمدة ({sources.hardCode?.tools?.length || 0}):
            </span>
            <div className="flex flex-wrap gap-1">
              {sources.hardCode?.tools?.length > 0 ? (
                sources.hardCode.tools.map((t: string) => (
                  <Badge key={t} variant="secondary" className="text-xs font-mono bg-blue-50 text-blue-700 border-blue-200">
                    {t}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-slate-400 italic">لا توجد أدوات (وضع Fail-Closed الحصين)</span>
              )}
            </div>
          </div>

          <div className="space-y-2 text-xs border-t pt-3">
            <div className="flex justify-between items-center">
              <span className="text-slate-600">الحد الأقصى للسجلات:</span>
              <span className="font-mono font-bold text-slate-800">{sources.hardCode?.maxRecords ?? 30}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-600">عتبة التوجيه الدنيا:</span>
              <span className="font-mono font-bold text-slate-800">{sources.hardCode?.minThreshold ?? 0.8}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-600">يتطلب موافقة بشرية صريحة:</span>
              <Badge variant={sources.hardCode?.requiresApproval ? 'destructive' : 'outline'} className="text-xs">
                {sources.hardCode?.requiresApproval ? '✓ نعم (HITL)' : '✗ لا'}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── 2. Role Knowledge (DB) ── */}
      <Card className="border-l-4 border-l-amber-500 shadow-sm bg-white">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-800">
            <Database className="w-5 h-5 text-amber-500" />
            Role Knowledge (DB)
          </CardTitle>
          <p className="text-xs text-slate-400 font-mono">agent_metadata_catalog + knowledge_vault</p>
          <p className="text-xs text-amber-600 font-medium mt-1">
            v{sources.roleDB?.current_version || 1} — قابل للتعديل والتغذية
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <span className="text-xs font-semibold text-slate-600 block mb-1">SOP وتوجيه الدور:</span>
            <div className="h-28 overflow-y-auto rounded-lg bg-slate-50 p-2.5 border border-slate-200">
              <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                {sources.roleDB?.sop || 'لا يوجد SOP مخصص حالياً'}
              </p>
            </div>
          </div>

          <div className="flex justify-between items-center text-xs border-t pt-3">
            <span className="text-slate-600">RAG Threshold الحالي:</span>
            <Badge
              variant={sources.roleDB?.rag_threshold < 0.65 ? 'destructive' : 'default'}
              className="font-mono text-xs px-2.5"
            >
              {(sources.roleDB?.rag_threshold || 0.75).toFixed(2)}
              {sources.roleDB?.rag_threshold < 0.65 && ' ⚠️ منخفض'}
            </Badge>
          </div>

          {/* المستندات المرفوعة */}
          {sources.knowledgeDocs?.length > 0 && (
            <div>
              <span className="text-xs font-semibold text-slate-600 block mb-2">
                <FileText className="w-3.5 h-3.5 inline ml-1 text-amber-600" />
                المستندات المرفوعة ({sources.knowledgeDocs.length}):
              </span>
              <div className="space-y-1">
                {sources.knowledgeDocs.slice(0, 3).map((doc: any) => (
                  <div key={doc.id} className="flex justify-between items-center text-xs bg-slate-50 rounded p-1.5 border border-slate-200">
                    <span className="text-slate-700 truncate max-w-[170px]">{doc.title}</span>
                    <Badge variant="outline" className="text-[10px] px-1 font-mono">
                      {doc.file_type}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── 3. Global Constitution ── */}
      <Card className="border-l-4 border-l-emerald-500 shadow-sm bg-white">
        <CardHeader className="pb-3 flex flex-row items-start justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-800">
              <Globe className="w-5 h-5 text-emerald-500" />
              Global Constitution
            </CardTitle>
            <p className="text-xs text-slate-400 font-mono">global_constitution_rules — Supabase DB</p>
            <p className="text-xs text-emerald-600 font-bold mt-1">
              🏆 الكلمة الأخيرة دائماً — تُلغي أي توجيه متعارض
            </p>
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowConstitutionModal(true)}
            className="text-xs h-8 gap-1.5 text-emerald-700 border-emerald-300 bg-emerald-50 hover:bg-emerald-100 font-semibold"
          >
            <Edit3 className="w-3.5 h-3.5" />
            تعديل
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          <div>
            <span className="text-xs font-semibold text-slate-600 block mb-1">
              حظر الهلوسة (Anti-Hallucination Guard):
            </span>
            <p className="text-xs text-slate-700 bg-emerald-50/50 p-2.5 rounded-lg border border-emerald-200 leading-relaxed font-sans">
              {sources.globalRules?.antiHallucination || 'محمي بالكود والداتابيز'}
            </p>
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-600 block mb-1">الامتثال المالي والتنظيمي:</span>
            <p className="text-xs text-slate-700 bg-emerald-50/50 p-2.5 rounded-lg border border-emerald-200 leading-relaxed font-sans">
              {sources.globalRules?.compliance || 'محمي بالكود والداتابيز'}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Modal تعديل الدستور العام */}
      {showConstitutionModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-2xl max-w-2xl w-full flex flex-col shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-emerald-600" />
                تعديل وتحديث قواعد الدستور العام (Global Constitution Rules)
              </h3>
              <Button variant="ghost" size="sm" onClick={() => setShowConstitutionModal(false)}>
                ✕
              </Button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  1. قاعدة حظر الهلوسة والتخمين المالي (Anti-Hallucination Core):
                </label>
                <textarea
                  rows={3}
                  value={antiHallucinationText}
                  onChange={(e) => setAntiHallucinationText(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 font-sans text-slate-800 font-medium leading-relaxed"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  2. قاعدة الامتثال المالي وتأمين Deny Default:
                </label>
                <textarea
                  rows={3}
                  value={complianceText}
                  onChange={(e) => setComplianceText(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 font-sans text-slate-800 font-medium leading-relaxed"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t pt-3">
              <Button variant="outline" size="sm" onClick={() => setShowConstitutionModal(false)} className="text-xs">
                إلغاء
              </Button>
              <Button
                size="sm"
                onClick={handleSaveConstitution}
                disabled={saving}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                {saving ? 'جاري الحفظ والتحديث...' : 'حفظ ونشر الدستور العام بـ Supabase DB 🏆'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import React, { useState } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, ShieldCheck, FileCheck, Info } from 'lucide-react';
import { BusinessDomainService, BusinessDomainSummary } from '@/services/business-domain-service';

interface Props {
  domain: BusinessDomainSummary;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function BusinessOwnerAcceptanceModal({ domain, isOpen, onClose, onSuccess }: Props) {
  const [decision, setDecision] = useState<'ACCEPTED' | 'REJECTED' | 'REQUEST_CHANGES'>('ACCEPTED');
  const [ownerActorId, setOwnerActorId] = useState('usr-hr-director-01');
  const [ownerRole, setOwnerRole] = useState(domain.owner_role || 'مدير النطاق المؤسسي');
  const [acceptedScope, setAcceptedScope] = useState('كافة المفاهيم والسياسات ونماذج الأعمال التابعة للنطاق');
  const [acceptedVersion, setAcceptedVersion] = useState(1);
  const [acceptanceNote, setAcceptanceNote] = useState('تم فحص ملاءمة الخبرة والمصطلحات والاعتماد بنجاح');
  const [evidenceReference, setEvidenceReference] = useState('doc-governance-signoff-2026.pdf');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      BusinessDomainService.recordBusinessOwnerAcceptance({
        companyId: domain.company_id,
        domainId: domain.id,
        ownerActorId,
        ownerRole,
        decision,
        acceptedScope,
        acceptedVersion,
        acceptanceNote,
        evidenceReference,
      });

      setIsSubmitting(false);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'حدث خطأ أثناء تسجيل الاعتماد الدستوري');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 text-right dir-rtl">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-6 text-slate-100 max-h-[90vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center space-x-3 space-x-reverse">
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">اعتماد مالك الأعمال الدستوري (Track 1 — Sign-off)</h2>
              <p className="text-xs text-slate-400 mt-1">النطاق: <span className="text-emerald-400 font-semibold">{domain.name}</span> ({domain.id})</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800">
            ✕
          </button>
        </div>

        {/* Constitutional Guard Notice */}
        <div className="bg-amber-950/40 border border-amber-600/30 rounded-xl p-4 flex items-start space-x-3 space-x-reverse text-amber-200 text-xs leading-relaxed">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-amber-300">تنبيه دستوري صارم:</span> اعتماد مالك الأعمال يوثق صحة الخبرة والمفاهيم والمعنى التجاري، <span className="underline font-bold text-white">ولكنه لا يمنح صلاحيات تنفيذية لنواة النظام</span> ولا يعدل محرك السياسات التقني بشكل مباشر.
          </div>
        </div>

        {error && (
          <div className="bg-rose-950/50 border border-rose-600/40 text-rose-200 text-xs p-3 rounded-xl">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          
          {/* Decision Buttons */}
          <div>
            <label className="block text-slate-300 font-semibold mb-2">قرار الاعتماد الدستوري:</label>
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setDecision('ACCEPTED')}
                className={`flex items-center justify-center space-x-2 space-x-reverse p-3 rounded-xl border transition-all ${
                  decision === 'ACCEPTED'
                    ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300 font-bold shadow-lg shadow-emerald-900/30'
                    : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:border-slate-600'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>اعتماد تام (Accept)</span>
              </button>

              <button
                type="button"
                onClick={() => setDecision('REQUEST_CHANGES')}
                className={`flex items-center justify-center space-x-2 space-x-reverse p-3 rounded-xl border transition-all ${
                  decision === 'REQUEST_CHANGES'
                    ? 'bg-amber-600/20 border-amber-500 text-amber-300 font-bold'
                    : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:border-slate-600'
                }`}
              >
                <Info className="w-4 h-4 text-amber-400" />
                <span>طلب تعديلات</span>
              </button>

              <button
                type="button"
                onClick={() => setDecision('REJECTED')}
                className={`flex items-center justify-center space-x-2 space-x-reverse p-3 rounded-xl border transition-all ${
                  decision === 'REJECTED'
                    ? 'bg-rose-600/20 border-rose-500 text-rose-300 font-bold'
                    : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:border-slate-600'
                }`}
              >
                <XCircle className="w-4 h-4 text-rose-400" />
                <span>رفض (Reject)</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-300 mb-1">المُعتمد (Owner Actor ID):</label>
              <input
                type="text"
                value={ownerActorId}
                onChange={e => setOwnerActorId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">الصفة الوظيفية (Owner Role):</label>
              <input
                type="text"
                value={ownerRole}
                onChange={e => setOwnerRole(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1">نطاق الاعتماد التجاري (Accepted Scope):</label>
            <input
              type="text"
              value={acceptedScope}
              onChange={e => setAcceptedScope(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-300 mb-1">إصدار النطاق المعتمد:</label>
              <input
                type="number"
                value={acceptedVersion}
                onChange={e => setAcceptedVersion(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">مرجع الدليل الحاكم (Evidence Ref):</label>
              <input
                type="text"
                value={evidenceReference}
                onChange={e => setEvidenceReference(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1">ملاحظات وقرارات الاعتماد التفصيلية:</label>
            <textarea
              rows={3}
              value={acceptanceNote}
              onChange={e => setAcceptanceNote(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-slate-200 focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>

          {/* Buttons */}
          <div className="flex items-center justify-end space-x-3 space-x-reverse pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 transition-all"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-500 shadow-lg shadow-emerald-900/40 transition-all flex items-center space-x-2 space-x-reverse"
            >
              <FileCheck className="w-4 h-4" />
              <span>{isSubmitting ? 'جاري الحفظ...' : 'تسجيل وتأكيد الاعتماد الدستوري'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

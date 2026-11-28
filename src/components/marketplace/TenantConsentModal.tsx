'use client';

import React from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FiShield, FiCheckCircle, FiAlertTriangle, FiLock, FiInfo } from 'react-icons/fi';
import { MarketplaceExtensionSummary } from '@/services/marketplace-service';

interface TenantConsentModalProps {
  extension: MarketplaceExtensionSummary;
  onConsentGiven: (acceptedCapabilities: string[]) => void;
  onCancel: () => void;
}

export const TenantConsentModal: React.FC<TenantConsentModalProps> = ({
  extension,
  onConsentGiven,
  onCancel,
}) => {
  const capabilities = (extension.manifest_json as any)?.capabilities || [];
  const network = (extension.manifest_json as any)?.network || {};
  const residency = (extension.manifest_json as any)?.residency || {};

  const handleConfirm = () => {
    const capIds = capabilities.map((c: any) => c.capability_id);
    onConsentGiven(capIds);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4" dir="rtl">
      <Card className="w-full max-w-xl bg-slate-900 border-slate-800 text-slate-100 shadow-2xl overflow-hidden rounded-3xl">
        {/* Header */}
        <CardHeader className="bg-gradient-to-r from-indigo-900/40 to-slate-900 border-b border-slate-800 p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-indigo-600/20 text-indigo-400 rounded-2xl border border-indigo-500/30">
                <FiShield className="w-6 h-6" />
              </div>
              <div>
                <CardTitle className="text-xl font-black text-white flex items-center gap-2">
                  موافقة المستأجر وترخيص الصلاحيات
                </CardTitle>
                <p className="text-xs text-slate-400 mt-0.5">
                  تأكيد حدود الوصول الصريحة قبل تفعيل الإضافة على المنشأة
                </p>
              </div>
            </div>
            <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 px-3 py-1">
              مبدأ الحد الأدنى من الصلاحيات 🔒
            </Badge>
          </div>
        </CardHeader>

        {/* Content */}
        <CardContent className="p-6 space-y-6">
          {/* Extension Summary Info */}
          <div className="bg-slate-950/60 p-4 rounded-2xl border border-slate-800/80 flex justify-between items-center">
            <div>
              <p className="text-base font-bold text-white">{extension.name}</p>
              <p className="text-xs text-slate-400 font-mono mt-0.5">{extension.extension_id} v{extension.version}</p>
            </div>
            <div className="text-left">
              <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 text-xs">
                {extension.trust_tier} PUBLISHER
              </Badge>
            </div>
          </div>

          {/* Requested Capabilities */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                <FiLock className="text-amber-400" /> الصلاحيات والبيانات المطلوبة:
              </h4>
              <span className="text-xs text-slate-400">{capabilities.length} صلاحية معلنة</span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {capabilities.map((cap: any, idx: number) => (
                <div key={idx} className="p-3 bg-slate-950/40 rounded-xl border border-slate-800 text-xs space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-indigo-300">{cap.capability_id}</span>
                    <Badge variant="outline" className="text-[10px] bg-slate-800 text-slate-300 border-slate-700">
                      {cap.operation}
                    </Badge>
                  </div>
                  {cap.fields && cap.fields.length > 0 && (
                    <p className="text-[11px] text-slate-400">
                      الحقول المسموحة: <code className="text-emerald-400">{cap.fields.join(', ')}</code>
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Security & Residency Guarantees */}
          <div className="p-4 bg-emerald-950/20 rounded-2xl border border-emerald-800/30 text-xs space-y-2">
            <div className="flex items-center gap-2 text-emerald-400 font-bold">
              <FiCheckCircle /> الضمانات الدستورية لـ Zoon OS:
            </div>
            <ul className="text-slate-300 space-y-1 list-disc list-inside text-[11px]">
              <li>التنفيذ محمي داخل معزول ساندبوكس (`Governed Sandbox`) بنطاق الذاكرة الصفرية للمفاتيح.</li>
              <li>التحقق من الصلاحيات يتم عند كل طلب تنفيذ (`Invocation-time Authorization`).</li>
              <li>البيانات المحلية تبقى داخل النطاق الجغرافي المعتمد (`SAUDI_LOCAL Storage`).</li>
            </ul>
          </div>
        </CardContent>

        {/* Footer Actions */}
        <CardFooter className="bg-slate-950/80 border-t border-slate-800 p-4 flex justify-between gap-3">
          <Button variant="outline" onClick={onCancel} className="border-slate-700 text-slate-300 hover:bg-slate-800">
            إلغاء
          </Button>
          <Button onClick={handleConfirm} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6">
            موافقة وتثبيت الإضافة 🚀
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
};

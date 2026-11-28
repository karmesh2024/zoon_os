'use client';

import React from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  FiPackage, FiCheckCircle, FiShield, FiCpu, FiHardDrive,
  FiGlobe, FiKey, FiLock, FiX, FiCheck
} from 'react-icons/fi';
import { MarketplaceExtensionSummary } from '@/services/marketplace-service';

interface ExtensionDetailModalProps {
  extension: MarketplaceExtensionSummary;
  isInstalled: boolean;
  onInstallClick: () => void;
  onClose: () => void;
}

export const ExtensionDetailModal: React.FC<ExtensionDetailModalProps> = ({
  extension,
  isInstalled,
  onInstallClick,
  onClose,
}) => {
  const manifest = (extension.manifest_json as any) || {};
  const capabilities = manifest.capabilities || [];
  const network = manifest.network || {};
  const credentials = manifest.credentials || {};
  const resources = manifest.resources || {};
  const residency = manifest.residency || {};

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 overflow-y-auto" dir="rtl">
      <Card className="w-full max-w-3xl bg-slate-900 border-slate-800 text-slate-100 shadow-2xl overflow-hidden rounded-3xl my-8">
        {/* Header */}
        <CardHeader className="bg-gradient-to-r from-indigo-900/40 via-purple-900/20 to-slate-900 border-b border-slate-800 p-6 relative">
          <button
            onClick={onClose}
            className="absolute top-6 left-6 p-2 text-slate-400 hover:text-white rounded-full bg-slate-800/50 hover:bg-slate-800 transition"
          >
            <FiX className="w-5 h-5" />
          </button>

          <div className="flex items-start gap-4">
            <div className="p-4 bg-indigo-600/20 text-indigo-400 rounded-3xl border border-indigo-500/30 shrink-0">
              <FiPackage className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-2xl font-black text-white">{extension.name}</CardTitle>
                <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-xs">
                  CERTIFIED & RUNTIME ELIGIBLE 🟢
                </Badge>
                <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 text-xs">
                  {extension.category}
                </Badge>
              </div>
              <p className="text-xs text-slate-400 font-mono mt-1">ID: {extension.extension_id} | v{extension.version}</p>
              <p className="text-sm text-slate-300 mt-2 font-medium">{extension.description}</p>
            </div>
          </div>
        </CardHeader>

        {/* Content Tabs / Sections */}
        <CardContent className="p-6 space-y-6">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-3 bg-slate-950/60 rounded-2xl border border-slate-800/80">
              <p className="text-[10px] text-slate-400 uppercase font-black">الناشر (Publisher)</p>
              <p className="text-xs font-bold text-white mt-1">{extension.publisher_name}</p>
            </div>
            <div className="p-3 bg-slate-950/60 rounded-2xl border border-slate-800/80">
              <p className="text-[10px] text-slate-400 uppercase font-black">فئة الثقة (Trust Tier)</p>
              <Badge className="bg-emerald-500/10 text-emerald-400 text-[10px] mt-1">
                {extension.trust_tier}
              </Badge>
            </div>
            <div className="p-3 bg-slate-950/60 rounded-2xl border border-slate-800/80">
              <p className="text-[10px] text-slate-400 uppercase font-black">مستوى الخطورة</p>
              <Badge
                className={`text-[10px] mt-1 ${
                  extension.risk_level === 'LOW'
                    ? 'bg-emerald-500/10 text-emerald-400'
                    : extension.risk_level === 'MEDIUM'
                    ? 'bg-amber-500/10 text-amber-400'
                    : 'bg-rose-500/10 text-rose-400'
                }`}
              >
                {extension.risk_level} RISK
              </Badge>
            </div>
            <div className="p-3 bg-slate-950/60 rounded-2xl border border-slate-800/80">
              <p className="text-[10px] text-slate-400 uppercase font-black">تاريخ الاعتماد</p>
              <p className="text-xs font-mono text-slate-300 mt-1">
                {new Date(extension.registered_at).toLocaleDateString('ar-SA')}
              </p>
            </div>
          </div>

          {/* Capabilities Section */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <FiLock className="text-indigo-400" /> عقد الصلاحيات والحقول المعلنة (Capability Contract)
            </h3>
            <div className="space-y-2">
              {capabilities.map((cap: any, idx: number) => (
                <div key={idx} className="p-3 bg-slate-950/50 rounded-xl border border-slate-800 flex justify-between items-center text-xs">
                  <div>
                    <span className="font-bold text-indigo-300 ml-2">{cap.capability_id}</span>
                    <span className="text-slate-400">({cap.fields?.join(', ') || 'No specific fields'})</span>
                  </div>
                  <Badge variant="outline" className="border-indigo-500/30 text-indigo-300">
                    {cap.operation}
                  </Badge>
                </div>
              ))}
            </div>
          </div>

          {/* SLA Resource Budget & Isolation */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-800 flex items-center gap-3">
              <FiCpu className="w-5 h-5 text-indigo-400 shrink-0" />
              <div>
                <p className="text-slate-400 text-[10px]">ميزانية المعالج (Max CPU)</p>
                <p className="font-bold text-white mt-0.5">{resources.max_cpu_ms || 5000}ms</p>
              </div>
            </div>
            <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-800 flex items-center gap-3">
              <FiHardDrive className="w-5 h-5 text-purple-400 shrink-0" />
              <div>
                <p className="text-slate-400 text-[10px]">حد الذاكرة (Max Memory)</p>
                <p className="font-bold text-white mt-0.5">{resources.max_memory_mb || 256} MB</p>
              </div>
            </div>
            <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-800 flex items-center gap-3">
              <FiGlobe className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <p className="text-slate-400 text-[10px]">الاتصال الخارجي (Egress)</p>
                <p className="font-bold text-white mt-0.5">{network.egress ? 'محمي ومعتمد' : 'مغلق 🔒'}</p>
              </div>
            </div>
          </div>
        </CardContent>

        {/* Footer Actions */}
        <CardFooter className="bg-slate-950/80 border-t border-slate-800 p-6 flex justify-between items-center">
          <Button variant="outline" onClick={onClose} className="border-slate-700 text-slate-300 hover:bg-slate-800">
            إغلاق
          </Button>
          {isInstalled ? (
            <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-sm px-4 py-2 flex items-center gap-2">
              <FiCheck /> مثبتة ومفعّلة على المنشأة
            </Badge>
          ) : (
            <Button onClick={onInstallClick} className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-8 py-2.5 rounded-xl shadow-lg shadow-indigo-600/20">
              تثبيت وتفعيل الإضافة 🚀
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
};

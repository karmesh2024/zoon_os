'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  FiSearch, FiPackage, FiShield, FiFilter, FiCheckCircle,
  FiZap, FiDownload, FiInfo, FiLock, FiCpu
} from 'react-icons/fi';
import {
  MarketplaceService,
  MarketplaceExtensionSummary,
  ExtensionCategory,
  TenantExtensionBinding
} from '@/services/marketplace-service';
import { ExtensionDetailModal } from './ExtensionDetailModal';
import { TenantConsentModal } from './TenantConsentModal';

interface MarketplaceStorefrontProps {
  tenantId?: string;
  userId?: string;
}

export const MarketplaceStorefront: React.FC<MarketplaceStorefrontProps> = ({
  tenantId = 'tenant_saudi_logistics',
  userId = 'admin_user_01',
}) => {
  const [extensions, setExtensions] = useState<MarketplaceExtensionSummary[]>([]);
  const [installedBindings, setInstalledBindings] = useState<TenantExtensionBinding[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ExtensionCategory | 'ALL'>('ALL');
  const [selectedDetailExt, setSelectedDetailExt] = useState<MarketplaceExtensionSummary | null>(null);
  const [selectedConsentExt, setSelectedConsentExt] = useState<MarketplaceExtensionSummary | null>(null);

  // Load Marketplace Extensions & Tenant Installations
  const refreshMarketplace = () => {
    const list = MarketplaceService.listExtensions({
      category: selectedCategory === 'ALL' ? undefined : selectedCategory,
      search: searchQuery || undefined,
    });
    setExtensions(list);

    const installed = MarketplaceService.listTenantInstalledExtensions(tenantId);
    setInstalledBindings(installed);
  };

  useEffect(() => {
    refreshMarketplace();
  }, [searchQuery, selectedCategory, tenantId]);

  const isExtensionInstalled = (extId: string) => {
    return installedBindings.some((b) => b.extension_id === extId);
  };

  const handleConsentSubmitted = (acceptedCapabilities: string[]) => {
    if (!selectedConsentExt) return;

    MarketplaceService.installExtensionForTenant({
      tenant_id: tenantId,
      extension_id: selectedConsentExt.extension_id,
      version: selectedConsentExt.version,
      user_id: userId,
      accepted_capabilities: acceptedCapabilities,
    });

    setSelectedConsentExt(null);
    setSelectedDetailExt(null);
    refreshMarketplace();
  };

  return (
    <div className="space-y-8 p-6 bg-slate-950 min-h-screen text-slate-100 font-sans" dir="rtl">
      {/* Hero Storefront Header */}
      <div className="bg-gradient-to-r from-indigo-900 via-purple-900 to-slate-900 rounded-3xl p-8 border border-slate-800 shadow-2xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-3 bg-indigo-500/20 text-indigo-400 rounded-2xl border border-indigo-500/30">
                <FiPackage className="w-8 h-8 animate-pulse" />
              </div>
              <h1 className="text-3xl font-black text-white">متجر الإضافات السيادية — Zoon OS Marketplace</h1>
            </div>
            <p className="text-indigo-200 text-sm max-w-2xl font-medium mt-1">
              تصفح وتأمين وتفعيل الإضافات المؤسسية المعتمدة دستوريًا مع حوكمة كاملة للصلاحيات ونطاق عزل الساندبوكس.
            </p>
          </div>

          <div className="flex items-center gap-4 bg-slate-950/60 p-4 rounded-2xl border border-slate-800 backdrop-blur-md">
            <div className="text-center px-3">
              <p className="text-[10px] text-slate-400 uppercase font-black">المعتمدة بالنواة</p>
              <p className="text-xl font-black text-emerald-400 mt-0.5">{extensions.length}</p>
            </div>
            <div className="h-8 w-px bg-slate-800" />
            <div className="text-center px-3">
              <p className="text-[10px] text-slate-400 uppercase font-black">المثبتة لـ المنشأة</p>
              <p className="text-xl font-black text-indigo-400 mt-0.5">{installedBindings.length}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Search & Category Filter Controls */}
      <div className="flex flex-col md:flex-row justify-between gap-4 items-center">
        {/* Search Input */}
        <div className="relative w-full md:w-96">
          <FiSearch className="absolute right-4 top-3.5 text-slate-400 w-5 h-5" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث عن إضافة، ناظر، أو مجال عمل..."
            className="bg-slate-900 border-slate-800 pr-12 text-slate-100 placeholder:text-slate-500 rounded-2xl"
          />
        </div>

        {/* Categories */}
        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-2 md:pb-0">
          {(['ALL', 'PROCUREMENT', 'LOGISTICS', 'FINANCE', 'AI_ANALYTICS'] as const).map((cat) => (
            <Button
              key={cat}
              variant={selectedCategory === cat ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-xl text-xs font-bold ${
                selectedCategory === cat
                  ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/20'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {cat === 'ALL'
                ? 'الكل 🌐'
                : cat === 'PROCUREMENT'
                ? 'المشتريات 📦'
                : cat === 'LOGISTICS'
                ? 'اللوجستيات 🚚'
                : cat === 'FINANCE'
                ? 'المالية 💰'
                : 'الذكاء الاصطناعي 🧠'}
            </Button>
          ))}
        </div>
      </div>

      {/* Extension Card Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {extensions.length === 0 ? (
          <div className="col-span-full text-center py-20 bg-slate-900/40 rounded-3xl border border-slate-800/80 text-slate-400 space-y-3">
            <FiPackage className="w-12 h-12 mx-auto text-slate-600" />
            <p className="text-base font-bold text-slate-300">لا توجد إضافات مطابقة حالياً</p>
            <p className="text-xs">جرب تغيير شروط البحث أو الفئة المحددة.</p>
          </div>
        ) : (
          extensions.map((ext) => {
            const installed = isExtensionInstalled(ext.extension_id);

            return (
              <Card
                key={ext.extension_id}
                className="bg-slate-900 border-slate-800 hover:border-slate-700 transition duration-300 text-slate-100 rounded-3xl shadow-xl flex flex-col justify-between overflow-hidden group"
              >
                <CardHeader className="p-6 pb-4 border-b border-slate-800/60 bg-gradient-to-b from-slate-800/30 to-transparent">
                  <div className="flex justify-between items-start mb-3">
                    <div className="p-3 bg-indigo-600/10 text-indigo-400 rounded-2xl border border-indigo-500/20 group-hover:scale-105 transition duration-300">
                      <FiPackage className="w-6 h-6" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[10px]">
                        VERIFIED 🟢
                      </Badge>
                      {installed && (
                        <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 text-[10px]">
                          INSTALLED
                        </Badge>
                      )}
                    </div>
                  </div>

                  <CardTitle className="text-lg font-black text-white group-hover:text-indigo-400 transition">
                    {ext.name}
                  </CardTitle>
                  <p className="text-xs text-slate-400 font-mono mt-1">{ext.extension_id} v{ext.version}</p>
                </CardHeader>

                <CardContent className="p-6 space-y-4 text-xs text-slate-300">
                  <p className="line-clamp-2 leading-relaxed">{ext.description}</p>

                  <div className="p-3 bg-slate-950/60 rounded-2xl border border-slate-800/80 space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">فئة الصلاحيات:</span>
                      <span className="font-mono text-indigo-300">{ext.capabilities_count} صلاحيات معلنة</span>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">تقييم المخاطر:</span>
                      <span
                        className={`font-bold ${
                          ext.risk_level === 'LOW'
                            ? 'text-emerald-400'
                            : ext.risk_level === 'MEDIUM'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {ext.risk_level}
                      </span>
                    </div>
                  </div>
                </CardContent>

                <CardFooter className="p-6 pt-0 flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setSelectedDetailExt(ext)}
                    className="flex-1 border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800 text-xs font-bold rounded-xl"
                  >
                    التفاصيل <FiInfo className="mr-1" />
                  </Button>

                  {installed ? (
                    <Button
                      disabled
                      className="flex-1 bg-slate-800 text-emerald-400 border border-emerald-500/30 text-xs font-bold rounded-xl"
                    >
                      مثبتة <FiCheckCircle className="mr-1" />
                    </Button>
                  ) : (
                    <Button
                      onClick={() => setSelectedConsentExt(ext)}
                      className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-indigo-600/20"
                    >
                      تثبيت 🚀
                    </Button>
                  )}
                </CardFooter>
              </Card>
            );
          })
        )}
      </div>

      {/* Modals */}
      {selectedDetailExt && (
        <ExtensionDetailModal
          extension={selectedDetailExt}
          isInstalled={isExtensionInstalled(selectedDetailExt.extension_id)}
          onInstallClick={() => {
            setSelectedConsentExt(selectedDetailExt);
          }}
          onClose={() => setSelectedDetailExt(null)}
        />
      )}

      {selectedConsentExt && (
        <TenantConsentModal
          extension={selectedConsentExt}
          onConsentGiven={handleConsentSubmitted}
          onCancel={() => setSelectedConsentExt(null)}
        />
      )}
    </div>
  );
};

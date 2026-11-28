"use client";

import React, { useState, useEffect, useMemo } from 'react';
import {
  Database, Search, Filter, CheckCircle2, AlertCircle, RefreshCw,
  Edit3, Save, X, Tag, Shield, DatabaseZap, Table, Server, Layers,
  Check, Info, Sparkles
} from 'lucide-react';
import { toast } from 'sonner';

export interface TableCatalogItem {
  tableName: string;
  labelAr: string;
  descriptionAr: string;
  category: string;
  sensitivity: 'public' | 'internal' | 'confidential' | 'restricted';
  defaultOperations?: string[];
  tags: string[];
  rowCount: number;
  hasData: boolean;
  isMetadataCustomized?: boolean;
}

interface DatabaseCatalogModalProps {
  isOpen: boolean;
  onClose: () => void;
  connectionId?: string;
  connectionName?: string;
  customUrl?: string;
  onSelectTable?: (tableName: string) => void;
}

const CATEGORY_TABS = [
  { id: 'all', label: 'الكل', icon: '🌐' },
  { id: 'finance', label: 'المالية والمحافظ', icon: '💰' },
  { id: 'purchasing', label: 'المشتريات والموردين', icon: '🛒' },
  { id: 'warehouse', label: 'المخازن والمستودعات', icon: '📦' },
  { id: 'logistics', label: 'التوصيل والعمليات', icon: '🚚' },
  { id: 'geographic', label: 'المناطق والجغرافيا', icon: '🌍' },
  { id: 'products', label: 'المنتجات والتصنيفات', icon: '🛍️' },
  { id: 'system', label: 'النظام والحوكمة', icon: '⚙️' },
];

const SENSITIVITY_COLORS: Record<string, string> = {
  public: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  internal: 'bg-blue-500/10 text-blue-300 border-blue-500/30',
  confidential: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  restricted: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
};

export function DatabaseCatalogModal({
  isOpen,
  onClose,
  connectionId = 'supabase_primary',
  connectionName,
  customUrl,
  onSelectTable,
}: DatabaseCatalogModalProps) {
  const [loading, setLoading] = useState(false);
  const [catalog, setCatalog] = useState<TableCatalogItem[]>([]);
  const [stats, setStats] = useState<any | null>(null);

  // الفلترة والبحث
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'has_data' | 'empty'>('all');

  // تحرير البيانات الوصفية (Edit Metadata)
  const [editingTable, setEditingTable] = useState<TableCatalogItem | null>(null);
  const [editForm, setEditForm] = useState({
    labelAr: '',
    descriptionAr: '',
    category: 'general',
    sensitivity: 'internal' as TableCatalogItem['sensitivity'],
    defaultOperations: ['read', 'aggregate'] as string[],
  });
  const [savingMeta, setSavingMeta] = useState(false);

  // جلب البيانات من الـ API
  const fetchCatalog = async () => {
    setLoading(true);
    try {
      const urlParts = `/api/admin/database/catalog?connectionId=${connectionId}${customUrl ? `&customUrl=${encodeURIComponent(customUrl)}` : ''}${connectionName ? `&connectionName=${encodeURIComponent(connectionName)}` : ''}`;
      const res = await fetch(urlParts);
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'فشل جلب الكتالوج');
      setCatalog(data.catalog || []);
      setStats(data.stats || null);
    } catch (err: any) {
      toast.error(err.message || 'خطأ في التحميل');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchCatalog();
    }
  }, [isOpen, connectionId]);

  // الفلترة الذكية للجداول
  const filteredCatalog = useMemo(() => {
    return catalog.filter(t => {
      // 1. فلتر الفئة
      if (activeCategory !== 'all' && t.category !== activeCategory) return false;
      // 2. فلتر السجلات
      if (statusFilter === 'has_data' && !t.hasData) return false;
      if (statusFilter === 'empty' && t.hasData) return false;
      // 3. البحث النصي
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          t.tableName.toLowerCase().includes(q) ||
          t.labelAr.toLowerCase().includes(q) ||
          t.descriptionAr.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [catalog, activeCategory, statusFilter, searchQuery]);

  // بدء تعديل الميتا داتا
  const startEdit = (item: TableCatalogItem) => {
    setEditingTable(item);
    setEditForm({
      labelAr: item.labelAr,
      descriptionAr: item.descriptionAr,
      category: item.category,
      sensitivity: item.sensitivity,
      defaultOperations: item.defaultOperations || ['read', 'aggregate'],
    });
  };

  // حفظ الميتا داتا في الـ DB
  const handleSaveMetadata = async () => {
    if (!editingTable) return;
    setSavingMeta(true);
    try {
      const res = await fetch('/api/admin/database/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          connectionId,
          tableName: editingTable.tableName,
          ...editForm,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'فشل حفظ التعديلات');

      toast.success(`تم حفظ بيانات (${editForm.labelAr}) بنجاح! 🗂️`);

      // تحديث القائمة المحلية
      setCatalog(prev => prev.map(t =>
        t.tableName === editingTable.tableName
          ? { ...t, ...editForm, isMetadataCustomized: true }
          : t
      ));
      setEditingTable(null);
    } catch (err: any) {
      toast.error(err.message || 'حدث خطأ أثناء الحفظ');
    } finally {
      setSavingMeta(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200 dir-rtl font-sans text-slate-100">
      <div className="w-full max-w-6xl max-h-[92vh] bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden relative">

        {/* ── Modal Header ────────────────────────────────────── */}
        <div className="p-5 bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                كتالوج قواعد البيانات والبيانات الوصفية (Database Schema Catalog)
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {catalog.length} جدول مستكشف
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                تصفح كافة جداول محرك PostgreSQL الحقيقية، خصص الوصف والتصنيف العربي، وراجع حالة السجلات
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchCatalog}
              disabled={loading}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
              title="تحديث البيانات"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ── Statistics Summary Bar ────────────────────────────── */}
        {stats && (
          <div className="bg-slate-950/80 border-b border-slate-800 px-6 py-3 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-mono">
            <div className="flex items-center gap-2">
              <Table className="w-4 h-4 text-emerald-400" />
              <span className="text-slate-400">إجمالي الجداول:</span>
              <strong className="text-white text-sm">{stats.totalTables}</strong>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span className="text-slate-400">جداول تحتوي بيانات:</span>
              <strong className="text-emerald-300 text-sm">{stats.populatedTables}</strong>
            </div>
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-slate-500" />
              <span className="text-slate-400">جداول فارغة:</span>
              <strong className="text-slate-400 text-sm">{stats.emptyTables}</strong>
            </div>
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-purple-400" />
              <span className="text-slate-400">إجمالي السجلات:</span>
              <strong className="text-purple-300 text-sm">{stats.totalRowsApprox?.toLocaleString('ar-EG')}</strong>
            </div>
          </div>
        )}

        {/* ── Filter & Search Toolbar ──────────────────────────── */}
        <div className="p-4 bg-slate-900/90 border-b border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">

            {/* صندوق البحث */}
            <div className="relative flex-1 min-w-[280px]">
              <Search className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم الجدول اللاتيني أو الوصف العربي (مثال: provinces, المحافظات, الموردين)..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-10 pl-4 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-all"
              />
            </div>

            {/* فلتر حالة السجلات */}
            <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
              <button
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1 rounded-lg transition-all ${statusFilter === 'all' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-400 hover:text-white'}`}
              >
                جميع الجداول
              </button>
              <button
                onClick={() => setStatusFilter('has_data')}
                className={`px-3 py-1 rounded-lg transition-all ${statusFilter === 'has_data' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-400 hover:text-white'}`}
              >
                🟢 بها بيانات ({stats?.populatedTables || 0})
              </button>
              <button
                onClick={() => setStatusFilter('empty')}
                className={`px-3 py-1 rounded-lg transition-all ${statusFilter === 'empty' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-400 hover:text-white'}`}
              >
                ⚪ فارغة ({stats?.emptyTables || 0})
              </button>
            </div>
          </div>

          {/* تبويبات الفئات التصنيفية */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
            {CATEGORY_TABS.map(tab => {
              const isActive = activeCategory === tab.id;
              const count = tab.id === 'all' ? catalog.length : (stats?.categoriesCount?.[tab.id] || 0);
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveCategory(tab.id)}
                  className={`px-3 py-1.5 rounded-xl border whitespace-nowrap flex items-center gap-1.5 transition-all ${
                    isActive
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 font-bold shadow-sm'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.label}</span>
                  <span className="text-[10px] px-1.5 py-0.2 bg-slate-900 rounded-full border border-slate-800 font-mono">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Modal Content: Cards Grid ───────────────────────── */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="p-16 text-center text-slate-500 space-y-3">
              <RefreshCw className="w-8 h-8 mx-auto text-emerald-400 animate-spin" />
              <p className="text-xs">جاري فحص وتمشيط جداول محرك PostgreSQL حياً...</p>
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="p-16 text-center text-slate-500 space-y-2 border border-dashed border-slate-800 rounded-2xl">
              <Info className="w-8 h-8 mx-auto text-slate-600" />
              <p className="text-sm font-semibold text-slate-400">لم يتم العثور على جداول مطابقة للبحث أو الفلتر</p>
              <p className="text-xs text-slate-500">جرب البحث بكلمة أخرى أو اختيار تصنيف مختلف</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredCatalog.map(item => (
                <div
                  key={item.tableName}
                  className={`bg-slate-950/80 border rounded-2xl p-4 transition-all hover:border-emerald-500/40 relative flex flex-col justify-between space-y-3 group shadow-lg ${
                    item.hasData ? 'border-slate-800' : 'border-slate-800/60 opacity-85'
                  }`}
                >
                  {/* Card Top Header */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-emerald-400 font-bold text-xs truncate max-w-[190px]" title={item.tableName}>
                        {item.tableName}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border font-mono ${SENSITIVITY_COLORS[item.sensitivity]}`}>
                          {item.sensitivity}
                        </span>
                        {item.hasData ? (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                            🟢 {item.rowCount.toLocaleString('ar-EG')} سجل
                          </span>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-500 border border-slate-700">
                            ⚪ فارغ
                          </span>
                        )}
                      </div>
                    </div>

                    <h4 className="font-bold text-xs text-white line-clamp-1">{item.labelAr}</h4>
                    <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-2 min-h-[32px]">
                      {item.descriptionAr}
                    </p>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
                    <span className="text-[10px] text-slate-500 bg-slate-900 px-2 py-0.5 rounded-lg border border-slate-800">
                      فئة: {item.category}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => startEdit(item)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 text-[11px] flex items-center gap-1 transition-all"
                      >
                        <Edit3 className="w-3 h-3 text-emerald-400" />
                        <span>تعديل الميتا داتا</span>
                      </button>

                      {onSelectTable && (
                        <button
                          onClick={() => { onSelectTable(item.tableName); onClose(); }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 transition-all"
                        >
                          <Check className="w-3 h-3" />
                          <span>اختيار</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Edit Metadata Modal (Overlaid) ──────────────────── */}
        {editingTable && (
          <div className="absolute inset-0 z-20 bg-slate-950/90 backdrop-blur-md p-6 flex items-center justify-center animate-in fade-in">
            <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl dir-rtl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-emerald-400" />
                  تعديل البيانات الوصفية للجدول: <span className="font-mono text-emerald-300">{editingTable.tableName}</span>
                </h3>
                <button onClick={() => setEditingTable(null)} className="text-slate-400 hover:text-white">✕</button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-300 mb-1">التسمية العربية للجدول (Label AR):</label>
                  <input
                    type="text"
                    value={editForm.labelAr}
                    onChange={e => setEditForm({ ...editForm, labelAr: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">وصف غرض وسجلات الجدول (Description AR):</label>
                  <textarea
                    rows={3}
                    value={editForm.descriptionAr}
                    onChange={e => setEditForm({ ...editForm, descriptionAr: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 mb-1">التصنيف والقطاع:</label>
                    <select
                      value={editForm.category}
                      onChange={e => setEditForm({ ...editForm, category: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                    >
                      <option value="finance">💰 المالية والمحافظ</option>
                      <option value="purchasing">🛒 المشتريات والموردين</option>
                      <option value="warehouse">📦 المخازن والمستودعات</option>
                      <option value="logistics">🚚 التوصيل والعمليات</option>
                      <option value="geographic">🌍 المناطق والجغرافيا</option>
                      <option value="products">🛍️ المنتجات والتصنيفات</option>
                      <option value="system">⚙️ النظام والحوكمة</option>
                      <option value="general">📁 عام</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300 mb-1">مستوى الحساسية والأمان:</label>
                    <select
                      value={editForm.sensitivity}
                      onChange={e => setEditForm({ ...editForm, sensitivity: e.target.value as any })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                    >
                      <option value="public">عام (Public)</option>
                      <option value="internal">داخلي (Internal)</option>
                      <option value="confidential">سري (Confidential)</option>
                      <option value="restricted">محظور (Restricted)</option>
                    </select>
                  </div>
                </div>

                {/* قسم خيارات الصلاحيات والعمليات الافتراضية للجدول */}
                <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-2">
                  <label className="block text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-emerald-400" />
                    الصلاحيات والعمليات الافتراضية المسموحة للجدول في الويزرد (Default Operations):
                  </label>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-all ${
                      editForm.defaultOperations.includes('read')
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200 font-bold'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}>
                      <input
                        type="checkbox"
                        checked={editForm.defaultOperations.includes('read')}
                        onChange={e => {
                          const checked = e.target.checked;
                          setEditForm(prev => ({
                            ...prev,
                            defaultOperations: checked
                              ? Array.from(new Set([...prev.defaultOperations, 'read']))
                              : prev.defaultOperations.filter(o => o !== 'read')
                          }));
                        }}
                        className="rounded border-slate-700 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>👁️ قراءة واستعلام (read)</span>
                    </label>

                    <label className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-all ${
                      editForm.defaultOperations.includes('aggregate')
                        ? 'bg-purple-500/15 border-purple-500/40 text-purple-200 font-bold'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}>
                      <input
                        type="checkbox"
                        checked={editForm.defaultOperations.includes('aggregate')}
                        onChange={e => {
                          const checked = e.target.checked;
                          setEditForm(prev => ({
                            ...prev,
                            defaultOperations: checked
                              ? Array.from(new Set([...prev.defaultOperations, 'aggregate']))
                              : prev.defaultOperations.filter(o => o !== 'aggregate')
                          }));
                        }}
                        className="rounded border-slate-700 text-purple-600 focus:ring-purple-500"
                      />
                      <span>📊 حساب وتجميع (aggregate)</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="pt-3 flex items-center gap-2 justify-end border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingTable(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleSaveMetadata}
                  disabled={savingMeta}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all"
                >
                  {savingMeta ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>حفظ البيانات الوصفية</span>
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

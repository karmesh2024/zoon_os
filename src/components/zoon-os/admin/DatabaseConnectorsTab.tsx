"use client";

import React, { useState, useEffect, useMemo } from 'react';
import {
  Database, RefreshCw, Play, Search, Filter, CheckCircle2,
  AlertCircle, Table, Layers, Edit3, Shield, Info, Check, Plus,
  Save, Server, Cpu, Activity, HardDrive, ChevronDown, ChevronUp,
  Settings, Key, Globe, Lock, ArrowDownCircle, PieChart as PieIcon, BarChart2, Sparkles, Trash2
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';
import { toast } from 'sonner';
import { DatabaseCatalogModal, TableCatalogItem } from './DatabaseCatalogModal';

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

const CATEGORY_LABELS_AR: Record<string, string> = {
  finance: 'المالية والمحافظ',
  purchasing: 'المشتريات والموردين',
  warehouse: 'المخازن والمستودعات',
  logistics: 'التوصيل والعمليات',
  geographic: 'المناطق والجغرافيا',
  products: 'المنتجات والتصنيفات',
  system: 'النظام والحوكمة',
  general: 'عام',
};

export interface SavedDbConnection {
  connection_id: string;
  connection_name: string;
  db_engine: string;
  host: string;
  port: string;
  db_name: string;
  username: string;
  ssl_mode: string;
  has_credentials?: boolean;
  is_system?: boolean;
  needs_secret_migration?: boolean;
}

export function DatabaseConnectorsTab() {
  const [loading, setLoading] = useState(false);
  const [catalog, setCatalog] = useState<TableCatalogItem[]>([]);
  const [stats, setStats] = useState<any | null>(null);
  const [selectedConnectionId, setSelectedConnectionId] = useState('supabase_primary');

  // ── 1. Lazy Loading State (2 rows = 6 items initial load) ──
  const [visibleCount, setVisibleCount] = useState<number>(6);

  // ── 2. Saved Connection Profiles State ──────────────────────
  const [savedConnections, setSavedConnections] = useState<SavedDbConnection[]>([]);
  const [savingConnection, setSavingConnection] = useState<boolean>(false);

  // ── 3. Connection Form Panel State ─────────────────────────
  const [showConfigForm, setShowConfigForm] = useState<boolean>(false);
  const [dbForm, setDbForm] = useState({
    connectionName: 'Supabase Production ERP Database (الرئيسية)',
    dbEngine: 'postgresql',
    host: '',
    port: '6543',
    dbName: 'postgres',
    username: '',
    password: '',
    sslMode: 'require',
    customDsn: '',
  });

  // ── 4. Password / Credentials Prompt Modal State ───────────
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authTargetProfile, setAuthTargetProfile] = useState<SavedDbConnection | null>(null);
  const [promptUsername, setPromptUsername] = useState('');
  const [promptPassword, setPromptPassword] = useState('');

  // ── الفلترة والبحث ──────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'has_data' | 'empty'>('all');

  // ── فحص الاتصال ─────────────────────────────────────────────
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<any | null>(null);

  // ── الكتالوج المودال والتحرير المباشر للميتا داتا ────────────
  const [isCatalogModalOpen, setIsCatalogModalOpen] = useState(false);

  // تحرير البيانات الوصفية المباشرة لكارت الجدول
  const [editingTable, setEditingTable] = useState<TableCatalogItem | null>(null);
  const [editForm, setEditForm] = useState({
    labelAr: '',
    descriptionAr: '',
    category: 'general',
    sensitivity: 'internal' as TableCatalogItem['sensitivity'],
    defaultOperations: ['read', 'aggregate'] as string[],
  });
  const [savingMeta, setSavingMeta] = useState(false);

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

  const handleSaveMetadata = async () => {
    if (!editingTable) return;
    setSavingMeta(true);
    try {
      const res = await fetch('/api/admin/database/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          connectionId: selectedConnectionId,
          tableName: editingTable.tableName,
          ...editForm,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'فشل حفظ التعديلات');

      toast.success(`تم حفظ بيانات (${editForm.labelAr}) بنجاح! 🗂️`);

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

  // جلب قائمة الاتصالات المحفوظة من API
  const fetchSavedConnections = async () => {
    try {
      const res = await fetch('/api/admin/database/connections');
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.connections)) {
        setSavedConnections(data.connections);
      }
    } catch (err) {
      console.warn('[ConnectorsTab] Failed to fetch saved connections:', err);
    }
  };

  // جلب الكتالوج
  const fetchCatalog = async (
    targetConnId = selectedConnectionId,
    targetName = dbForm.connectionName
  ) => {
    setLoading(true);
    try {
      const url = `/api/admin/database/catalog?connectionId=${encodeURIComponent(targetConnId)}&connectionName=${encodeURIComponent(targetName)}`;
      const res = await fetch(url);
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
    fetchSavedConnections();
    fetchCatalog();
  }, []);

  useEffect(() => {
    setVisibleCount(6);
  }, [searchQuery, activeCategory, statusFilter]);

  // تعبئة البيانات الوصفية الافتراضية لقاعدة بيانات Supabase PostgreSQL الحالية (يُحل DSN في الخادم فقط)
  const handleFillSupabasePreset = () => {
    const supabaseName = 'Supabase Production ERP Database (الرئيسية)';
    setSelectedConnectionId('supabase_primary');
    setDbForm({
      connectionName: supabaseName,
      dbEngine: 'postgresql',
      host: 'managed-supabase-pooler',
      port: '6543',
      dbName: 'postgres',
      username: 'managed_server_credential',
      password: '',
      sslMode: 'require (SSL Active)',
      customDsn: '',
    });
    toast.success('تم تحميل التكوين الافتراضي لقاعدة بيانات Supabase PostgreSQL الحالية بنجاح! 🟢');
    fetchCatalog('supabase_primary', supabaseName);
  };

  // اختيار وتبديل ملف اتصال محفوظ (Quick Switcher)
  const handleSelectSavedConnection = (conn: SavedDbConnection) => {
    setSelectedConnectionId(conn.connection_id);
    setDbForm({
      connectionName: conn.connection_name,
      dbEngine: conn.db_engine || 'postgresql',
      host: conn.host || '',
      port: conn.port || '',
      dbName: conn.db_name || '',
      username: conn.username || '',
      password: '',
      sslMode: conn.ssl_mode || 'require',
      customDsn: '',
    });

    const hasServerCreds = conn.has_credentials === true;
    if (!hasServerCreds && conn.is_system) {
      toast.error('بيانات هذا الاتصال الأساسي يجب أن تُضبط في إعدادات الخادم، وليس من المتصفح.');
      return;
    }
    if (!hasServerCreds) {
      setAuthTargetProfile(conn);
      setPromptUsername(conn.username || '');
      setPromptPassword('');
      setShowAuthModal(true);
    } else {
      toast.success(`تم التبديل بنجاح إلى ملف الاتصال: (${conn.connection_name}) ⚡`);
      fetchCatalog(conn.connection_id, conn.connection_name);
    }
  };

  // حفظ سر الاتصال في الخادم ثم حفظ ملفه الوصفي باستخدام معرف ثابت.
  const persistConnectionProfile = async (connectionId: string, connectionName: string, dsn: string) => {
    const parsedDsn = new URL(dsn);
    const res = await fetch('/api/admin/database/connections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        connectionId,
        connectionName,
        dbEngine: 'postgresql',
        host: parsedDsn.hostname,
        port: parsedDsn.port || dbForm.port || '5432',
        dbName: decodeURIComponent(parsedDsn.pathname.replace(/^\//, '')) || dbForm.dbName,
        username: decodeURIComponent(parsedDsn.username) || dbForm.username,
        customDsn: dsn,
        sslMode: 'require',
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'فشل حفظ الاتصال المشفر');
    return data.connection;
  };

  // حفظ ملف الاتصال؛ كلمة المرور لا تبقى في حالة الواجهة بعد نجاح الحفظ.
  const handleSaveConnection = async () => {
    if (!dbForm.connectionName || !dbForm.customDsn) {
      toast.error('يرجى كتابة اسم الاتصال ورابط DSN قبل الحفظ');
      return;
    }
    setSavingConnection(true);
    try {
      const generatedId = selectedConnectionId !== 'supabase_primary' && selectedConnectionId !== 'neon_test_db'
        ? selectedConnectionId
        : dbForm.connectionName.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 30);
      await persistConnectionProfile(generatedId, dbForm.connectionName, dbForm.customDsn);
      setSelectedConnectionId(generatedId);
      setDbForm(prev => ({ ...prev, customDsn: '', password: '' }));
      toast.success('تم حفظ الاتصال مشفراً. لن تحتاج لإدخال كلمة المرور في كل مرة.');
      await fetchSavedConnections();
      fetchCatalog(generatedId, dbForm.connectionName);
    } catch (err: any) {
      toast.error(err.message || 'حدث خطأ أثناء حفظ الاتصال');
    } finally {
      setSavingConnection(false);
    }
  };

  // حفظ بيانات الاعتماد مرة واحدة في مخزن الأسرار ثم اختبار الاتصال بالمعرف فقط.
  const handleApplyAuthPassword = async () => {
    if (!authTargetProfile || !promptUsername || !promptPassword) return;
    try {
      const port = authTargetProfile.port || '5432';
      const database = encodeURIComponent(authTargetProfile.db_name || 'postgres');
      const newDsn = `postgresql://${encodeURIComponent(promptUsername)}:${encodeURIComponent(promptPassword)}@${authTargetProfile.host}:${port}/${database}?sslmode=require`;
      await persistConnectionProfile(authTargetProfile.connection_id, authTargetProfile.connection_name, newDsn);
      setDbForm(prev => ({ ...prev, username: promptUsername, password: '', customDsn: '' }));
      setPromptPassword('');
      setShowAuthModal(false);
      toast.success('تم حفظ بيانات الاعتماد مشفرة؛ لن تحتاج لإدخالها مجدداً.');
      await fetchSavedConnections();
      handleTestConnectionWithParams(authTargetProfile.connection_id, authTargetProfile.connection_name);
    } catch (err: any) {
      toast.error(err.message || 'تعذر حفظ بيانات الاعتماد بأمان');
    }
  };

  // اختبار الاتصال لا يقبل DSN من المتصفح؛ يرسل معرف الاتصال المحفوظ فقط.
  const handleTestConnectionWithParams = async (connId: string, connName: string) => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/database/connectors/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectionId: connId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'فشل الاتصال');
      setTestResult(data);

      if (data.tables && Array.isArray(data.tables)) {
        const mappedCatalog: TableCatalogItem[] = data.tables.map((t: any) => ({
          tableName: t.name,
          labelAr: t.labelAr || t.name,
          descriptionAr: `جدول ${t.name} في قاعدة البيانات (${connName})`,
          category: t.category || 'general',
          sensitivity: 'internal',
          tags: [],
          rowCount: t.rowCount || 0,
          hasData: (t.rowCount || 0) > 0,
          isMetadataCustomized: false,
        }));
        setCatalog(mappedCatalog);
        const totalTables = mappedCatalog.length;
        const populatedTables = mappedCatalog.filter(t => t.hasData).length;
        setStats({
          totalTables,
          populatedTables,
          emptyTables: totalTables - populatedTables,
          totalRowsApprox: mappedCatalog.reduce((sum, t) => sum + t.rowCount, 0),
          categoriesCount: {},
        });
      }
      toast.success(data.message || 'تم فحص الاتصال واكتشاف الجداول بنجاح! 🟢');
    } catch (err: any) {
      toast.error(err.message || 'فشل فحص الاتصال');
    } finally {
      setTesting(false);
    }
  };

  // إذا كان الاتصال جديداً، نحفظه أولاً ثم نختبره باستخدام معرفه.
  const handleTestConnection = async () => {
    try {
      let connectionId = selectedConnectionId;
      if (dbForm.customDsn.trim()) {
        connectionId = selectedConnectionId !== 'supabase_primary' && selectedConnectionId !== 'neon_test_db'
          ? selectedConnectionId
          : dbForm.connectionName.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 30);
        await persistConnectionProfile(connectionId, dbForm.connectionName, dbForm.customDsn);
        setSelectedConnectionId(connectionId);
        setDbForm(prev => ({ ...prev, customDsn: '', password: '' }));
        await fetchSavedConnections();
      }
      await handleTestConnectionWithParams(connectionId, dbForm.connectionName);
    } catch (err: any) {
      toast.error(err.message || 'تعذر حفظ الاتصال قبل الاختبار');
    }
  };

  // تصفية الجداول
  const filteredCatalog = useMemo(() => {
    return catalog.filter(t => {
      if (activeCategory !== 'all' && t.category !== activeCategory) return false;
      if (statusFilter === 'has_data' && !t.hasData) return false;
      if (statusFilter === 'empty' && t.hasData) return false;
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

  // البطاقات المعروضة حالياً بنظام Lazy Loading (التحميل الكسول)
  const visibleCatalog = useMemo(() => {
    return filteredCatalog.slice(0, visibleCount);
  }, [filteredCatalog, visibleCount]);

  // ── حسابات الرسوم البيانية (Charts Data Preparation) ──────────
  const categoryChartData = useMemo(() => {
    const counts: Record<string, number> = {};
    catalog.forEach(t => {
      const label = CATEGORY_LABELS_AR[t.category] || t.category;
      counts[label] = (counts[label] || 0) + 1;
    });
    return Object.entries(counts).map(([name, count]) => ({ name, count }));
  }, [catalog]);

  const topTablesChartData = useMemo(() => {
    return [...catalog]
      .sort((a, b) => b.rowCount - a.rowCount)
      .filter(t => t.rowCount > 0)
      .slice(0, 8)
      .map(t => ({
        name: t.tableName,
        rows: t.rowCount,
        labelAr: t.labelAr,
      }));
  }, [catalog]);

  const populatedPieData = useMemo(() => {
    const populated = catalog.filter(t => t.hasData).length;
    const empty = catalog.length - populated;
    return [
      { name: '🟢 بها بيانات حية', value: populated, color: '#10b981' },
      { name: '⚪ فارغة', value: empty, color: '#475569' },
    ];
  }, [catalog]);

  return (
    <div className="space-y-6 dir-rtl font-sans text-slate-100 animate-in fade-in duration-300">

      {/* ── Saved Database Connections Quick Switcher Bar ──────── */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-emerald-400" />
            <h4 className="text-xs font-bold text-white">ملفات اتصالات قواعد البيانات المحفوظة والمسجلة (Saved DB Profiles):</h4>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">انقر للتبديل الفوري بين قواعد البيانات</span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs no-scrollbar">
          {savedConnections.map(conn => {
            const isSelected = selectedConnectionId === conn.connection_id;
            return (
              <button
                key={conn.connection_id}
                onClick={() => handleSelectSavedConnection(conn)}
                className={`px-3.5 py-2 rounded-xl border flex items-center gap-2 transition-all whitespace-nowrap ${
                  isSelected
                    ? 'bg-emerald-600 text-white font-bold border-emerald-500 shadow-md shadow-emerald-900/30'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                <span>{conn.db_engine === 'mysql' ? '🟠' : conn.connection_id.includes('neon') ? '🔷' : '🟢'}</span>
                <span>{conn.connection_name}</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-slate-900/80 rounded-md border border-slate-800 font-mono">
                  {conn.db_name || 'DB'}
                </span>
              </button>
            );
          })}

          <button
            onClick={() => { setShowConfigForm(true); setDbForm(prev => ({ ...prev, connectionName: 'New Enterprise DB' })); }}
            className="px-3.5 py-2 rounded-xl bg-purple-600/20 border border-purple-500/30 text-purple-300 hover:bg-purple-600/30 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>تسجيل اتصال جديد</span>
          </button>
        </div>
      </div>

      {/* ── 1. Form Panel: إعدادات وتوصيل قاعدة بيانات جديدة ─────── */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden transition-all">
        <div
          onClick={() => setShowConfigForm(!showConfigForm)}
          className="p-5 bg-gradient-to-r from-slate-900 via-slate-900 to-purple-950/30 border-b border-slate-800 flex items-center justify-between cursor-pointer hover:bg-slate-800/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white flex items-center gap-2">
                ⚙️ إعدادات وتوصيل قواعد البيانات المتعددة (Database Connection Configurator)
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 font-mono">
                  PostgreSQL / MySQL / Custom DSN
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                تكوين بيانات الاتصال المباشرة، تحديد نوع المحرك، واستيراد التكوين الافتراضي لـ Supabase
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); handleFillSupabasePreset(); setShowConfigForm(true); }}
              className="px-3 py-1.5 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30 text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>تعبئة التكوين الافتراضي لـ Supabase الحالية</span>
            </button>

            {showConfigForm ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
          </div>
        </div>

        {showConfigForm && (
          <div className="p-6 bg-slate-950/90 border-t border-slate-800/80 space-y-5 animate-in fade-in">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">

              {/* نوع قاعدة البيانات */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">نوع قاعدة البيانات (DB Engine):</label>
                <select
                  value={dbForm.dbEngine}
                  onChange={e => setDbForm({ ...dbForm, dbEngine: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white font-medium focus:border-purple-500"
                >
                  <option value="postgresql">🐘 PostgreSQL (Supabase / AWS RDS / GCP / Neon)</option>
                  <option value="mysql">🟠 MySQL / MariaDB Cluster</option>
                  <option value="mssql">🔷 Microsoft SQL Server (MSSQL)</option>
                  <option value="oracle">🔴 Oracle Enterprise Database</option>
                  <option value="custom_dsn">⚡ Custom Connection String / DSN</option>
                </select>
              </div>

              {/* اسم الاتصال المعروض */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">اسم الاتصال المعروض (Connection Label):</label>
                <input
                  type="text"
                  value={dbForm.connectionName}
                  onChange={e => setDbForm({ ...dbForm, connectionName: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white"
                />
              </div>

              {/* وضع تشفير SSL */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">تشفير وحماية الاتصال (SSL Mode):</label>
                <select
                  value={dbForm.sslMode}
                  onChange={e => setDbForm({ ...dbForm, sslMode: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white"
                >
                  <option value="require">🔒 SSL Active (مفروض ومشفر)</option>
                  <option value="prefer">🛡️ SSL Prefer (مُفضل)</option>
                </select>
              </div>
            </div>

            {/* تفاصيل المعلمات الجغرافية والمنفذ */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">عنوان الخادم (Host):</label>
                <input
                  type="text"
                  value={dbForm.host}
                  onChange={e => setDbForm({ ...dbForm, host: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">المنفذ (Port):</label>
                <input
                  type="text"
                  value={dbForm.port}
                  onChange={e => setDbForm({ ...dbForm, port: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">اسم الداتابيز (DB Name):</label>
                <input
                  type="text"
                  value={dbForm.dbName}
                  onChange={e => setDbForm({ ...dbForm, dbName: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">اسم المستخدم (User):</label>
                <input
                  type="text"
                  value={dbForm.username}
                  onChange={e => setDbForm({ ...dbForm, username: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono"
                />
              </div>
            </div>

            {/* Connection String / DSN */}
            <div className="text-xs space-y-1">
              <label className="block text-slate-300 font-semibold">رابط الاتصال المباشر (Connection String / DSN):</label>
              <input
                type="text"
                value={dbForm.customDsn}
                onChange={e => setDbForm({ ...dbForm, customDsn: e.target.value })}
                className="w-full bg-slate-900 border border-purple-500/30 rounded-xl px-3 py-2 text-purple-300 font-mono text-xs"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-800">
              <button
                type="button"
                onClick={handleSaveConnection}
                disabled={savingConnection}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-2 border border-slate-700 transition-all disabled:opacity-50"
              >
                {savingConnection ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 text-emerald-400" />}
                <span>💾 حفظ الاتصال في المنظومة</span>
              </button>

              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testing}
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-purple-600/30 transition-all disabled:opacity-50"
              >
                {testing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                <span>🔌 الاتصال واختبار المزود (Connect & Register)</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── 2. Active Database Connection Card ───────────────────── */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Server className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white">🟢 {dbForm.connectionName}</h3>
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono font-bold">
                  {dbForm.dbEngine.toUpperCase()}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                قاعدة البيانات التشغيلية المستهدفة حالياً للنظام والمستودع المؤسسي
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleTestConnection}
              disabled={testing}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-emerald-600/30 transition-all disabled:opacity-50"
            >
              {testing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              <span>⚡ اختبار الاتصال والإحصائيات الحية</span>
            </button>

            <button
              onClick={() => setIsCatalogModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-purple-600/30 transition-all"
            >
              <Database className="w-4 h-4" />
              <span>🗂️ فتح النافذة التفاعلية للكتالوج</span>
            </button>
          </div>
        </div>

        {/* Dynamic Connection Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-mono">
          <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800/80 space-y-1">
            <span className="text-slate-400 flex items-center gap-1.5 text-[11px]">
              <Table className="w-3.5 h-3.5 text-emerald-400" />إجمالي الجداول:
            </span>
            <p className="text-lg font-bold text-white">{stats?.totalTables || catalog.length || 0}</p>
          </div>

          <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800/80 space-y-1">
            <span className="text-slate-400 flex items-center gap-1.5 text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />جداول بها بيانات:
            </span>
            <p className="text-lg font-bold text-emerald-300">{stats?.populatedTables || 0}</p>
          </div>

          <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800/80 space-y-1">
            <span className="text-slate-400 flex items-center gap-1.5 text-[11px]">
              <AlertCircle className="w-3.5 h-3.5 text-slate-500" />جداول فارغة:
            </span>
            <p className="text-lg font-bold text-slate-400">{stats?.emptyTables || 0}</p>
          </div>

          <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800/80 space-y-1">
            <span className="text-slate-400 flex items-center gap-1.5 text-[11px]">
              <Layers className="w-3.5 h-3.5 text-purple-400" />إجمالي السجلات:
            </span>
            <p className="text-lg font-bold text-purple-300">
              {stats?.totalRowsApprox?.toLocaleString('ar-EG') || '0'}
            </p>
          </div>
        </div>

        {testResult && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 p-3 rounded-xl text-xs text-emerald-200 flex items-center justify-between font-mono animate-in fade-in">
            <span>🟢 {testResult.message}</span>
            <span>Latency: {testResult.latencyMs}ms | Engine: {testResult.dbEngine || 'PostgreSQL'}</span>
          </div>
        )}
      </div>

      {/* ── Toolbar: Search & Category Filters ────────────────── */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          {/* البحث */}
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="🔍 ابحث بالاسم اللاتيني للجدول أو الوصف العربي (مثال: customers, الموردين, invoices)..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-10 pl-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-all"
            />
          </div>

          {/* فلتر السجلات */}
          <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs w-full md:w-auto justify-center">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-all ${statusFilter === 'all' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-400 hover:text-white'}`}
            >
              جميع الجداول ({catalog.length})
            </button>
            <button
              onClick={() => setStatusFilter('has_data')}
              className={`px-3 py-1.5 rounded-lg transition-all ${statusFilter === 'has_data' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-400 hover:text-white'}`}
            >
              🟢 بها بيانات
            </button>
            <button
              onClick={() => setStatusFilter('empty')}
              className={`px-3 py-1.5 rounded-lg transition-all ${statusFilter === 'empty' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-400 hover:text-white'}`}
            >
              ⚪ فارغة
            </button>
          </div>
        </div>

        {/* التبويبات التصنيفية */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs no-scrollbar border-t border-slate-800 pt-3">
          {CATEGORY_TABS.map(tab => {
            const isActive = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveCategory(tab.id)}
                className={`px-3.5 py-2 rounded-xl border whitespace-nowrap flex items-center gap-2 transition-all ${
                  isActive
                    ? 'bg-emerald-600 text-white font-bold border-emerald-500 shadow-md'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Table Cards Grid with Lazy Loading (6 initial items = 2 rows) ── */}
      {loading ? (
        <div className="p-16 text-center text-slate-500 space-y-3 bg-slate-900 border border-slate-800 rounded-2xl">
          <RefreshCw className="w-8 h-8 mx-auto text-emerald-400 animate-spin" />
          <p className="text-xs">جاري تمشيط جداول محرك الداتابيز حياً...</p>
        </div>
      ) : filteredCatalog.length === 0 ? (
        <div className="p-16 text-center text-slate-500 space-y-2 bg-slate-900 border border-dashed border-slate-800 rounded-2xl">
          <Info className="w-8 h-8 mx-auto text-slate-600" />
          <p className="text-sm font-semibold text-slate-300">لا توجد جداول مطابقة للبحث الحجمي الحالي</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleCatalog.map(item => (
              <div
                key={item.tableName}
                className="bg-slate-900 border border-slate-800 hover:border-emerald-500/40 rounded-2xl p-5 shadow-xl transition-all space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-emerald-400 font-bold text-xs truncate max-w-[180px]">
                      {item.tableName}
                    </span>
                    {item.hasData ? (
                      <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                        🟢 {item.rowCount.toLocaleString('ar-EG')} سجل
                      </span>
                    ) : (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-500 border border-slate-700">
                        ⚪ فارغ
                      </span>
                    )}
                  </div>

                  <h4 className="font-bold text-xs text-white">{item.labelAr}</h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed min-h-[36px] line-clamp-2">
                    {item.descriptionAr && !item.descriptionAr.includes('Supabase Production ERP DB')
                      ? item.descriptionAr
                      : `جدول ${item.tableName} في قاعدة البيانات (${dbForm.connectionName})`}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-[10px] text-slate-500 bg-slate-950 px-2 py-0.5 rounded-lg border border-slate-800">
                    فئة: {item.category}
                  </span>

                  <button
                    onClick={() => startEdit(item)}
                    className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-[11px] flex items-center gap-1 transition-all"
                  >
                    <Edit3 className="w-3 h-3 text-emerald-400" />
                    <span>تعديل الوصف والتصنيف</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* ── Lazy Loading "Load More" Button ───────────────── */}
          {visibleCount < filteredCatalog.length && (
            <div className="pt-3 text-center">
              <button
                onClick={() => setVisibleCount(prev => prev + 12)}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs flex items-center gap-2 mx-auto shadow-lg shadow-emerald-900/40 transition-all border border-emerald-400/30"
              >
                <ArrowDownCircle className="w-4 h-4 animate-bounce" />
                <span>
                  ⏬ تحميل المزيد من الجداول (معروض {visibleCatalog.length} من أصل {filteredCatalog.length} جدول) — اضغط لتحميل 12 جدول إضافي
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── 3. Visual Analytics Charts Section (أسفل بطاقات الجداول) ──── */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <BarChart2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white flex items-center gap-2">
                📊 التحليلات البيانية المتقدمة لقاعدة البيانات ({dbForm.connectionName})
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                رسوم بيانية توضح توزيع الجداول حسب القطاعات وأحجام السجلات الفعلية ونسب الامتلاء
              </p>
            </div>
          </div>

          <span className="text-xs font-mono text-slate-400 bg-slate-950 px-3 py-1 rounded-xl border border-slate-800">
            بيانات حية 100%
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Chart 1: توزيع الجداول حسب القطاعات */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-3">
            <h4 className="font-bold text-xs text-slate-300 flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-emerald-400" />
              توزيع الجداول حسب القطاعات والشرائح
            </h4>
            <div className="h-64 text-xs font-mono">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                  <XAxis dataKey="name" stroke="#64748b" fontSize={10} interval={0} angle={-30} textAnchor="end" />
                  <YAxis stroke="#64748b" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', fontSize: '12px' }} />
                  <Bar dataKey="count" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 2: أعلى 8 جداول اكتظاظاً بالسجلات */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-3">
            <h4 className="font-bold text-xs text-slate-300 flex items-center gap-2">
              <Table className="w-4 h-4 text-purple-400" />
              أكبر 8 جداول من حيث عدد السجلات الحقيقية
            </h4>
            <div className="h-64 text-xs font-mono">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topTablesChartData} layout="vertical" margin={{ top: 10, right: 20, left: 40, bottom: 10 }}>
                  <XAxis type="number" stroke="#64748b" fontSize={10} />
                  <YAxis dataKey="name" type="category" stroke="#64748b" fontSize={10} width={110} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', fontSize: '12px' }} />
                  <Bar dataKey="rows" fill="#8b5cf6" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 3: نسبة الجداول المأهولة vs الفارغة */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-3">
            <h4 className="font-bold text-xs text-slate-300 flex items-center gap-2">
              <PieIcon className="w-4 h-4 text-teal-400" />
              نسبة الجداول المأهولة بالسجلات vs الفارغة
            </h4>
            <div className="h-64 text-xs font-mono flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={populatedPieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {populatedPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', fontSize: '12px' }} />
                  <Legend verticalAlign="bottom" height={36} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

        </div>
      </div>

      {/* ── 4. Password / Credentials Authentication Prompt Modal ── */}
      {showAuthModal && authTargetProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in dir-rtl font-sans">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
              <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-white">تأكيد بيانات اعتماد الاتصال (Auth Credentials)</h3>
                <p className="text-xs text-slate-400 mt-0.5">{authTargetProfile.connection_name}</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1">اسم المستخدم (User):</label>
                <input
                  type="text"
                  value={promptUsername}
                  onChange={e => setPromptUsername(e.target.value)}
                  placeholder="مثال: neondb_owner"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1">كلمة المرور (Password):</label>
                <input
                  type="password"
                  value={promptPassword}
                  onChange={e => setPromptPassword(e.target.value)}
                  placeholder="أدخل كلمة المرور السرية لـ DB"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleApplyAuthPassword}
                className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-purple-600/30"
              >
                <Key className="w-3.5 h-3.5" />
                <span>تأكيد والاتصال الآن</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Direct Edit Metadata Modal Overlay for Table Card ───── */}
      {editingTable && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md p-6 flex items-center justify-center animate-in fade-in dir-rtl font-sans text-slate-100">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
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

      {/* Database Catalog Interactive Modal */}
      <DatabaseCatalogModal
        isOpen={isCatalogModalOpen}
        onClose={() => setIsCatalogModalOpen(false)}
        connectionId={selectedConnectionId}
        connectionName={dbForm.connectionName}
      />
    </div>
  );
}

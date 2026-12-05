'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { CustomerConnectionService, IntegrationApprovalRequest } from './customer-connection-service';
import { CustomerSystemConnection, ConnectorDefinition } from './types';
import { OdooConnectorService } from './odoo-connector-service';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { FiShield, FiLink, FiServer, FiLock, FiPlus, FiAlertTriangle, FiCheckCircle, FiXCircle, FiTrash2, FiActivity, FiClock, FiInbox, FiUserCheck, FiBell, FiEdit3 } from 'react-icons/fi';

const MANAGED_NEON_PRESET_REF = 'managed://neon_test_db';

interface CustomerConnectionStudioProps {
  tenantId?: string;
  domainId?: string;
}

export const CustomerConnectionStudio: React.FC<CustomerConnectionStudioProps> = ({
  tenantId = 'cmp-alnoor-hospital',
  domainId = 'domain-hr-01',
}) => {
  const [connections, setConnections] = useState<CustomerSystemConnection[]>([]);
  const [connectors, setConnectors] = useState<ConnectorDefinition[]>([]);
  const [approvalRequests, setApprovalRequests] = useState<IntegrationApprovalRequest[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showRevokeModal, setShowRevokeModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedConnection, setSelectedConnection] = useState<CustomerSystemConnection | null>(null);
  const [editingConnection, setEditingConnection] = useState<CustomerSystemConnection | null>(null);

  // Form states
  const [integrationMethod, setIntegrationMethod] = useState<'ERP' | 'DATABASE' | 'PRIVATE_AGENT' | 'FILE_EVENT' | 'CUSTOM'>('ERP');
  const [selectedConnectorId, setSelectedConnectorId] = useState('');
  const [connectionName, setConnectionName] = useState('');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [entityScopes, setEntityScopes] = useState('A_Employee, A_WorkSchedule');
  const [accessMode, setAccessMode] = useState<'READ_ONLY' | 'READ_WRITE'>('READ_ONLY');
  const [revocationReason, setRevocationReason] = useState('');

  // Odoo Schema-Driven Form States (Write-Only Secrets Protected)
  const [odooDbName, setOdooDbName] = useState('odoo_production');
  const [odooUsername, setOdooUsername] = useState('admin@company.com');
  const [odooApiKey, setOdooApiKey] = useState('');
  const [testingOdoo, setTestingOdoo] = useState(false);

  // Edit Form States
  const [editConnectionName, setEditConnectionName] = useState('');
  const [editEndpointUrl, setEditEndpointUrl] = useState('');
  const [editEntityScopes, setEditEntityScopes] = useState('');
  const [editAccessMode, setEditAccessMode] = useState<'READ_ONLY' | 'READ_WRITE'>('READ_ONLY');

  // Live test connection state inside modal
  const [testingDsn, setTestingDsn] = useState(false);
  const [testResult, setTestResult] = useState<any | null>(null);
  const [tableSearchQuery, setTableSearchQuery] = useState('');
  const [tableFilterMode, setTableFilterMode] = useState<'ALL' | 'HAS_DATA' | 'SELECTED'>('ALL');

  // Ref to always read the live value of showEditModal inside async handlers (avoids stale closure)
  const showEditModalRef = useRef(showEditModal);
  useEffect(() => { showEditModalRef.current = showEditModal; }, [showEditModal]);

  // Helper: Active scope string (depends on whether Edit or Create Modal is open)
  const activeScopesString = showEditModal ? editEntityScopes : entityScopes;
  const setActiveScopesString = (val: string) => {
    if (showEditModalRef.current) {
      setEditEntityScopes(val);
    } else {
      setEntityScopes(val);
    }
  };

  // Helper: Current selected tables array
  const currentSelectedTables = useMemo(() => {
    return activeScopesString
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
  }, [activeScopesString]);

  // Helper: Toggle single table in scope
  const toggleTableInScope = (tableName: string) => {
    const isSelected = currentSelectedTables.includes(tableName);
    let updated: string[];
    if (isSelected) {
      updated = currentSelectedTables.filter(t => t !== tableName);
    } else {
      updated = [...currentSelectedTables, tableName];
    }
    setActiveScopesString(updated.join(', '));
  };

  // Helper: Select all discovered tables
  const selectAllDiscoveredTables = () => {
    if (!testResult?.tables || !Array.isArray(testResult.tables)) return;
    const allNames = testResult.tables.map((t: any) => t.name);
    const merged = Array.from(new Set([...currentSelectedTables, ...allNames]));
    setActiveScopesString(merged.join(', '));
  };

  // Helper: Clear all selections
  const clearAllDiscoveredTables = () => {
    setActiveScopesString('');
  };

  // ── الكيانات الافتراضية حسب نوع الموصل ──────────────────────
  const DEFAULT_SCOPES_BY_SYSTEM: Record<string, string> = {
    SAP_S4HANA:       'A_Employee, A_BusinessPartner, A_WorkSchedule, A_PayrollRecord',
    WORKDAY:          'Workers, Organizations, TimeOffRequests, CompensationData',
    ORACLE_EBS:       'PO_HEADERS_ALL, PO_LINES_ALL, PO_VENDORS, PO_RECEIPTS',
    POSTGRESQL:       'purchase_orders, suppliers, delivery_logs, inventory_items, financial_records',
    ODOO:             'res.partner, purchase.order, account.move, hr.employee, stock.picking, product.product',
    CUSTOM_CERTIFIED: 'entity_1, entity_2',
  };

  const handleConnectorChange = (connectorId: string) => {
    setSelectedConnectorId(connectorId);
    setTestResult(null);
    const chosen = connectors.find(c => c.connector_id === connectorId);
    if (chosen) {
      // تحديث نطاق الكيانات تلقائياً
      const scopes = DEFAULT_SCOPES_BY_SYSTEM[chosen.system_type] || chosen.supported_entities.join(', ');
      setEntityScopes(scopes);
      // تحديث عنوان نهاية الاتصال حسب النوع
      if (chosen.system_type === 'POSTGRESQL') {
        setIntegrationMethod('DATABASE');
        setEndpointUrl(MANAGED_NEON_PRESET_REF);
      } else if (chosen.system_type === 'ODOO') {
        setIntegrationMethod('ERP');
        setEndpointUrl('https://erp.company.com');
      } else if (chosen.system_type === 'SAP_S4HANA') {
        setIntegrationMethod('ERP');
        setEndpointUrl('https://sap-prd.domain.sa/sap/bc/srt/rfc/sap/');
      } else if (chosen.system_type === 'WORKDAY') {
        setIntegrationMethod('ERP');
        setEndpointUrl('https://wd3-impl.workday.com/ccx/api/v1/');
      } else if (chosen.system_type === 'ORACLE_EBS') {
        setIntegrationMethod('ERP');
        setEndpointUrl('https://oracle-prd.domain.sa/ebs/services/');
      }
    }
  };

  const handleTestOdooConnection = async () => {
    setTestingOdoo(true);
    setTestResult(null);
    setTableFilterMode('ALL');
    setTableSearchQuery('');
    try {
      const res = await OdooConnectorService.testOdooConnection({
        serverUrl: endpointUrl || 'https://erp.company.com',
        dbName: odooDbName,
        username: odooUsername,
        apiKey: odooApiKey || 'demo-api-key',
      });
      if (!res.success) {
        throw new Error(res.errorMessage || 'فشل الاتصال بخادم Odoo');
      }
      setTestResult({
        success: true,
        message: `تم فحص خادم ${res.serverVersion} عبر JSON-RPC بنجاح (زمن الاستجابة: ${res.latencyMs}ms)`,
        tables: (res.models || []).map(m => ({ name: m.model, rowCount: m.rowCount })),
      });
      if (res.models && res.models.length > 0) {
        const modelNames = res.models.map(m => m.model).join(', ');
        setEntityScopes(modelNames);
      }
      toast.success(`تم الاتصال بنجاح بخادم Odoo (${res.serverVersion}) واكتشاف النماذج! 🟢`);
    } catch (err: any) {
      setTestResult({ success: false, error: err.message });
      toast.error(err.message || 'فشل الاتصال بـ Odoo');
    } finally {
      setTestingOdoo(false);
    }
  };

  const handleTestDsnConnection = async (targetUrl?: string) => {
    // Use ref to get live showEditModal value (avoids stale closure inside async)
    const isEditMode = showEditModalRef.current;
    const urlToTest = targetUrl || (isEditMode ? editEndpointUrl : endpointUrl);
    if (!urlToTest || urlToTest.trim().length < 5) {
      toast.error('يرجى إدخال رابط DSN أو عنوان الخدمة أولاً قبل الفحص');
      return;
    }
    setTestingDsn(true);
    setTestResult(null);
    setTableFilterMode('ALL');
    setTableSearchQuery('');
    try {
      // The API accepts saved connection IDs only. Persist a custom PostgreSQL
      // DSN through the encrypted server-side connection endpoint before testing.
      const connectionId = urlToTest === MANAGED_NEON_PRESET_REF
        ? 'neon_test_db'
        : await syncConnectionToSystem(
            isEditMode ? editConnectionName : connectionName || 'Business Domain Connection',
            urlToTest
          );
      const res = await fetch('/api/admin/database/connectors/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectionId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'فشل الاتصال بالمزود المستهدف');
      }
      setTestResult(data);
      // Auto-populate entity scopes with discovered table names
      if (data.tables && Array.isArray(data.tables) && data.tables.length > 0) {
        const tableNames = data.tables.map((t: any) => t.name).join(', ');
        // Write directly to avoid stale closure on setActiveScopesString
        if (isEditMode) {
          setEditEntityScopes(tableNames);
        } else {
          setEntityScopes(tableNames);
        }
      }
      toast.success(data.message || 'تم اختبار الاتصال واكتشاف الجداول الحقيقية بنجاح! 🟢');
    } catch (err: any) {
      setTestResult({ success: false, error: err.message });
      toast.error(err.message || 'فشل الاتصال بقاعدة البيانات');
    } finally {
      setTestingDsn(false);
    }
  };

  const renderDiscoveredTablesBanner = (onAutoFillPreset?: () => void) => {
    if (!testResult) return null;

    return (
      <div className={`p-3 rounded-2xl border text-xs font-mono space-y-2.5 ${
        testResult.success
          ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
          : 'bg-red-950/40 border-red-500/40 text-red-300'
      }`}>
        <div className="flex justify-between items-center font-bold">
          <span>{testResult.success ? '🟢 تم الاتصال واكتشاف الهيكل حياً' : '🔴 فشل فحص الاتصال'}</span>
          {testResult.latencyMs && <span>الاستجابة: {testResult.latencyMs}ms | {testResult.dbEngine || 'DB'}</span>}
        </div>
        {testResult.error && (
          <div className="space-y-1.5">
            <p className="text-[11px] text-red-300">{testResult.error}</p>
            {onAutoFillPreset && (
              <button
                type="button"
                onClick={() => {
                  onAutoFillPreset();
                  handleTestDsnConnection(MANAGED_NEON_PRESET_REF);
                }}
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-[10px] shadow transition-all font-sans"
              >
                ⚡ استخدام اتصال Neon المدار بالخادم واكتشاف 8 جداول الآن 🚀
              </button>
            )}
          </div>
        )}
        {testResult.tables && Array.isArray(testResult.tables) && (() => {
          const matchingTables = testResult.tables.filter((t: any) => {
            if (tableFilterMode === 'HAS_DATA' && !(t.rowCount > 0)) return false;
            if (tableFilterMode === 'SELECTED' && !currentSelectedTables.includes(t.name)) return false;
            if (tableSearchQuery.trim()) {
              return t.name.toLowerCase().includes(tableSearchQuery.toLowerCase().trim());
            }
            return true;
          });

          const selectedCountInDiscovered = testResult.tables.filter((t: any) =>
            currentSelectedTables.includes(t.name)
          ).length;

          return (
            <div className="pt-2 border-t border-emerald-500/30 space-y-2 font-sans">
              <div className="flex justify-between items-center flex-wrap gap-2">
                <span className="text-[11px] text-emerald-300 font-bold flex items-center gap-1">
                  🔍 الجداول المكتشفة ({testResult.tables.length})
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[9px] font-mono">
                    المحدد: {selectedCountInDiscovered} من {testResult.tables.length}
                  </Badge>
                </span>
                <div className="flex items-center gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={selectAllDiscoveredTables}
                    className="px-2 py-0.5 bg-emerald-600/30 hover:bg-emerald-600 text-emerald-200 border border-emerald-500/40 rounded-lg font-bold transition-all"
                  >
                    ✓ تحديد الكل ({testResult.tables.length})
                  </button>
                  <button
                    type="button"
                    onClick={clearAllDiscoveredTables}
                    className="px-2 py-0.5 bg-slate-900 hover:bg-red-950 text-slate-300 hover:text-red-300 border border-slate-700 rounded-lg font-bold transition-all"
                  >
                    ✗ تفريغ النطاق
                  </button>
                </div>
              </div>

              {/* Search Input & Quick Filter Chips */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative flex-1 min-w-[180px]">
                  <input
                    type="text"
                    value={tableSearchQuery}
                    onChange={(e) => setTableSearchQuery(e.target.value)}
                    placeholder="🔍 ابحث في الجداول المكتشفة (مثال: purchase, invoice)..."
                    className="w-full bg-slate-950 border border-emerald-500/30 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400 font-mono"
                  />
                </div>
                <div className="flex items-center gap-1 text-[10px] bg-slate-950 p-0.5 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setTableFilterMode('ALL')}
                    className={`px-2 py-0.5 rounded-md transition-all ${tableFilterMode === 'ALL' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-400'}`}
                  >
                    الكل ({testResult.tables.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTableFilterMode('HAS_DATA')}
                    className={`px-2 py-0.5 rounded-md transition-all ${tableFilterMode === 'HAS_DATA' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-400'}`}
                  >
                    🟢 بها بيانات
                  </button>
                  <button
                    type="button"
                    onClick={() => setTableFilterMode('SELECTED')}
                    className={`px-2 py-0.5 rounded-md transition-all ${tableFilterMode === 'SELECTED' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-400'}`}
                  >
                    🎯 المحددة ({selectedCountInDiscovered})
                  </button>
                </div>
              </div>

              {/* Discovered Table Interactive Badges List */}
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 bg-slate-950/90 rounded-2xl border border-slate-800 shadow-inner">
                {matchingTables.length === 0 ? (
                  <span className="text-[10px] text-slate-500 p-2">لا توجد جداول مطابقة للبحث الحجمي الحالية.</span>
                ) : (
                  matchingTables.map((t: any, idx: number) => {
                    const isSelected = currentSelectedTables.includes(t.name);
                    return (
                      <Badge
                        key={idx}
                        onClick={() => toggleTableInScope(t.name)}
                        className={`text-[10px] cursor-pointer font-mono transition-all px-2.5 py-1 rounded-xl flex items-center gap-1.5 shadow-sm ${
                          isSelected
                            ? 'bg-emerald-500/30 text-emerald-200 border-emerald-400 font-bold shadow-emerald-950/50 scale-105'
                            : 'bg-slate-900/80 text-slate-300 hover:bg-slate-800 border-slate-700/80 hover:text-white'
                        }`}
                      >
                        <span>{isSelected ? '✓' : '+'}</span>
                        <span>{t.name}</span>
                        <span className="text-[9px] opacity-75 font-sans px-1 rounded bg-slate-950/60">
                          {t.rowCount || 0}
                        </span>
                      </Badge>
                    );
                  })
                )}
              </div>
            </div>
          );
        })()}
      </div>
    );
  };

  const syncConnectionToSystem = async (name: string, dsnUrl: string): Promise<string> => {
    const connId = `conn_${name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now()}`;
    const res = await fetch('/api/admin/database/connections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        connectionId: connId,
        connectionName: name,
        dbEngine: 'postgresql',
        customDsn: dsnUrl,
        sslMode: 'require',
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'تعذر حفظ الاتصال المشفر على الخادم.');
    }
    return connId;
  };

  const refreshData = () => {
    setConnections(CustomerConnectionService.listConnectionsByTenant(tenantId));
    setConnectors(CustomerConnectionService.listAvailableConnectors());
    setApprovalRequests(CustomerConnectionService.listApprovalRequests());
  };

  const handleApproveRequest = async (reqId: string) => {
    const req = approvalRequests.find(r => r.requestId === reqId);
    try {
      if (req && (req.systemType === 'POSTGRESQL' || endpointUrl.startsWith('postgres'))) {
        if (endpointUrl && endpointUrl !== MANAGED_NEON_PRESET_REF) {
          await syncConnectionToSystem(req.systemName, endpointUrl);
        }
      }
      CustomerConnectionService.approveRequest(reqId, 'Organization Admin (BD-CONNECT Governance)');
      toast.success(`تم اعتماد الطلب (${reqId}) بعد حفظ بيانات الاتصال المشفرة بنجاح. 🟢`);
      refreshData();
    } catch (err: any) {
      toast.error(err?.message || 'تعذر حفظ الاتصال؛ لم يتم اعتماد الطلب.');
    }
  };

  const handleRejectRequest = (reqId: string) => {
    CustomerConnectionService.rejectRequest(reqId, 'تم رفض الطلب بواسطة مسؤول المنظمة لحماية نطاق البيانات');
    toast.error(`تم رفض الطلب (${reqId}) وتوثيق السبب بنجاح 🔴`);
    refreshData();
  };

  const handleSendReminder = (reqId: string) => {
    const updated = CustomerConnectionService.sendReminder(reqId);
    if (updated) {
      toast.info(`🔔 تم إرسال تذكير جديد لمسؤول الاتصالات (إجمالي التنبيهات: ${updated.notificationsCount || 1})`, { duration: 5000 });
      refreshData();
    }
  };

  useEffect(() => {
    refreshData();
    // Same-tab Pub/Sub listener
    const unsubscribe = CustomerConnectionService.subscribe(() => {
      refreshData();
    });
    // Cross-tab listener: when wizard in /developer tab submits a new request,
    // /connect page detects it via the storage event and refreshes immediately.
    const handleStorage = (e: StorageEvent) => {
      CustomerConnectionService.handleCrossTabStorageChange(e.key || '');
      refreshData();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleStorage);
    }
    return () => {
      unsubscribe();
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorage);
      }
    };
  }, [tenantId]);

  const handleCreateConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConnectorId || !connectionName || !endpointUrl) return;

    const scopes = entityScopes.split(',').map(s => s.trim()).filter(Boolean);
    try {
      // Save server-side first; do not show a successful local connection if
      // encrypted credential persistence fails.
      if (integrationMethod === 'DATABASE' && endpointUrl !== MANAGED_NEON_PRESET_REF) {
        await syncConnectionToSystem(connectionName, endpointUrl);
      }
      CustomerConnectionService.createConnection({
        tenantId,
        domainId,
        connectionName,
        connectorId: selectedConnectorId,
        endpointUrl,
        allowedEntityScopes: scopes,
        authorizedByOwnerId: 'owner-dr-almansour',
        accessMode,
      });
    } catch (err: any) {
      toast.error(err?.message || 'تعذر حفظ الاتصال؛ لم يتم تفعيله.');
      return;
    }

    setShowAddModal(false);
    setConnectionName('');
    setEndpointUrl('');
    setTestResult(null);
    toast.success(`تم حفظ وإدراج ملف الاتصال (${connectionName}) وتفعيله للمنظومة! 💾`);
    refreshData();
  };

  const handleRevokeConnection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConnection || !revocationReason) return;

    CustomerConnectionService.revokeConnection({
      connectionId: selectedConnection.connection_id,
      tenantId,
      revokedByOwnerId: 'owner-dr-almansour',
      reason: revocationReason,
    });

    setShowRevokeModal(false);
    setRevocationReason('');
    setSelectedConnection(null);
    refreshData();
  };

  const handleStartEdit = (conn: CustomerSystemConnection) => {
    setEditingConnection(conn);
    setEditConnectionName(conn.connection_name);
    setEditEndpointUrl(conn.endpoint_url);
    setEditEntityScopes(conn.allowed_entity_scopes.join(', '));
    setEditAccessMode(conn.access_mode || 'READ_ONLY');
    setTestResult(null);
    setShowEditModal(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingConnection) return;

    const scopes = editEntityScopes.split(',').map(s => s.trim()).filter(Boolean);
    try {
      if (editingConnection.system_type === 'POSTGRESQL' && editEndpointUrl !== MANAGED_NEON_PRESET_REF) {
        await syncConnectionToSystem(editConnectionName, editEndpointUrl);
      }
      CustomerConnectionService.updateConnection({
        connectionId: editingConnection.connection_id,
        tenantId,
        connectionName: editConnectionName,
        endpointUrl: editEndpointUrl,
        allowedEntityScopes: scopes,
        accessMode: editAccessMode,
      });
    } catch (err: any) {
      toast.error(err?.message || 'تعذر تحديث الاتصال المشفر؛ لم يتم اعتماد التغيير.');
      return;
    }
    setShowEditModal(false);
    setEditingConnection(null);
    toast.success(`تم تحديث بيانات الاتصال (${editConnectionName}) والمزامنة بنجاح! 💾`);
    refreshData();
  };

  const handleConfirmDelete = async () => {
    if (!selectedConnection) return;
    try {
      CustomerConnectionService.deleteConnection(selectedConnection.connection_id);
      await fetch(`/api/admin/database/connections?connectionId=${encodeURIComponent(selectedConnection.connection_id)}`, {
        method: 'DELETE',
      });
      toast.success(`تم حذف بطاقة الاتصال (${selectedConnection.connection_name}) بالكامل 🗑️`);
    } catch (err: any) {
      toast.error('حدث خطأ أثناء الحذف');
    } finally {
      setShowDeleteModal(false);
      setSelectedConnection(null);
      refreshData();
    }
  };

  return (
    <div className="space-y-6 text-slate-100 p-6 bg-slate-950 min-h-screen" dir="rtl">
      {/* ── HEADER BANNER ── */}
      <div className="p-6 bg-gradient-to-r from-slate-900 via-indigo-950/60 to-slate-900 border border-indigo-500/30 rounded-3xl space-y-3 shadow-2xl relative overflow-hidden">
        <div className="flex justify-between items-start flex-wrap gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2">
              <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/40 px-3 py-1 font-bold text-xs">
                🌐 BD-CONNECT · بوابة ربط وتفويض أنظمة العميل
              </Badge>
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px]">
                نظام حماية العزل الدستوري mTLS / RLS
              </Badge>
            </div>
            <h1 className="text-2xl font-black text-white mt-2">حوكمة اتصالات الأنظمة المؤسسية (Customer System Connection Boundary)</h1>
            <p className="text-xs text-slate-300 max-w-3xl mt-1 leading-relaxed">
              المطور يبني ويصادق على موصل الصوت والـ Connector، بينما تملك المؤسسة (Customer Business Domain) السلطة الحصرية للإنشاء، التحديد، التفويض، وسحب الوصول فورياً دون تدخل المطور.
            </p>
          </div>
          <Button
            onClick={() => setShowAddModal(true)}
            className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-6 py-2.5 rounded-2xl shadow-xl border border-indigo-400/30 gap-2 text-xs"
          >
            <FiPlus /> ربط نظام مؤسسي جديد 🚀
          </Button>
        </div>

        <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5 text-amber-300 font-bold">
            <FiShield className="text-amber-400" /> القاعدة الدستورية: Developer provides HOW. Customer Business Domain decides WHAT, WHERE, and WHO may access it.
          </span>
          <span>إجمالي الاتصالات: {connections.length}</span>
        </div>
      </div>

      {/* ── ORGANIZATION ADMIN APPROVAL REQUESTS INBOX ── */}
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="text-lg font-black text-white flex items-center gap-2">
            <FiInbox className="text-amber-400" /> صندوق طلبات اعتماد الاتصالات المعلقة (Pending Organization Connection Requests)
          </h3>
          <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/30 font-mono text-xs">
            {approvalRequests.filter(r => r.status === 'WAITING_APPROVAL').length} طلبات معلقة
          </Badge>
        </div>

        {approvalRequests.filter(r => r.status === 'WAITING_APPROVAL').length === 0 ? (
          <div className="p-6 text-center text-slate-500 bg-slate-900/40 rounded-2xl border border-slate-800 text-xs">
            ✨ لا توجد طلبات اعتماد معلقة حالياً. جميع اتصالات المنظمة معتمدة وموثقة.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {approvalRequests.filter(r => r.status === 'WAITING_APPROVAL').map((req) => (
              <Card key={req.requestId} className="bg-slate-900 border-amber-500/40 text-slate-100 rounded-3xl overflow-hidden shadow-2xl space-y-0">
                <CardHeader className="bg-amber-950/30 border-b border-amber-500/30 p-4">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-amber-400 font-black text-sm">{req.requestId}</span>
                      <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[10px] font-bold">
                        ⏳ WAITING_APPROVAL
                      </Badge>
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {new Date(req.submittedAt).toLocaleTimeString('ar-EG')}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="p-4 space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2 text-[11px] p-3 bg-slate-950 rounded-xl border border-slate-800">
                    <div>
                      <span className="text-slate-400 block font-bold">اسم المشروع:</span>
                      <span className="text-white font-bold">{req.projectName}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-bold">المطور الطالب:</span>
                      <span className="text-indigo-300 font-mono font-bold">{req.developerId}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-bold">النظام المستهدف:</span>
                      <span className="text-purple-300 font-mono font-bold">{req.systemName}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-bold">النطاق المطلوب:</span>
                      <Badge className="bg-emerald-500/20 text-emerald-300 border-0 text-[9px]">
                        {req.requestedScope}
                      </Badge>
                    </div>
                  </div>

                  {/* Dual Approval Governance Badges */}
                  <div className="p-2.5 bg-slate-950/80 rounded-xl border border-slate-800 space-y-1.5 text-[10px]">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-400 font-bold">1. اعتماد حاجة الأعمال (/business):</span>
                      <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-bold text-[9px]">
                        ✓ APPROVED (Procurement Owner)
                      </Badge>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-400 font-bold">2. تفويض الاتصال بالمؤسسة (/connect):</span>
                      <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 font-bold text-[9px]">
                        ⏳ WAITING (Connection Owner)
                      </Badge>
                    </div>
                  </div>

                  {/* Notification & Reminder Scheduler Info */}
                  <div className="p-2.5 bg-amber-950/20 rounded-xl border border-amber-500/30 space-y-2 text-[10px]">
                    <div className="flex justify-between items-center text-amber-300 font-bold">
                      <span className="flex items-center gap-1">
                        <FiBell className="text-amber-400 animate-bounce" /> نظام التنبيهات والإشعارات الآلي:
                      </span>
                      <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[9px] font-mono font-bold">
                        {req.notificationsCount || 1} تنبيهات مرسلة 🔔
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[9px] text-slate-300">
                      <div>وقت إرسال الطلب: <span className="text-amber-200 font-mono">{new Date(req.submittedAt).toLocaleTimeString('ar-EG')}</span></div>
                      <div>تنبيه دوري آلي: <span className="text-amber-200 font-bold">كل 6 ساعات ⏳</span></div>
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="bg-slate-950 border-t border-slate-800 p-3 flex justify-between gap-2 flex-wrap">
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      onClick={() => handleRejectRequest(req.requestId)}
                      variant="outline"
                      className="border-red-500/40 text-red-400 hover:bg-red-950 text-xs font-bold gap-1 rounded-xl"
                    >
                      <FiXCircle /> رفض الطلب
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleSendReminder(req.requestId)}
                      variant="outline"
                      className="border-amber-500/40 text-amber-300 hover:bg-amber-950 text-xs font-bold gap-1 rounded-xl"
                    >
                      <FiBell /> تذكير الآن 🔔
                    </Button>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => handleApproveRequest(req.requestId)}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold gap-1 rounded-xl shadow-lg shadow-emerald-900/40"
                  >
                    <FiCheckCircle /> إقرار وتفويض الاتصال (Approve) 🚀
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* ── ACTIVE CONNECTIONS SECTION ── */}
      <div className="space-y-4">
        <h3 className="text-lg font-black text-white flex items-center gap-2">
          <FiServer className="text-indigo-400" /> اتصالات الأنظمة المؤسسية المعتمدة (Active Customer Connections)
        </h3>

        {connections.length === 0 ? (
          <div className="p-12 text-center text-slate-500 bg-slate-900/40 rounded-3xl border border-slate-800 space-y-3">
            <FiLink className="text-4xl text-slate-600 mx-auto" />
            <p className="text-sm">لا توجد اتصالات نشطة حالياً. اضغط &ldquo;ربط نظام مؤسسي جديد&rdquo; لإضافة اتصال مصرح.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {connections.map((conn) => (
              <Card key={conn.connection_id} className={`bg-slate-900 border text-slate-100 rounded-3xl overflow-hidden shadow-xl ${
                conn.connection_status === 'ACTIVE' ? 'border-indigo-500/30' : 'border-red-500/30 bg-red-950/10'
              }`}>
                <CardHeader className="bg-slate-950/80 border-b border-slate-800 p-5">
                  <div className="flex justify-between items-start gap-2">
                    <div className="space-y-1">
                      <span className="text-[10px] font-mono text-indigo-400">{conn.connection_id}</span>
                      <CardTitle className="text-base font-black text-white">{conn.connection_name}</CardTitle>
                      <CardDescription className="text-xs text-slate-400 flex items-center gap-2">
                        <Badge variant="outline" className="border-slate-700 text-slate-300 text-[10px]">
                          {conn.system_type}
                        </Badge>
                        <span className="font-mono text-[11px] text-slate-500">{conn.endpoint_url}</span>
                      </CardDescription>
                    </div>
                    <Badge className={`text-[10px] ${
                      conn.connection_status === 'ACTIVE'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        : 'bg-red-500/20 text-red-300 border-red-500/30'
                    }`}>
                      {conn.connection_status === 'ACTIVE' ? '✔ نشط ومصرح' : '⛔ ملغى (REVOKED)'}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-5 space-y-3">
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-slate-400">نطاق الكيانات المسموحة (Allowed Entities Scope):</span>
                    <div className="flex flex-wrap gap-1.5">
                      {conn.allowed_entity_scopes.map((entity: string, idx: number) => (
                        <Badge key={idx} className="bg-indigo-500/10 text-indigo-300 border-indigo-500/20 font-mono text-[10px]">
                          {entity}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 p-3 bg-slate-950 rounded-2xl border border-slate-800 text-[11px]">
                    <div>
                      <span className="text-slate-500 block">المصرح المباشر:</span>
                      <span className="font-bold text-slate-200">{conn.authorized_by_owner_id}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">تاريخ الانتهاء:</span>
                      <span className="font-bold text-slate-200">{conn.authorization_expires_at.split('T')[0]}</span>
                    </div>
                  </div>

                  {conn.connection_status === 'REVOKED' && (
                    <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-2xl text-[11px] space-y-1">
                      <span className="font-bold text-red-400 flex items-center gap-1">
                        <FiAlertTriangle /> تم سحب الاتصال بواسطة ({conn.revoked_by}):
                      </span>
                      <p className="text-slate-300">{conn.revocation_reason}</p>
                    </div>
                  )}
                </CardContent>
                <CardFooter className="bg-slate-950 border-t border-slate-800 p-4 flex justify-between items-center flex-wrap gap-2">
                  <span className="text-[10px] text-slate-500 font-mono">Ref: {conn.connector_id}</span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      onClick={() => handleStartEdit(conn)}
                      variant="outline"
                      className="border-indigo-500/40 text-indigo-300 hover:bg-indigo-950 text-xs py-1 px-3 rounded-xl font-bold gap-1"
                    >
                      <FiEdit3 /> تعديل
                    </Button>
                    {conn.connection_status === 'ACTIVE' && (
                      <Button
                        onClick={() => {
                          setSelectedConnection(conn);
                          setShowRevokeModal(true);
                        }}
                        className="bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-500/30 text-xs py-1 px-3 rounded-xl font-bold gap-1"
                      >
                        <FiAlertTriangle /> سحب التفويض
                      </Button>
                    )}
                    <Button
                      onClick={() => {
                        setSelectedConnection(conn);
                        setShowDeleteModal(true);
                      }}
                      variant="outline"
                      className="border-red-500/40 text-red-400 hover:bg-red-950 text-xs py-1 px-3 rounded-xl font-bold gap-1"
                    >
                      <FiTrash2 /> حذف
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* ── REGISTERED CONNECTORS MARKETPLACE PREVIEW ── */}
      <div className="space-y-4 pt-6 border-t border-slate-800">
        <h3 className="text-lg font-black text-white flex items-center gap-2">
          <FiActivity className="text-indigo-400" /> الموصلات المعيارية المصادق عليها من المطورين (Certified Connector Registry)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {connectors.map((c) => (
            <div key={c.connector_id} className="p-4 bg-slate-900 rounded-2xl border border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between items-start">
                <span className="font-bold text-white text-sm">{c.connector_name}</span>
                <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[9px]">
                  ✔ مصادق عليه {c.version}
                </Badge>
              </div>
              <p className="text-slate-400 text-[11px]">تطوير: {c.developer_name}</p>
              <div className="flex flex-wrap gap-1 pt-1">
                {c.supported_entities.map((e: string, idx: number) => (
                  <Badge key={idx} variant="outline" className="border-slate-800 text-slate-400 text-[9px]">
                    {e}
                  </Badge>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── MODAL: CREATE CONNECTION ── */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 sm:p-6 overflow-hidden" dir="rtl">
          <Card className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-slate-900 border-slate-800 text-slate-100 shadow-2xl overflow-hidden rounded-3xl my-auto">
            <CardHeader className="bg-slate-950 border-b border-slate-800 p-5 shrink-0">
              <CardTitle className="text-lg font-black text-white flex items-center gap-2">
                <FiPlus className="text-indigo-400" /> ربط نظام مؤسسي وتفويض الاتصال
              </CardTitle>
              <CardDescription className="text-xs text-slate-400 mt-1">
                اختر الموصل المعتمد وحدد عنوان الخادم والكيانات المصرح لها بالنطاق التجاري.
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleCreateConnection} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <CardContent className="flex-1 overflow-y-auto p-6 space-y-4 font-sans min-h-0">
                {/* Integration Method Selection */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">نمط وسيلة التكامل (Integration Method):</label>
                  <select
                    value={integrationMethod}
                    onChange={(e) => setIntegrationMethod(e.target.value as any)}
                    className="w-full bg-slate-950 border border-purple-500/40 rounded-xl p-2.5 text-xs text-purple-300 font-bold"
                  >
                    <option value="ERP">🟦 Business API / ERP (Odoo / SAP / Oracle / Workday OData & REST)</option>
                    <option value="DATABASE">🟩 Database Integration (Read-Only Views / Read-Only DSN)</option>
                    <option value="PRIVATE_AGENT">🟪 Private Network Agent (On-Premise Outbound mTLS)</option>
                    <option value="FILE_EVENT">🟨 File / SFTP / Webhook Events</option>
                    <option value="CUSTOM">⚙️ Custom Connector / API Endpoint</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">الموصل المعتمد (Certified Connector):</label>
                  <select
                    value={selectedConnectorId}
                    onChange={(e) => handleConnectorChange(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100 font-bold"
                    required
                  >
                    <option value="">اختر الموصل المسجل...</option>
                    {connectors.map(c => (
                      <option key={c.connector_id} value={c.connector_id}>
                        {c.system_type === 'ODOO' ? '🟣 ' : ''}{c.connector_name} ({c.system_type} - {c.version})
                      </option>
                    ))}
                  </select>
                  {selectedConnectorId && (() => {
                    const sel = connectors.find(c => c.connector_id === selectedConnectorId);
                    return sel ? (
                      <p className="text-[10px] text-slate-500 font-mono pt-0.5">
                        النوع: <span className="text-indigo-400 font-bold">{sel.system_type}</span>
                        {' '}· المطور: <span className="text-slate-400">{sel.developer_name}</span>
                      </p>
                    ) : null;
                  })()}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">اسم الاتصال التشغيلي للمؤسسة:</label>
                  <Input
                    value={connectionName}
                    onChange={(e) => setConnectionName(e.target.value)}
                    placeholder="مثال: خادم SAP HR - المستشفى الرئيسي"
                    className="bg-slate-950 border-slate-800 text-xs"
                    required
                  />
                </div>

                {/* Schema-Driven Odoo Specific Configuration */}
                {(() => {
                  const selectedConnector = connectors.find(c => c.connector_id === selectedConnectorId);
                  const isOdoo = selectedConnector?.system_type === 'ODOO';
                  if (!isOdoo) return null;
                  return (
                    <div className="p-4 bg-purple-950/20 border border-purple-500/30 rounded-2xl space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-black text-purple-300 flex items-center gap-1.5">
                          ⚡ إعدادات مصادقة Odoo (JSON-RPC Protocol)
                        </span>
                        <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/30 text-[9px] font-mono">
                          JSON-RPC v2.0
                        </Badge>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                        <div>
                          <label className="text-[11px] font-bold text-slate-300 block mb-1">اسم قاعدة البيانات (DB Name):</label>
                          <Input
                            value={odooDbName}
                            onChange={(e) => setOdooDbName(e.target.value)}
                            placeholder="odoo_production"
                            className="bg-slate-950 border-slate-800 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-slate-300 block mb-1">اسم المستخدم / البريد (User/Email):</label>
                          <Input
                            value={odooUsername}
                            onChange={(e) => setOdooUsername(e.target.value)}
                            placeholder="admin@company.com"
                            className="bg-slate-950 border-slate-800 text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-300 block mb-1">مفتاح API أو كلمة المرور (API Key / Password):</label>
                        <div className="flex gap-2">
                          <Input
                            type="password"
                            value={odooApiKey}
                            onChange={(e) => setOdooApiKey(e.target.value)}
                            placeholder="••••••••••••••••"
                            className="bg-slate-950 border-slate-800 text-xs font-mono flex-1"
                          />
                          <Button
                            type="button"
                            onClick={handleTestOdooConnection}
                            disabled={testingOdoo}
                            className="bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs px-3 rounded-xl whitespace-nowrap shadow-lg"
                          >
                            {testingOdoo ? 'جاري الفحص...' : '⚡ فحص Odoo JSON-RPC'}
                          </Button>
                        </div>
                        <p className="text-[10px] text-purple-300/80 mt-1">
                          🔒 الأسرار مشفرة (Write-Only). لن تُعرض كلمة المرور أو المفتاح لاحقاً لحماية بيانات المؤسسة.
                        </p>
                      </div>
                    </div>
                  );
                })()}

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">
                    {integrationMethod === 'ERP' && 'عنوان نقطة نهاية الـ API / Service Endpoint:'}
                    {integrationMethod === 'DATABASE' && 'سلسلة الاتصال القراءة فقط أو عنوان الخادم (Read-Only DSN / Host):'}
                    {integrationMethod === 'PRIVATE_AGENT' && 'معرف الوكيل الداخلي المعزول (Internal Agent ID):'}
                    {integrationMethod === 'FILE_EVENT' && 'عنوان خادم SFTP / Webhook URL:'}
                    {integrationMethod === 'CUSTOM' && 'عنوان نقطة الربط (Endpoint URL):'}
                  </label>
                  <div className="flex gap-2">
                    <Input
                      value={endpointUrl}
                      onChange={(e) => setEndpointUrl(e.target.value)}
                      placeholder={
                        integrationMethod === 'PRIVATE_AGENT' ? 'agent-acme-onprem-01' :
                        integrationMethod === 'DATABASE' ? 'postgresql://user:password@host:5432/dbname?sslmode=require' :
                        'https://sap-prd.customer-domain.sa/sap/bc/srt/rfc/sap/'
                      }
                      className="bg-slate-950 border-slate-800 text-xs font-mono flex-1"
                      required
                    />
                    <Button
                      type="button"
                      onClick={() => handleTestDsnConnection()}
                      disabled={testingDsn}
                      className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 text-xs font-bold px-3 py-1.5 rounded-xl whitespace-nowrap gap-1"
                    >
                      {testingDsn ? 'جاري الفحص...' : '🔌 اختبار الاتصال واكتشاف الجداول'}
                    </Button>
                  </div>
                  {integrationMethod === 'DATABASE' && (
                    <div className="pt-1 flex justify-between items-center text-[10px]">
                      <button
                        type="button"
                        onClick={() => {
                          setEndpointUrl(MANAGED_NEON_PRESET_REF);
                          toast.success('تم اختيار اتصال Neon المدار من الخادم! اضغط الآن "اختبار الاتصال" 🟢');
                        }}
                        className="text-emerald-400 hover:text-emerald-300 font-bold underline flex items-center gap-1"
                      >
                        ✨ استخدام اتصال Neon المدار بالخادم (بدون كشف DSN في المتصفح)
                      </button>
                    </div>
                  )}
                </div>

                {/* Live Test Result Output Banner */}
                {renderDiscoveredTablesBanner(() => setEndpointUrl(MANAGED_NEON_PRESET_REF))}

                {/* Access Mode Selector */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">سلطة وصلاحية العمليات (Connection Access Mode):</label>
                  <select
                    value={accessMode}
                    onChange={(e) => setAccessMode(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100 font-bold"
                  >
                    <option value="READ_ONLY">🔒 READ_ONLY (استعلام وقراءة فقط - حماية دستورية موصى بها)</option>
                    <option value="READ_WRITE">✍️ READ_WRITE (قراءة وتعديل - يتطلب موافقة مالك البيانات)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">نطاق الكيانات المسموحة (مفصولة بفاصلة):</label>
                  <Input
                    value={entityScopes}
                    onChange={(e) => setEntityScopes(e.target.value)}
                    placeholder="purchase_orders, suppliers, delivery_logs"
                    className="bg-slate-950 border-slate-800 text-xs font-mono"
                    required
                  />
                  <p className="text-[10px] text-slate-500">
                    💡 يتم التحديث تلقائياً عند اختبار الاتصال أو اختيار الموصل — يمكن التعديل يدوياً
                  </p>
                </div>
              </CardContent>
              <CardFooter className="bg-slate-950/90 backdrop-blur-md border-t border-slate-800 p-4 flex justify-between shrink-0">
                <Button type="button" variant="outline" onClick={() => setShowAddModal(false)} className="border-slate-700 text-slate-300">إلغاء</Button>
                <Button type="submit" className="bg-indigo-600 hover:bg-indigo-500 font-bold px-6">حفظ وتفويض الاتصال 🚀</Button>
              </CardFooter>
            </form>
          </Card>
        </div>
      )}

      {/* ── MODAL: REVOKE CONNECTION ── */}
      {showRevokeModal && selectedConnection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4" dir="rtl">
          <Card className="w-full max-w-lg bg-slate-900 border-slate-800 text-slate-100 shadow-2xl overflow-hidden rounded-3xl">
            <CardHeader className="bg-slate-950 border-b border-slate-800 p-6">
              <CardTitle className="text-lg font-black text-red-400 flex items-center gap-2">
                <FiAlertTriangle /> سحب تفويض اتصال النظام فورياً
              </CardTitle>
              <CardDescription className="text-xs text-slate-400 mt-1">
                سحب الاتصال: <strong>{selectedConnection.connection_name}</strong> يقطع أي استعلام أو وصول من الـ Agents فوراً.
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleRevokeConnection}>
              <CardContent className="p-6 space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">سبب سحب الصلاحية والتفويض (Audit Log Reason):</label>
                  <textarea
                    rows={3}
                    value={revocationReason}
                    onChange={(e) => setRevocationReason(e.target.value)}
                    placeholder="اكتب سبب سحب الوصول الإداري لمراجعة المخاطر..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-100 focus:outline-none focus:border-red-500"
                    required
                  />
                </div>
              </CardContent>
              <CardFooter className="bg-slate-950/80 border-t border-slate-800 p-4 flex justify-between">
                <Button type="button" variant="outline" onClick={() => setShowRevokeModal(false)} className="border-slate-700 text-slate-300">إلغاء</Button>
                <Button type="submit" className="bg-red-600 hover:bg-red-500 font-bold px-6">تأكيد سحب التفويض فورياً ⚡</Button>
              </CardFooter>
            </form>
          </Card>
        </div>
      )}
      {/* ── MODAL: EDIT CONNECTION ── */}
      {showEditModal && editingConnection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 sm:p-6 overflow-hidden" dir="rtl">
          <Card className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-slate-900 border-slate-800 text-slate-100 shadow-2xl overflow-hidden rounded-3xl my-auto">
            <CardHeader className="bg-slate-950 border-b border-slate-800 p-5 shrink-0">
              <CardTitle className="text-lg font-black text-indigo-400 flex items-center gap-2">
                <FiEdit3 /> تعديل بيانات الاتصال والمزامنة
              </CardTitle>
              <CardDescription className="text-xs text-slate-400 mt-1">
                تعديل اسم الاتصال، سلسلة الربط، نطاق الكيانات المسموحة وسلطة الوصول لـ <strong>{editingConnection.connection_name}</strong>.
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleSaveEdit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <CardContent className="flex-1 overflow-y-auto p-6 space-y-4 font-sans min-h-0">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">اسم الاتصال التشغيلي للمؤسسة:</label>
                  <Input
                    value={editConnectionName}
                    onChange={(e) => setEditConnectionName(e.target.value)}
                    className="bg-slate-950 border-slate-800 text-xs"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">سلسلة الاتصال أو عنوان نهاية الخدمة (DSN / Endpoint URL):</label>
                  <div className="flex gap-2">
                    <Input
                      value={editEndpointUrl}
                      onChange={(e) => setEditEndpointUrl(e.target.value)}
                      className="bg-slate-950 border-slate-800 text-xs font-mono flex-1"
                      required
                    />
                    <Button
                      type="button"
                      onClick={() => handleTestDsnConnection(editEndpointUrl)}
                      disabled={testingDsn}
                      className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 border border-emerald-500/40 text-xs font-bold px-3 rounded-xl whitespace-nowrap"
                    >
                      {testingDsn ? 'جاري الفحص...' : '🔌 فحص حي واكتشاف الجداول'}
                    </Button>
                  </div>
                </div>

                {/* Live Test Result Output Banner in Edit Modal */}
                {renderDiscoveredTablesBanner(() => setEditEndpointUrl(MANAGED_NEON_PRESET_REF))}

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">سلطة وصلاحية العمليات (Connection Access Mode):</label>
                  <select
                    value={editAccessMode}
                    onChange={(e) => setEditAccessMode(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100 font-bold"
                  >
                    <option value="READ_ONLY">🔒 READ_ONLY (استعلام وقراءة فقط - حماية دستورية موصى بها)</option>
                    <option value="READ_WRITE">✍️ READ_WRITE (قراءة وتعديل - يتطلب موافقة مالك البيانات)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">نطاق الكيانات المسموحة (مفصولة بفاصلة):</label>
                  <Input
                    value={editEntityScopes}
                    onChange={(e) => setEditEntityScopes(e.target.value)}
                    placeholder="purchase_orders, suppliers, delivery_logs"
                    className="bg-slate-950 border-slate-800 text-xs font-mono"
                    required
                  />
                </div>
              </CardContent>
              <CardFooter className="bg-slate-950/90 backdrop-blur-md border-t border-slate-800 p-4 flex justify-between shrink-0">
                <Button type="button" variant="outline" onClick={() => setShowEditModal(false)} className="border-slate-700 text-slate-300">إلغاء</Button>
                <Button type="submit" className="bg-indigo-600 hover:bg-indigo-500 font-bold px-6">حفظ التعديلات والمزامنة 🚀</Button>
              </CardFooter>
            </form>
          </Card>
        </div>
      )}

      {/* ── MODAL: DELETE CONNECTION CONFIRMATION ── */}
      {showDeleteModal && selectedConnection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4" dir="rtl">
          <Card className="w-full max-w-md bg-slate-900 border-red-500/40 text-slate-100 shadow-2xl overflow-hidden rounded-3xl">
            <CardHeader className="bg-red-950/30 border-b border-red-500/30 p-6">
              <CardTitle className="text-lg font-black text-red-400 flex items-center gap-2">
                <FiTrash2 /> تأكيد حذف بطاقة الاتصال نهائياً
              </CardTitle>
              <CardDescription className="text-xs text-slate-300 mt-1">
                هل أنت تأكد من إزالة ملف الاتصال <strong>({selectedConnection.connection_name})</strong> بالكامل من المنظومة وسجل قواعد البيانات؟
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-2 text-xs">
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-[11px] font-mono text-slate-400">
                <div>المعرف: <span className="text-indigo-300">{selectedConnection.connection_id}</span></div>
                <div>الخادم: <span className="text-slate-200">{selectedConnection.endpoint_url}</span></div>
              </div>
              <p className="text-[11px] text-amber-300 font-bold">
                ⚠️ سيتم إلغاء وصول أية وكلاء أو قدرات تستند على هذا الاتصال فوراً.
              </p>
            </CardContent>
            <CardFooter className="bg-slate-950 border-t border-slate-800 p-4 flex justify-between">
              <Button type="button" variant="outline" onClick={() => setShowDeleteModal(false)} className="border-slate-700 text-slate-300">إلغاء</Button>
              <Button type="button" onClick={handleConfirmDelete} className="bg-red-600 hover:bg-red-500 font-bold px-6">الحذف النهائي 🗑️</Button>
            </CardFooter>
          </Card>
        </div>
      )}
    </div>
  );
};

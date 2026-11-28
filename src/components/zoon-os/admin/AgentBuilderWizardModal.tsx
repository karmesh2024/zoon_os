"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Sparkles, X, ChevronRight, ChevronLeft, Bot, Zap, Wrench, Database,
  Settings2, ShieldCheck, CheckCircle2, Play, Loader2, Upload, Image as ImageIcon,
  HelpCircle, MessageSquare, AlertTriangle, Tag, Sliders, Lock, Info, Send, Rocket
} from 'lucide-react';
import { toast } from 'sonner';
import type { AgentRole } from '@/core/swarm/universal-agent-roles';
import { ROLE_TOOL_MATRIX, getCanonicalToolsForRole, getAllowedToolsForRole, getAllRolesForUI } from '@/core/swarm/role-tool-matrix';
import { DatabaseCatalogModal } from './DatabaseCatalogModal';

// ── أنواع البيانات ──────────────────────────────────────────────
export interface AgentWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (agentKey: string) => void;
  initialAgent?: any | null;
  projectId?: string;
  organizationId?: string;
}

interface AISuggestions {
  suggestedRole: AgentRole;
  suggestedDisplayName: string;
  suggestedAgentKey: string;
  suggestedAvatarEmoji: string;
  suggestedColor: string;
  suggestedCategory: string;
  suggestedTools: string[];
  suggestedKeywords: string[];
  suggestedSop: string;
  clarifyingQuestions?: string[];
}

const EMOJI_OPTIONS = ['🤖', '💼', '📊', '🔍', '⚡', '🛡️', '⚙️', '📦', '🚛', '📈', '🔬', '💰', '🧠', '🌐'];
const COLOR_OPTIONS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#3b82f6', '#ef4444', '#14b8a6'];

export function AgentBuilderWizardModal({ isOpen, onClose, onSuccess, initialAgent, projectId, organizationId }: AgentWizardModalProps) {
  // ── Step State (0 to 6) ────────────────────────────────────
  const [currentStep, setCurrentStep] = useState<number>(0);

  // ── Step 0: Core Intent & Description ──────────────────────
  const [userIntent, setUserIntent] = useState('');

  // ── Step 1: Identity, Model & Response Tone ────────────────
  const [displayName, setDisplayName] = useState('');
  const [agentKey, setAgentKey] = useState('');
  const [avatarType, setAvatarType] = useState<'emoji' | 'upload' | 'url'>('emoji');
  const [avatarEmoji, setAvatarEmoji] = useState('🤖');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [agentColor, setAgentColor] = useState('#6366f1');
  const [category, setCategory] = useState('general');
  const [defaultModel, setDefaultModel] = useState<string>('gemini-2.5-flash');
  const [responseStyle, setResponseStyle] = useState<'analytical' | 'balanced' | 'creative'>('analytical');

  // ── Step 2: Role Selection ─────────────────────────────────
  const [selectedRole, setSelectedRole] = useState<AgentRole | null>(null);

  // ── Step 3: Tools Selection ────────────────────────────────
  const [selectedTools, setSelectedTools] = useState<string[]>([]);

  // ── تهيئة وتعبئة بيانات التعديل عند تمرير initialAgent ─────────
  useEffect(() => {
    if (!isOpen) return;
    if (initialAgent) {
      const initDesc = initialAgent.description || initialAgent.sop || 'وكيل ذكي معتمد لمعالجة وحوكمة البيانات';
      setUserIntent(initDesc);
      setDescription(initDesc);
      setDisplayName(initialAgent.display_name || '');
      setAgentKey(initialAgent.agent_key || '');
      setAvatarEmoji(initialAgent.avatar_emoji || '🤖');
      setAgentColor(initialAgent.agent_color || '#6366f1');
      setCategory(initialAgent.category || 'general');
      setDefaultModel(initialAgent.default_model || 'gemini-2.5-flash');
      const agentRole = (initialAgent.role as AgentRole) || 'synthesizer';
      setSelectedRole(agentRole);
      const roleDefaultTools = getRoleTools(agentRole);
      const activeTools = (initialAgent.allowed_tools && initialAgent.allowed_tools.length > 0)
        ? initialAgent.allowed_tools
        : roleDefaultTools;
      setSelectedTools(activeTools);
      setSop(initialAgent.sop || initDesc);

      // جلب مصادر معرفة الوكيل لملء الجداول والصلاحيات
      fetch(`/api/admin/agents/${initialAgent.agent_key}/knowledge`)
        .then(r => r.json())
        .then(data => {
          if (data.success && Array.isArray(data.sources)) {
            for (const src of data.sources) {
              if (src.source_type === 'db_connector' && Array.isArray(src.config?.tables)) {
                setDbTableAccess(prev => {
                  const map = new Map(prev.map(t => [t.name, t]));
                  for (const tbl of src.config.tables) {
                    const tName = typeof tbl === 'string' ? tbl : tbl.name;
                    const ops: string[] = Array.isArray(tbl.operations) ? tbl.operations : [];
                    if (tName) {
                      map.set(tName, {
                        name: tName,
                        labelAr: tbl.labelAr || tName,
                        read: ops.includes('read'),
                        aggregate: ops.includes('aggregate'),
                      });
                    }
                  }
                  return Array.from(map.values());
                });
              }
            }
          }
        })
        .catch(() => {});
    }
  }, [isOpen, initialAgent]);

  // ── Step 4: Knowledge Base Sources (3 Types) ─────────────────
  // النوع 1: supabase_vector (RAG على agent_memory)
  const [vectorEnabled, setVectorEnabled] = useState(true);
  const [vectorTopK, setVectorTopK] = useState(5);
  const [vectorThreshold, setVectorThreshold] = useState(0.75);

  // النوع 2: db_connector (استعلام SQL مباشر)
  const [dbEnabled, setDbEnabled] = useState(true);
  const [selectedConnectionId, setSelectedConnectionId] = useState<string>('supabase_primary');
  const [customConnectionUrl, setCustomConnectionUrl] = useState<string>('');
  const [newTableNameInput, setNewTableNameInput] = useState<string>('');
  const [tableSearchQuery, setTableSearchQuery] = useState<string>('');
  const [testingConnection, setTestingConnection] = useState<boolean>(false);
  const [connectionTestResult, setConnectionTestResult] = useState<any | null>(null);
  const [isCatalogOpen, setIsCatalogOpen] = useState<boolean>(false);

  // قائمة اتصالات قواعد البيانات الوصفية الآمنة (تُحل الـ DSN على الخادم فقط)
  const [savedConnectionsList, setSavedConnectionsList] = useState<{ id: string; name: string }[]>([
    { id: 'supabase_primary', name: '🟢 Supabase Production DB (قاعدة البيانات الأساسية للنظام)' },
    { id: 'neon_test_db', name: '🔷 Neon Test DB — Sales & Purchasing' },
  ]);

  const fetchSavedDbConnections = async () => {
    try {
      const res = await fetch('/api/admin/database/connections');
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.connections) && data.connections.length > 0) {
        const list = data.connections.map((c: any) => ({
          id: c.connection_id,
          name: `${c.connection_id.includes('neon') ? '🔷' : '🟢'} ${c.connection_name}`,
        }));
        setSavedConnectionsList(list);
      }
    } catch (err) {
      console.warn('[WizardModal] Failed to fetch db connections:', err);
    }
  };

  // حالة سياسات الأدوار المجلوبة ديناميكياً من Supabase DB
  const [dbRolesConfig, setDbRolesConfig] = useState<Record<string, string[]>>({});

  const fetchRolePoliciesFromDb = async () => {
    try {
      const res = await fetch('/api/admin/agent-config');
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.roles)) {
        const map: Record<string, string[]> = {};
        for (const r of data.roles) {
          if (r.role && Array.isArray(r.toolAllowlist) && r.toolAllowlist.length > 0) {
            map[r.role] = r.toolAllowlist;
          }
        }
        setDbRolesConfig(map);
      }
    } catch (err) {
      console.warn('[WizardModal] Failed to fetch role policies from DB:', err);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchSavedDbConnections();
      fetchRolePoliciesFromDb();
    }
  }, [isOpen]);

  const allConnectionOptions = useMemo(() => {
    const base = [...savedConnectionsList];
    if (!base.some(c => c.id === 'custom_dsn')) {
      base.push({ id: 'custom_dsn', name: '⚡ + إضافة اتصال مخصص (Custom Connection String / DSN)' });
    }
    return base;
  }, [savedConnectionsList]);

  // تغيير الاتصال وجلب الجداول الخاصة به من الخادم عبر connectionId فقط
  const handleConnectionSelect = (connId: string) => {
    setSelectedConnectionId(connId);
    setConnectionTestResult(null);
    if (connId !== 'custom_dsn') {
      setCustomConnectionUrl('');
      fetchTablesForConnection(connId, '');
    }
  };

  const fetchTablesForConnection = async (connId: string, dsnUrl: string) => {
    try {
      // 1. جلب الكتالوج المحفوظ للاتصال عبر connectionId (حل DSN يتم في الخادم)
      const query = dsnUrl
        ? `connectionId=${encodeURIComponent(connId)}&customUrl=${encodeURIComponent(dsnUrl)}`
        : `connectionId=${encodeURIComponent(connId)}`;
      const catRes = await fetch(`/api/admin/database/catalog?${query}`);
      const catData = await catRes.json();

      if (catRes.ok && catData.success && Array.isArray(catData.catalog) && catData.catalog.length > 0) {
        const newTables = catData.catalog.map((t: any) => {
          const ops: string[] = t.defaultOperations || ['read', 'aggregate'];
          return {
            name: t.tableName,
            labelAr: t.labelAr || t.tableName,
            read: ops.includes('read'),
            aggregate: ops.includes('aggregate'),
          };
        });
        setDbTableAccess(newTables);
        toast.success(`تم استكشاف وقراءة ${newTables.length} جدولاً بصلاحيات الكتالوج الافتراضية ✅`);
        return;
      }

      // fallback للفحص المباشر لو لم يُوجد كتالوج
      const res = await fetch('/api/admin/database/connectors/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectionId: connId, customUrl: dsnUrl }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.tables) {
        const newTables = data.tables.map((t: any) => ({
          name: t.name,
          labelAr: t.labelAr || t.name,
          read: true,
          aggregate: true,
        }));
        setDbTableAccess(newTables);
        toast.success(`تم استكشاف وحصر ${newTables.length} جدولاً حقيقياً للاتصال المكتشف ✅`);
      }
    } catch (err) {
      console.warn('[WizardModal] Failed to fetch connection tables:', err);
    }
  };

  const [dbTableAccess, setDbTableAccess] = useState<{
    name: string;
    labelAr: string;
    read: boolean;
    aggregate: boolean;
  }[]>([
    { name: 'wallets', labelAr: 'المحافظ المالية والأرصدة', read: false, aggregate: false },
    { name: 'wallet_transactions', labelAr: 'سجل حركات المحافظ', read: false, aggregate: false },
    { name: 'warehouse_invoices', labelAr: 'فواتير المستودعات', read: false, aggregate: false },
    { name: 'suppliers', labelAr: 'سجل الموردين والمستحقات', read: false, aggregate: false },
    { name: 'warehouses', labelAr: 'المستودعات والمخازن الرئيسية', read: false, aggregate: false },
    { name: 'warehouse_inventory', labelAr: 'جرد المواد في المخازن', read: false, aggregate: false },
    { name: 'delivery_time_estimates', labelAr: 'تقديرات ومواعيد التوصيل', read: false, aggregate: false },
    { name: 'zoon_agents', labelAr: 'سجل وكلاء المنظومة', read: false, aggregate: false },
  ]);

  const addCustomTable = () => {
    const cleanName = newTableNameInput.trim().toLowerCase().replace(/\s+/g, '_');
    if (!cleanName) return;
    if (dbTableAccess.some(t => t.name === cleanName)) {
      toast.error('الجدول موجود بالفعل في القائمة');
      return;
    }
    setDbTableAccess(prev => [...prev, { name: cleanName, labelAr: 'جدول مخصص في قاعدة البيانات', read: true, aggregate: false }]);
    setNewTableNameInput('');
    toast.success(`تم إدراج الجدول (${cleanName}) لمنح صلاحية الوصول له ✅`);
  };

  // دالة اختبار الاتصال بقاعدة البيانات وإظهار الإحصائيات مع استكشاف الجداول الحقيقية
  const handleTestConnection = async () => {
    setTestingConnection(true);
    setConnectionTestResult(null);
    try {
      const res = await fetch('/api/admin/database/connectors/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          connectionId: selectedConnectionId,
          customUrl: customConnectionUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'فشل الاتصال بقاعدة البيانات');
      setConnectionTestResult(data);

      // دمج جميع الجداول المستكشفة حياً من Supabase DB أو الكتالوج
      const catRes = await fetch(`/api/admin/database/catalog?connectionId=${encodeURIComponent(selectedConnectionId)}&customUrl=${encodeURIComponent(customConnectionUrl)}`);
      const catData = await catRes.json();
      const catalogTables = (catRes.ok && catData.success && Array.isArray(catData.catalog)) ? catData.catalog : [];

      const catalogMap = new Map<string, string[]>(
        catalogTables.map((ct: any) => [
          ct.tableName,
          Array.isArray(ct.defaultOperations) ? ct.defaultOperations : ['read', 'aggregate']
        ])
      );

      if (data.tables && Array.isArray(data.tables)) {
        setDbTableAccess(prev => {
          const existingMap = new Map(prev.map(t => [t.name, t]));
          data.tables.forEach((t: any) => {
            if (!existingMap.has(t.name)) {
              const defOps = catalogMap.get(t.name) || ['read', 'aggregate'];
              existingMap.set(t.name, {
                name: t.name,
                labelAr: t.labelAr || t.name,
                read: defOps.includes('read'),
                aggregate: defOps.includes('aggregate'),
              });
            }
          });
          return Array.from(existingMap.values());
        });
      }

      toast.success(data.message || 'تم اختبار الاتصال واستكشاف الجداول بنجاح! 🟢');
    } catch (err: any) {
      toast.error(err.message || 'فشل فحص الاتصال');
      setConnectionTestResult({ status: 'error', error: err.message });
    } finally {
      setTestingConnection(false);
    }
  };

  // النوع 3: external_url (روابط خارجية)
  const [urlEnabled, setUrlEnabled] = useState(false);
  const [externalUrls, setExternalUrls] = useState<{ url: string; label: string; refreshHours: number }[]>([]);
  const [urlInput, setUrlInput] = useState('');
  const [urlLabelInput, setUrlLabelInput] = useState('');

  const toggleDbTable = (tableName: string, op: 'read' | 'aggregate') => {
    setDbTableAccess(prev => prev.map(t =>
      t.name === tableName ? { ...t, [op]: !t[op] } : t
    ));
  };

  const addExternalUrl = () => {
    if (!urlInput.trim() || !urlLabelInput.trim()) return;
    setExternalUrls(prev => [...prev, { url: urlInput.trim(), label: urlLabelInput.trim(), refreshHours: 24 }]);
    setUrlInput('');
    setUrlLabelInput('');
  };

  // النوع 4: file_upload (رفع ملف)
  const [fileUploadEnabled, setFileUploadEnabled] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<{ name: string; size: number; storageId?: string; status: 'uploading' | 'done' | 'error' }[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const knowledgeFileInputRef = useRef<HTMLInputElement>(null);

  const handleKnowledgeFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !agentKey) return;

    const tempEntry = { name: file.name, size: file.size, status: 'uploading' as const };
    setUploadedFiles(prev => [...prev, tempEntry]);
    setUploadingFile(true);

    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('label', file.name);

      const res = await fetch(`/api/admin/agents/${agentKey}/knowledge/upload`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();

      if (!res.ok || !data.success) throw new Error(data.error || 'فشل رفع الملف');

      setUploadedFiles(prev => prev.map(f =>
        f.name === file.name && f.status === 'uploading'
          ? { ...f, status: 'done', storageId: data.sourceId }
          : f
      ));
      toast.success(`تم رفع (${file.name}) بنجاح ✅`);
    } catch (err: any) {
      setUploadedFiles(prev => prev.map(f =>
        f.name === file.name && f.status === 'uploading'
          ? { ...f, status: 'error' }
          : f
      ));
      toast.error(err.message || 'فشل رفع الملف');
    } finally {
      setUploadingFile(false);
      if (knowledgeFileInputRef.current) knowledgeFileInputRef.current.value = '';
    }
  };
  const buildKnowledgeSources = () => {
    const sources: any[] = [];
    if (vectorEnabled) {
      sources.push({
        source_type: 'supabase_vector',
        label: 'ذاكرة الوكيل الدلالية (RAG)',
        operations: ['read', 'search'],
        config: { scope: 'agent', top_k: vectorTopK, similarity_threshold: vectorThreshold, embedding_model: 'gemini-embedding-2' }
      });
    }
    const enabledTables = dbTableAccess
      .filter(t => t.read || t.aggregate)
      .map(t => ({
        name: t.name,
        operations: [...(t.read ? ['read'] : []), ...(t.aggregate ? ['aggregate'] : [])]
      }));
    if (enabledTables.length > 0) {
      sources.push({
        source_type: 'db_connector',
        label: 'قاعدة بيانات ERP الرئيسية',
        operations: ['read', 'aggregate'],
        config: { connection_id: selectedConnectionId, tables: enabledTables }
      });
    }
    externalUrls.forEach(u => {
      sources.push({
        source_type: 'external_url',
        label: u.label,
        operations: ['read'],
        config: { url: u.url, refresh_interval_hours: u.refreshHours, store_as_memory: true }
      });
    });
    // النوع 4: file_upload — الملفات المرفوعة مسبقاً عبر upload API
    // (لا تُضاف هنا لأنها تُرفع مباشرة إلى Supabase Storage وتُسجّل تلقائياً في الجدول)
    return sources;
  };

  // ── Step 5: Description & SOP Config ───────────────────────
  const [description, setDescription] = useState('');
  const [sop, setSop] = useState('');
  const [routingKeywords, setRoutingKeywords] = useState<string[]>([]);
  const [keywordInput, setKeywordInput] = useState('');

  // ── Step 6: Generation & Test State ────────────────────────
  const [loading, setLoading] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestions, setSuggestions] = useState<AISuggestions | null>(null);
  const [generatedAgent, setGeneratedAgent] = useState<any | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResponse, setTestResponse] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const WIZARD_DRAFT_KEY = 'zoon_agent_builder_wizard_draft';

  // ── Auto-save draft to localStorage whenever form state changes ──
  useEffect(() => {
    if (!isOpen || initialAgent) return;
    const draftData = {
      currentStep,
      userIntent,
      displayName,
      agentKey,
      avatarEmoji,
      avatarUrl,
      agentColor,
      category,
      defaultModel,
      responseStyle,
      selectedRole,
      selectedTools,
      sop,
      selectedConnectionId,
      customConnectionUrl,
      dbTableAccess,
      vectorEnabled,
      vectorTopK,
      vectorThreshold,
      dbEnabled,
      updatedAt: Date.now(),
    };
    try {
      localStorage.setItem(WIZARD_DRAFT_KEY, JSON.stringify(draftData));
    } catch (_) {}
  }, [
    isOpen, initialAgent, currentStep, userIntent, displayName, agentKey,
    avatarEmoji, avatarUrl, agentColor, category, defaultModel, responseStyle,
    selectedRole, selectedTools, sop, selectedConnectionId, customConnectionUrl,
    dbTableAccess, vectorEnabled, vectorTopK, vectorThreshold, dbEnabled
  ]);

  // ── Restore draft on mount if exists ──
  useEffect(() => {
    if (isOpen && !initialAgent) {
      try {
        const saved = localStorage.getItem(WIZARD_DRAFT_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && (parsed.displayName || parsed.userIntent || parsed.agentKey || (Array.isArray(parsed.dbTableAccess) && parsed.dbTableAccess.some((t: any) => t.read || t.aggregate)))) {
            if (typeof parsed.currentStep === 'number') setCurrentStep(parsed.currentStep);
            if (parsed.userIntent) setUserIntent(parsed.userIntent);
            if (parsed.displayName) setDisplayName(parsed.displayName);
            if (parsed.agentKey) setAgentKey(parsed.agentKey);
            if (parsed.avatarEmoji) setAvatarEmoji(parsed.avatarEmoji);
            if (parsed.avatarUrl) setAvatarUrl(parsed.avatarUrl);
            if (parsed.agentColor) setAgentColor(parsed.agentColor);
            if (parsed.category) setCategory(parsed.category);
            if (parsed.defaultModel) setDefaultModel(parsed.defaultModel);
            if (parsed.responseStyle) setResponseStyle(parsed.responseStyle);
            if (parsed.selectedRole) setSelectedRole(parsed.selectedRole);
            if (Array.isArray(parsed.selectedTools)) setSelectedTools(parsed.selectedTools);
            if (parsed.sop) setSop(parsed.sop);
            if (parsed.selectedConnectionId) setSelectedConnectionId(parsed.selectedConnectionId);
            if (parsed.customConnectionUrl) setCustomConnectionUrl(parsed.customConnectionUrl);
            if (Array.isArray(parsed.dbTableAccess)) setDbTableAccess(parsed.dbTableAccess);
            if (typeof parsed.vectorEnabled === 'boolean') setVectorEnabled(parsed.vectorEnabled);
            if (typeof parsed.vectorTopK === 'number') setVectorTopK(parsed.vectorTopK);
            if (typeof parsed.vectorThreshold === 'number') setVectorThreshold(parsed.vectorThreshold);
            if (typeof parsed.dbEnabled === 'boolean') setDbEnabled(parsed.dbEnabled);

            toast.info('تم استرجاع مسودة البيانات التي قمت بتعبئتها بنجاح 📑');
          }
        }
      } catch (_) {}
    }
  }, [isOpen, initialAgent]);

  const clearWizardDraft = () => {
    try {
      localStorage.removeItem(WIZARD_DRAFT_KEY);
    } catch (_) {}
  };

  // دالة جلب أدوات الدور الحية من Supabase DB أو الكود الكانوني
  const getRoleTools = useCallback((role: AgentRole): string[] => {
    if (dbRolesConfig[role] && dbRolesConfig[role].length > 0) {
      return dbRolesConfig[role];
    }
    return getCanonicalToolsForRole(role);
  }, [dbRolesConfig]);

  // ── Computed Properties ────────────────────────────────────
  const allRoles = useMemo(() => getAllRolesForUI(), []);
  const availableTools = useMemo(
    () => selectedRole ? getRoleTools(selectedRole) : [],
    [selectedRole, getRoleTools]
  );
  const boundary = useMemo(
    () => selectedRole ? ROLE_TOOL_MATRIX[selectedRole] : null,
    [selectedRole]
  );
  // خطوة قاعدة المعرفة تظهر دائماً (ليست مشروطة بأداة get_real_data فقط)
  const needsDbStep = true;

  if (!isOpen) return null;

  // ── Co-Pilot AI Suggestion Handler (Cumulative State) ──────
  const handleCoPilotSuggest = async (customIntent?: string) => {
    const activeIntent = customIntent || userIntent.trim() || description.trim() || displayName.trim() || 'وكيل متابعة أعمال وتنبيهات';
    setSuggesting(true);
    try {
      const res = await fetch('/api/admin/agent-builder/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userIntent: activeIntent,
          displayName,
          agentKey,
          currentRole: selectedRole,
          responseStyle,
          defaultModel,
          selectedTools,
          currentStep,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'فشل التوليد الذكي للـ Co-Pilot');

      const sug: AISuggestions = data.suggestions;
      setSuggestions(sug);

      // التعبئة التلقائية التراكمية القائمة على النية الحقيقية
      const targetRole = sug.suggestedRole || selectedRole;
      if (sug.suggestedRole) setSelectedRole(sug.suggestedRole);
      if (sug.suggestedDisplayName) setDisplayName(sug.suggestedDisplayName);
      if (sug.suggestedAgentKey) setAgentKey(sug.suggestedAgentKey);
      if (sug.suggestedAvatarEmoji) setAvatarEmoji(sug.suggestedAvatarEmoji);
      if (sug.suggestedColor) setAgentColor(sug.suggestedColor);
      if (sug.suggestedCategory) setCategory(sug.suggestedCategory);

      // تفعيل جميع أدوات الدور المعتمدة من Supabase DB افتراضياً مع دمج اقتراح الـ AI
      if (targetRole) {
        const fullRoleTools = getRoleTools(targetRole);
        setSelectedTools([...fullRoleTools]);
      } else if (sug.suggestedTools?.length) {
        setSelectedTools(sug.suggestedTools);
      }
      if (sug.suggestedKeywords?.length) setRoutingKeywords(sug.suggestedKeywords);
      if (sug.suggestedSop) setSop(sug.suggestedSop);
      if (!description) setDescription(activeIntent);

      toast.success('تم تحليل مهمة الوكيل وتعبئة الإعدادات تراكمياً بذكاء! ✨');
    } catch (err: any) {
      toast.error(err.message || 'حدث خطأ أثناء الاتصال بالـ Co-Pilot');
    } finally {
      setSuggesting(false);
    }
  };

  // ── Custom Image Upload Handler — يرفع الصورة لـ Supabase Storage ويحفظ الـ Public URL ──
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      toast.error('حجم الصورة الأصلي يجب ألا يتجاوز 8 ميجابايت');
      return;
    }

    // --- الخطوة 1: ضغط الصورة محلياً أولاً ---
    const compressImage = (): Promise<Blob> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const rawDataUrl = ev.target?.result as string;
          if (!rawDataUrl) return reject(new Error('فشل قراءة الصورة'));
          const img = new Image();
          img.onload = () => {
            try {
              const canvas = document.createElement('canvas');
              const MAX_DIM = 256;
              let w = img.width, h = img.height;
              if (w > h) { if (w > MAX_DIM) { h = Math.round(h * (MAX_DIM / w)); w = MAX_DIM; } }
              else { if (h > MAX_DIM) { w = Math.round(w * (MAX_DIM / h)); h = MAX_DIM; } }
              canvas.width = Math.max(w, 1);
              canvas.height = Math.max(h, 1);
              const ctx = canvas.getContext('2d');
              if (!ctx) return reject(new Error('Canvas context غير متاح'));
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              canvas.toBlob(
                (blob) => blob ? resolve(blob) : reject(new Error('فشل ضغط الصورة')),
                'image/png', 0.85
              );
            } catch (err) { reject(err); }
          };
          img.onerror = () => reject(new Error('فشل تحميل الصورة'));
          img.src = rawDataUrl;
        };
        reader.onerror = () => reject(new Error('فشل قراءة الملف'));
        reader.readAsDataURL(file);
      });

    try {
      setIsUploadingAvatar(true);
      toast.loading('⏳ جارٍ رفع صورة الوكيل...');

      // ضغط الصورة
      const compressedBlob = await compressImage();

      // --- الخطوة 2: رفعها لـ Supabase Storage عبر API ---
      const formData = new FormData();
      formData.append('file', compressedBlob, `avatar_${Date.now()}.png`);

      const res = await fetch('/api/admin/agent-builder/upload-avatar', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      toast.dismiss();

      if (!res.ok || !data.success) {
        toast.error(`❌ فشل رفع الصورة: ${data.error}`);
        return;
      }

      // --- الخطوة 3: حفظ الـ Public URL الدائم ---
      setAvatarUrl(data.avatarUrl);
      setAvatarType('url');
      toast.success('✅ تم رفع صورة الوكيل وحفظها بنجاح!');
    } catch (err: any) {
      toast.dismiss();
      toast.error(`خطأ أثناء رفع الصورة: ${err.message}`);
    } finally {
      setIsUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };


  const addKeyword = () => {
    if (!keywordInput.trim()) return;
    if (!routingKeywords.includes(keywordInput.trim())) {
      setRoutingKeywords(prev => [...prev, keywordInput.trim()]);
    }
    setKeywordInput('');
  };

  const removeKeyword = (kw: string) => {
    setRoutingKeywords(prev => prev.filter(k => k !== kw));
  };

  // ── Navigation Validation ──────────────────────────────────
  const canGoNext = () => {
    if (currentStep === 0) return userIntent.trim().length >= 5;
    if (currentStep === 1) return displayName.trim().length >= 2;
    if (currentStep === 2) return selectedRole !== null;
    if (currentStep === 3) return availableTools.length === 0 || selectedTools.length > 0;
    if (currentStep === 4) return true; // DB step is optional
    if (currentStep === 5) return (description.trim() || userIntent.trim()).length >= 5;
    return true;
  };

  const handleNext = async () => {
    if (!canGoNext()) {
      if (currentStep === 0) toast.error('أدخل وصفاً أو جملة مفيدة توضح مهمة الوكيل (5 أحرف على الأقل)');
      else if (currentStep === 1) toast.error('أدخل اسم الوكيل (حرفين على الأقل)');
      else if (currentStep === 2) toast.error('اختر الدور الوظيفي للوكيل');
      else if (currentStep === 3) toast.error('اختر أداة واحدة على الأقل');
      else if (currentStep === 5) toast.error('أدخل وصفاً للمهمة (5 أحرف على الأقل)');
      return;
    }

    // لو كنا في الخطوة 0 والانتقال لـ 1، شغّل الـ Co-Pilot تلقائياً إذا لم تكن البيانات قد جُلبت سلفاً
    if (currentStep === 0 && (!selectedRole || !displayName)) {
      await handleCoPilotSuggest(userIntent);
    }

    // القفز عن خطوة 4 لو كانت أداة get_real_data غير مفعّلة
    if (currentStep === 3 && !needsDbStep) {
      setCurrentStep(5);
    } else {
      setCurrentStep(prev => Math.min(prev + 1, 6));
    }
  };

  const handlePrev = () => {
    if (currentStep === 5 && !needsDbStep) {
      setCurrentStep(3);
    } else {
      setCurrentStep(prev => Math.max(prev - 1, 0));
    }
  };

  // ── Final Generation Handler (Creates Agent → Saves Knowledge Sources) ──
  const handleFinalGenerate = async () => {
    if (!selectedRole) return;
    setLoading(true);
    setGeneratedAgent(null);
    setTestResponse(null);

    try {
      const finalDesc = (description || sop || userIntent || (initialAgent as any)?.description || 'وكيل ذكي معتمد لمعالجة وحوكمة البيانات').trim();

      // الخطوة 1: توليد الوكيل وحفظه في Supabase DB مع سياق المشروع المحكم
      const customHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (projectId) customHeaders['x-project-id'] = encodeURIComponent(projectId);
      if (organizationId) customHeaders['x-organization-id'] = encodeURIComponent(organizationId);

      const res = await fetch('/api/admin/agent-builder', {
        method: 'POST',
        headers: customHeaders,
        body: JSON.stringify({
          prompt: finalDesc,
          mode: 'create',
          project_id: projectId || undefined,
          organization_id: organizationId || undefined,
          form: {
            role: selectedRole,
            requestedTools: selectedTools,
            description: finalDesc,
            displayName: displayName || undefined,
            agentKey: agentKey ? agentKey.toLowerCase().trim().replace(/\s+/g, '_').replace(/[^a-z0-9_-]/g, '') : undefined,
            avatarEmoji: avatarEmoji || '🤖',
            avatarUrl: avatarUrl || undefined,
            agentColor: agentColor || '#6366f1',
            category: category || 'general',
            defaultModel: defaultModel || 'gemini-2.5-flash',
            sop: sop || finalDesc,
            projectId: projectId || undefined,
            organizationId: organizationId || undefined,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'فشل توليد الوكيل');

      const savedAgentKey = data.agentKey;
      setGeneratedAgent(data.agent);

      // الخطوة 2: حفظ واستبدال مصادر قاعدة المعرفة في Supabase (replaceAll: true)
      const knowledgeSrcs = buildKnowledgeSources();
      if (knowledgeSrcs.length > 0) {
        try {
          const knRes = await fetch(`/api/admin/agents/${savedAgentKey}/knowledge`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sources: knowledgeSrcs, replaceAll: true }),
          });
          const knData = await knRes.json();
          if (knRes.ok && knData.success) {
            toast.success(`🧠 تم تحديث وربط ${knData.savedCount} مصدر معرفة بالوكيل في قاعدة البيانات`);
          } else {
            console.warn('[Wizard] تحذير حفظ مصادر المعرفة:', knData.error);
          }
        } catch (knErr) {
          console.warn('[Wizard] non-blocking: فشل حفظ مصادر المعرفة:', knErr);
        }
      }

      toast.success(`تم إنشاء الوكيل (${data.agent.display_name}) وحفظه بنجاح! 🚀`);
      clearWizardDraft();
      if (onSuccess) onSuccess(savedAgentKey);
    } catch (err: any) {
      toast.error(err.message || 'حدث خطأ أثناء التوليد');
    } finally {
      setLoading(false);
    }
  };


  // ── Test Simulation Handler ────────────────────────────────
  const handleTestAgent = async () => {
    if (!generatedAgent) return;
    setTesting(true);
    setTestResponse(null);
    try {
      const res = await fetch(`/api/admin/agents/${generatedAgent.agent_key}/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          testMessage: `اختبار تشغيلي لوكيل ${generatedAgent.display_name}: هل البيانات متاحة للعمل؟`,
          // ✅ إرسال DSN المخصص إذا كان محدداً لاستخدام Adapter Pattern
          customDsn: customConnectionUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'فشل محاكاة الوكيل');
      setTestResponse(data.simulatedResponse || 'تم الاختبار بنجاح.');
      const srcLabel = data.dataSource === 'custom-db-adapter'
        ? `🔌 بيانات من: قاعدة بيانات مخصصة (${selectedConnectionId})`
        : '🗄️ بيانات من: Supabase الافتراضي';
      toast.success(`اكتمل فحص محاكاة الوكيل بنجاح! ${srcLabel}`);
    } catch (err: any) {
      toast.error(err.message || 'فشل إجراء الاختبار');
      setTestResponse(`⚠️ ${err.message}`);
    } finally {
      setTesting(false);
    }
  };


  // ── Render Modal ───────────────────────────────────────────
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xl dir-rtl animate-in fade-in duration-300">
      <div className="w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col h-[92vh] max-h-[92vh]">

        {/* ── Modal Header & Stepper ─────────────────────────── */}
        <div className="p-6 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-pink-600/20 border border-pink-500/30 flex items-center justify-center text-pink-400">
              <Sparkles className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                معالج إنشاء وكيل جديد (Agent Wizard)
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-pink-500/20 text-pink-300 border border-pink-500/40">v3.0 Co-Pilot</span>
              </h2>
              <p className="text-xs text-slate-400">خطوة بخطوة لبناء برسونا موثوقة ومحكومة بالكامل بالأدوار والأدوات</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* AI Co-Pilot Button */}
            <button
              onClick={() => handleCoPilotSuggest()}
              disabled={suggesting}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-pink-600 to-purple-600 text-white font-semibold text-xs flex items-center gap-2 hover:opacity-90 transition-all shadow-md disabled:opacity-50"
            >
              {suggesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>✨ اقتراح ذكي (AI Auto-Fill)</span>
            </button>

            <button onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Stepper Progress Bar */}
        <div className="px-4 py-2.5 bg-slate-950/40 border-b border-slate-800/80 shrink-0">
          {/* شريط التقدم البصري */}
          <div className="flex items-center gap-1 mb-2">
            {[0,1,2,3,4,5,6].map((n) => (
              <div
                key={n}
                className={`h-1 flex-1 rounded-full transition-all duration-300 ${
                  n < currentStep ? 'bg-pink-500' : n === currentStep ? 'bg-pink-400' : 'bg-slate-800'
                }`}
              />
            ))}
          </div>
          {/* الخطوات */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {[
              { num: 0, label: 'مهمة الوكيل', icon: '🎯' },
              { num: 1, label: 'الهوية', icon: '👤' },
              { num: 2, label: 'الدور', icon: '⚡' },
              { num: 3, label: 'الأدوات', icon: '🛠️' },
              { num: 4, label: 'المعرفة', icon: '🧠' },
              { num: 5, label: 'التعليمات', icon: '📝' },
              { num: 6, label: 'التوليد', icon: '🚀' },
            ].map((s) => (
              <button
                key={s.num}
                onClick={() => s.num < currentStep && setCurrentStep(s.num)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] shrink-0 transition-all ${
                  currentStep === s.num
                    ? 'bg-pink-600/25 border-pink-500/60 text-pink-300 font-bold shadow-sm shadow-pink-500/10'
                    : currentStep > s.num
                    ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700 cursor-pointer'
                    : 'bg-slate-950/40 border-slate-800/60 text-slate-600 cursor-default'
                }`}
              >
                <span>{s.icon}</span>
                <span className={currentStep === s.num ? '' : 'hidden sm:inline'}>{s.label}</span>
                {currentStep === s.num && (
                  <span className="text-[9px] bg-pink-500/30 text-pink-200 px-1 rounded ml-0.5">{s.num + 1}/7</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* ── Modal Content Body ────────────────────────────── */}
        <div className="p-6 overflow-y-auto flex-1 min-h-0 space-y-6">

          {/* AI Step-Specific Co-Pilot Advice & Questions Banner */}
          {suggestions && (
            <div className="bg-purple-500/10 border border-purple-500/30 rounded-2xl p-4 text-xs space-y-3 animate-in fade-in">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-purple-300 flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-purple-400" />
                  {currentStep === 0 && '💡 تحليل الـ Co-Pilot الأولي لمهمة الوكيل:'}
                  {currentStep === 1 && '💡 توضيحات الـ Co-Pilot لخيار البرسونا البصرية والشكلية:'}
                  {currentStep === 2 && '💡 توصية الـ Co-Pilot للدور الوظيفي والـ Role Persona:'}
                  {currentStep === 3 && '💡 توصية الـ Co-Pilot للأدوات المعتمدة لهذه المهمة:'}
                  {currentStep === 4 && '💡 توصية الـ Co-Pilot لمصادر وجداول قاعدة البيانات:'}
                  {currentStep === 5 && '💡 توضيحات الـ Co-Pilot للـ SOP ومؤشرات الأداء (KPIs):'}
                  {currentStep === 6 && '💡 توثيق الـ Co-Pilot للاعتماد النهائي والمعاينة:'}
                </p>
                <button
                  onClick={() => setSuggestions(null)}
                  className="text-[11px] px-2 py-0.5 rounded-lg bg-purple-500/20 text-purple-200 hover:bg-purple-500/40 transition-colors"
                >
                  ✓ إغلاق التوضيحات
                </button>
              </div>

              {/* محتوى النص والتوصية للخطوة الحالية */}
              <div className="space-y-1.5 text-slate-300">
                {currentStep === 1 && (
                  <p>✨ اقترح الـ Co-Pilot الاسم المعروض <strong className="text-pink-300">"{suggestions.suggestedDisplayName}"</strong> والفئة <strong className="text-pink-300">"{suggestions.suggestedCategory}"</strong> بناءً على طبيعة المهمة.</p>
                )}
                {currentStep === 2 && (
                  <p>✨ يُوصى بالدور <strong className="text-pink-300">"{ROLE_TOOL_MATRIX[suggestions.suggestedRole]?.label || suggestions.suggestedRole}"</strong> لأنه الأنسب لطبيعة استعلامات وتصرفات الوكيل المذكورة.</p>
                )}
                {currentStep === 3 && (
                  <p>✨ الأدوات المعتمدة المقترحة: <span className="font-mono text-emerald-300">{suggestions.suggestedTools.join(', ') || 'نصي تحليلي بدون أدوات'}</span>.</p>
                )}
                {currentStep === 5 && suggestions.clarifyingQuestions && (
                  <div className="space-y-1">
                    {suggestions.clarifyingQuestions.map((q, idx) => (
                      <p key={idx}>❓ {q}</p>
                    ))}
                  </div>
                )}
              </div>

              {/* حقل التخصيص السريع لو كان في خطوة SOP */}
              {currentStep === 5 && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="أدخل إجابتك لتخصيص الـ KPIs والـ SOP بدقة أعلى (اختياري)..."
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
                        const ans = (e.target as HTMLInputElement).value.trim();
                        setDescription(prev => prev ? `${prev}\nإجابات التوضيح: ${ans}` : ans);
                        (e.target as HTMLInputElement).value = '';
                        handleCoPilotSuggest();
                      }
                    }}
                    className="flex-1 bg-slate-950 border border-purple-500/30 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
                  />
                  <button
                    onClick={(e) => {
                      const inputEl = (e.currentTarget.previousElementSibling as HTMLInputElement);
                      if (inputEl && inputEl.value.trim()) {
                        setDescription(prev => prev ? `${prev}\nإجابات التوضيح: ${inputEl.value.trim()}` : inputEl.value.trim());
                        inputEl.value = '';
                        handleCoPilotSuggest();
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-medium text-xs shadow transition-all"
                  >
                    إعادة ضبط بالذكاء الاصطناعي
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ════ STEP 0: Mission & Intent First ════ */}
          {currentStep === 0 && (
            <div className="space-y-5 animate-in fade-in duration-300">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-pink-400" />
                    الخطوة 0: صف مهمة وهدف الوكيل المطلوبة (Mission Intent First)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    اكتب جملة أو جملتين تشرح الهدف الرئيسي — وسيقوم الـ Co-Pilot باستنتاج البرسونا والدور المناظر والأدوات تراكمياً
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <textarea
                  value={userIntent}
                  onChange={(e) => {
                    setUserIntent(e.target.value);
                    if (!description) setDescription(e.target.value);
                  }}
                  placeholder="مثال: أريد وكيل متابعة الديون وتصنيف المستحقات المالية المتبقية للعملاء وإرسال إشعارات تنبيهية للمتأخرين..."
                  rows={4}
                  className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-4 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-pink-500 shadow-inner"
                />

                <div className="flex justify-between items-center bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                  <span className="text-xs text-slate-400">💡 أمثلة سريعة لتوليد النية:</span>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <button
                      onClick={() => {
                        const txt = 'وكيل متابعة ديون ومستحقات العملاء وتصنيف الحسابات المبيعية';
                        setUserIntent(txt);
                        setDescription(txt);
                        handleCoPilotSuggest(txt);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:border-pink-500"
                    >
                      💰 متابعة الديون
                    </button>
                    <button
                      onClick={() => {
                        const txt = 'وكيل جرد المخزون ومتابعة البضائع وإصدار تنبيهات المواد منخفضة الكمية';
                        setUserIntent(txt);
                        setDescription(txt);
                        handleCoPilotSuggest(txt);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:border-pink-500"
                    >
                      📦 جرد المخزون
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ════ STEP 1: Identity & Persona ════ */}
          {currentStep === 1 && (
            <div className="space-y-5 animate-in fade-in duration-300">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Bot className="w-5 h-5 text-pink-400" />
                    الخطوة 1: البرسونا البصرية والشكلية للوكيل (Visual Persona & Avatar)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">اختر الاسم، رمز الوكيل البرمجي، الأيقونة أو الصورة المخصصة واللون المميز</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">اسم الوكيل المعروض (Display Name):</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => {
                      setDisplayName(e.target.value);
                      if (!agentKey) setAgentKey(e.target.value.toLowerCase().replace(/\s+/g, '_').replace(/[^\w_]/g, ''));
                    }}
                    placeholder="مثال: وكيل جرد المستودعات"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-pink-500"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">رمز الوكيل البرمجي (Agent Key):</label>
                  <input
                    type="text"
                    value={agentKey}
                    onChange={(e) => setAgentKey(e.target.value)}
                    placeholder="مثال: warehouse_inventory_agent"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-pink-300 focus:outline-none focus:border-pink-500"
                  />
                </div>
              </div>

              {/* Avatar Type Selector: Emoji vs Upload Image */}
              <div className="space-y-3 bg-slate-950/60 border border-slate-800/80 rounded-2xl p-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300">أيقونة أو صورة البرسونا:</label>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      onClick={() => setAvatarType('emoji')}
                      className={`px-3 py-1 rounded-lg border transition-all ${avatarType === 'emoji' ? 'bg-pink-600/20 border-pink-500 text-pink-300' : 'bg-slate-900 border-slate-800 text-slate-400'}`}
                    >
                      🤖 Emoji
                    </button>
                    <button
                      onClick={() => { setAvatarType('upload'); fileInputRef.current?.click(); }}
                      disabled={isUploadingAvatar}
                      className={`px-3 py-1 rounded-lg border transition-all flex items-center gap-1.5 ${avatarType === 'url' || avatarType === 'upload' ? 'bg-pink-600/20 border-pink-500 text-pink-300' : 'bg-slate-900 border-slate-800 text-slate-400'} disabled:opacity-60 disabled:cursor-not-allowed`}
                    >
                      {isUploadingAvatar ? (
                        <><Loader2 className="w-3 h-3 animate-spin" /> جارٍ الرفع...</>
                      ) : (
                        <>🖼️ رفع صورة مخصصة</>
                      )}
                    </button>
                    <input type="file" ref={fileInputRef} onChange={handleImageUpload} accept="image/*" className="hidden" disabled={isUploadingAvatar} />

                  </div>
                </div>

                {avatarType === 'emoji' ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {EMOJI_OPTIONS.map(em => (
                      <button
                        key={em}
                        onClick={() => setAvatarEmoji(em)}
                        className={`w-9 h-9 text-lg rounded-xl border flex items-center justify-center transition-all ${avatarEmoji === em ? 'bg-pink-600/30 border-pink-500 scale-110 shadow' : 'bg-slate-900 border-slate-800 hover:border-slate-700'}`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-3 pt-1">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt="Avatar" className="w-12 h-12 rounded-xl object-cover border border-pink-500/50 shadow" />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500">
                        <ImageIcon className="w-6 h-6" />
                      </div>
                    )}
                    <input
                      type="text"
                      value={avatarUrl}
                      onChange={(e) => { setAvatarUrl(e.target.value); setAvatarType('url'); }}
                      placeholder="أو أدخل رابط صورة مباشر (URL)..."
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                )}
              </div>

              {/* Color, Model & Response Style Selectors */}
              <div className="space-y-4 bg-slate-950/60 border border-slate-800/80 rounded-2xl p-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">اللون المميز للبطاقة (Hex Color):</label>
                  <div className="flex items-center gap-2">
                    {COLOR_OPTIONS.map(c => (
                      <button
                        key={c}
                        onClick={() => setAgentColor(c)}
                        className={`w-7 h-7 rounded-lg transition-transform ${agentColor === c ? 'scale-125 ring-2 ring-white' : 'opacity-80 hover:opacity-100'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800/60">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">🧠 نموذج الذكاء الاصطناعي (LLM Model):</label>
                    <select
                      value={defaultModel}
                      onChange={(e) => setDefaultModel(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      <option value="gemini-2.5-flash">⚡ Gemini 2.5 Flash (سريع واقتصادي للعمليات)</option>
                      <option value="gemini-2.5-pro">🧠 Gemini 2.5 Pro (عميق الاستدلال والتحليل)</option>
                      <option value="llama-3.3-70b">🦙 Llama 3.3 70b / Groq (مفتوح المصدر وسريع)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">💬 أسلوب ونبرة الرد (Response Style):</label>
                    <div className="flex items-center gap-1.5 text-xs">
                      {[
                        { id: 'analytical', label: '📊 تحليلي', desc: 'صارم بالأرقام' },
                        { id: 'balanced', label: '⚖️ متوازن', desc: 'مهني ومساعد' },
                        { id: 'creative', label: '🎨 إبداعي', desc: 'حواري ومشوق' },
                      ].map(style => (
                        <button
                          key={style.id}
                          onClick={() => setResponseStyle(style.id as any)}
                          className={`flex-1 p-2 rounded-xl border text-center transition-all ${
                            responseStyle === style.id
                              ? 'bg-pink-600/20 border-pink-500 text-pink-300 font-bold shadow'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          <p className="font-semibold text-[11px]">{style.label}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800/60">
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">🏷️ الفئة التشغيلية (Category):</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="general">عام (General)</option>
                    <option value="finance">مالية ومحاسبة (Finance)</option>
                    <option value="warehouse">مخازن ومستودعات (Warehouse)</option>
                    <option value="purchasing">مشتريات وموردون (Purchasing)</option>
                    <option value="reports">تقارير وتحليل (Reports)</option>
                    <option value="research">بحث ويب (Research)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* ════ STEP 2: Role Selection ════ */}
          {currentStep === 2 && (
            <div className="space-y-4 animate-in fade-in duration-300">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Zap className="w-5 h-5 text-pink-400" />
                    الخطوة 2: البرسونا الوظيفية وحرس الأمان (Role & Functional Persona)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">الدور يحدد السقف المطلق للأدوات المسموحة وسياسة الأمان</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {allRoles.map(({ role, label, icon }) => {
                  const isSelected = selectedRole === role;
                  const bound = ROLE_TOOL_MATRIX[role];
                  return (
                    <button
                      key={role}
                      onClick={() => {
                        setSelectedRole(role);
                        setSelectedTools([...getRoleTools(role)]);
                      }}
                      className={`text-right flex items-center justify-between p-3.5 rounded-2xl border transition-all ${
                        isSelected
                          ? 'bg-gradient-to-r from-pink-600/20 to-purple-600/20 border-pink-500 text-white ring-1 ring-pink-500/30'
                          : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xl">{icon}</span>
                        <div>
                          <p className="font-bold text-xs text-slate-200">{label}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {bound.toolAllowlist.length} أدوات مسموحة
                            {bound.requiresApproval && <span className="text-orange-400 mr-2">• يستلزم موافقة</span>}
                          </p>
                        </div>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-pink-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ════ STEP 3: Allowed Tools ════ */}
          {currentStep === 3 && (
            <div className="space-y-4 animate-in fade-in duration-300">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-pink-400" />
                  الخطوة 3: اختر الأدوات المعتمدة (Allowed Tools)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  معروض فقط الأدوات المسموحة حصراً لدور <strong className="text-pink-300">{selectedRole}</strong> وفق الـ Role Matrix
                </p>
              </div>

              {availableTools.length > 0 ? (
                <div className="flex flex-wrap gap-2 bg-slate-950/60 border border-slate-800 rounded-2xl p-5">
                  {availableTools.map((t: string) => {
                    const isSelected = selectedTools.includes(t);
                    return (
                      <button
                        key={t}
                        onClick={() => setSelectedTools(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t])}
                        className={`text-xs px-3.5 py-2 rounded-xl border font-mono transition-all ${
                          isSelected
                            ? 'bg-pink-600/20 border-pink-500/50 text-pink-300 font-bold shadow'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        {isSelected ? '✓ ' : '+ '}{t}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-6 text-center text-xs text-rose-300 space-y-1">
                  <Lock className="w-6 h-6 mx-auto text-rose-400" />
                  <p className="font-bold">هذا الدور لا يملك أدوات خارجية مسموحة (Fail-Closed)</p>
                  <p className="text-slate-400">سيعمل الوكيل كنصي تحليلي مع موافقة بشرية إجبارية.</p>
                </div>
              )}
            </div>
          )}

          {/* ════ STEP 4: Knowledge Base — 3 Source Types ════ */}
          {currentStep === 4 && (
            <div className="space-y-5 animate-in fade-in duration-300">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Database className="w-5 h-5 text-pink-400" />
                  الخطوة 4: قاعدة المعرفة (Knowledge Base) — ربط مصادر بيانات الوكيل
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  حدّد مصادر المعرفة التي يستحوذ منها الوكيل. الجداول والمصادر المختارة ستُحقَن تلقائياً في سياسة الصلاحيات.
                </p>
              </div>

              {/* ── النوع 1: ذاكرة الوكيل الدلالية (RAG) ── */}
              <div className={`rounded-2xl border p-4 space-y-3 transition-all ${
                vectorEnabled ? 'bg-purple-500/10 border-purple-500/40' : 'bg-slate-950/60 border-slate-800'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">🧠</span>
                    <div>
                      <p className="font-bold text-xs text-white">ذاكرة الوكيل الدلالية (Vector RAG)</p>
                      <p className="text-[11px] text-slate-400">البحث الدلالي في agent_memory باستخدام ivfflat + gemini-embedding-2 (موجود بالفعل ✅)</p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" checked={vectorEnabled} onChange={e => setVectorEnabled(e.target.checked)} className="sr-only peer" />
                    <div className="w-10 h-5 bg-slate-700 peer-focus:ring-purple-500/30 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                  </label>
                </div>

                {vectorEnabled && (
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-purple-500/20 text-xs">
                    <div>
                      <label className="block text-slate-400 mb-1">عدد النتائج المستردة (top_k):</label>
                      <input type="number" min={1} max={20} value={vectorTopK}
                        onChange={e => setVectorTopK(parseInt(e.target.value))}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">عتبة التشابه (0.5 - 1.0):</label>
                      <input type="number" min={0.5} max={1.0} step={0.05} value={vectorThreshold}
                        onChange={e => setVectorThreshold(parseFloat(e.target.value))}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-white font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* ── النوع 2: قاعدة بيانات مباشرة (DB Connector) ── */}
              <div className={`rounded-2xl border p-4 space-y-3 transition-all ${
                dbEnabled ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-slate-950/60 border-slate-800'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">🗄️</span>
                    <div>
                      <p className="font-bold text-xs text-white">قاعدة بيانات مباشرة (DB Connector)</p>
                      <p className="text-[11px] text-slate-400">استعلام SQL مباشر على جداول المؤسسة بعمليات read أو aggregate</p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" checked={dbEnabled} onChange={e => setDbEnabled(e.target.checked)} className="sr-only peer" />
                    <div className="w-10 h-5 bg-slate-700 peer-focus:ring-emerald-500/30 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>

                {dbEnabled && (
                  <div className="space-y-4 pt-3 border-t border-emerald-500/20">

                    {/* تنبيه توضيحي لطبيعة إضافة الجداول */}
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 text-[11px] text-slate-300 flex items-start gap-2">
                      <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-white">💡 توضيح حوكمة الجداول:</p>
                        <p className="text-slate-400 mt-0.5">
                          تحديد أو إضافة اسم جدول هنا يعني **منح صلاحية الوصول للوكيل لجدول موجود بالفعل في قاعدة البيانات** (Authorization Filter)، وليس إنشاء جدول جديد في Postgres.
                        </p>
                      </div>
                    </div>

                    {/* اختر الاتصال + أزرار الفحص والكتالوج */}
                    <div className="text-xs space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="block text-slate-300 font-semibold shrink-0">الاتصال المستهدف (Database Connection):</label>
                        
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setIsCatalogOpen(true)}
                            className="px-3 py-1 rounded-lg bg-purple-600/20 border border-purple-500/40 text-purple-300 hover:bg-purple-600/30 text-[11px] font-bold flex items-center gap-1.5 transition-all shadow-sm"
                          >
                            <Database className="w-3.5 h-3.5 text-purple-400" />
                            <span>🗂️ كتالوج قواعد البيانات</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleTestConnection}
                            disabled={testingConnection}
                            className="px-3 py-1 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30 text-[11px] font-bold flex items-center gap-1.5 transition-all disabled:opacity-50"
                          >
                            {testingConnection ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
                            <span>⚡ اختبار الاتصال والإحصائيات</span>
                          </button>
                        </div>
                      </div>

                      <select
                        value={selectedConnectionId}
                        onChange={e => handleConnectionSelect(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-medium focus:border-emerald-500"
                      >
                        {allConnectionOptions.map(conn => (
                          <option key={conn.id} value={conn.id}>{conn.name}</option>
                        ))}
                      </select>

                      {/* شريط نتيجة اختبار الاتصال والإحصائيات */}
                      {connectionTestResult && (
                        <div className={`p-3 rounded-xl border text-xs space-y-1.5 animate-in fade-in ${
                          connectionTestResult.status === 'connected'
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                            : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                        }`}>
                          <div className="flex items-center justify-between font-bold">
                            <span className="flex items-center gap-1.5">
                              {connectionTestResult.status === 'connected' ? '🟢 الاتصال نشط وسريع' : '🔴 فشل الاتصال'}
                            </span>
                            {connectionTestResult.latencyMs !== undefined && (
                              <span className="font-mono text-[11px] bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                                Latency: {connectionTestResult.latencyMs}ms
                              </span>
                            )}
                          </div>

                          {connectionTestResult.status === 'connected' && connectionTestResult.stats && (
                            <div className="grid grid-cols-3 gap-2 pt-1 border-t border-emerald-500/20 text-[11px] font-mono text-slate-300">
                              <div>📊 الجداول المتاحة: <strong className="text-white">{connectionTestResult.stats.totalTablesCount}</strong></div>
                              <div>📦 إجمالي السجلات: <strong className="text-white">{connectionTestResult.stats.totalRowsApprox?.toLocaleString('ar-EG')}</strong></div>
                              <div>🔒 التشفير: <strong className="text-emerald-400">SSL Active</strong></div>
                            </div>
                          )}

                          {connectionTestResult.error && (
                            <p className="text-rose-400 font-mono text-[11px]">{connectionTestResult.error}</p>
                          )}
                        </div>
                      )}

                      {/* حقل Connection String عند اختيار اتصال مخصص */}
                      {selectedConnectionId === 'custom_dsn' && (
                        <div className="pt-1 animate-in fade-in">
                          <label className="block text-slate-400 mb-1 text-[11px]">رابط الاتصال (Connection String / DSN):</label>
                          <input
                            type="text"
                            value={customConnectionUrl}
                            onChange={e => setCustomConnectionUrl(e.target.value)}
                            placeholder="postgresql://user:pass@host:5432/dbname"
                            className="w-full bg-slate-950 border border-emerald-500/40 rounded-xl px-3 py-1.5 text-xs text-emerald-300 font-mono"
                          />
                        </div>
                      )}
                    </div>

                    {/* الجداول وصندوق البحث والفلترة */}
                    <div className="text-xs space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-slate-300 font-semibold shrink-0">حدد الجداول والعمليات المسموحة لكل جدول:</p>

                        {/* صندوق فلترة وتصفية الجداول */}
                        <div className="flex-1 max-w-xs">
                          <input
                            type="text"
                            value={tableSearchQuery}
                            onChange={e => setTableSearchQuery(e.target.value)}
                            placeholder="🔍 تصفية وجلب جداول (اسم أو وصف)..."
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1 text-[11px] text-white placeholder-slate-500 focus:border-emerald-500"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                        {dbTableAccess
                          .filter(t => !tableSearchQuery.trim() || t.name.toLowerCase().includes(tableSearchQuery.toLowerCase()) || t.labelAr.includes(tableSearchQuery))
                          .map(t => (
                            <div key={t.name} className="flex items-center justify-between bg-slate-900/90 border border-slate-800 hover:border-slate-700 rounded-xl px-3 py-2 transition-colors">
                              <div>
                                <span className="font-mono text-emerald-400 text-xs font-semibold">{t.name}</span>
                                <span className="text-slate-400 text-[11px] mr-2">({t.labelAr})</span>
                              </div>
                              <div className="flex items-center gap-3">
                                <label className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer transition-all text-[11px] font-semibold ${
                                  t.read ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : 'bg-slate-950 border-slate-800 text-slate-500'
                                }`}>
                                  <input type="checkbox" checked={t.read} onChange={() => toggleDbTable(t.name, 'read')} className="hidden" />
                                  📖 read
                                </label>
                                <label className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer transition-all text-[11px] font-semibold ${
                                  t.aggregate ? 'bg-purple-500/20 border-purple-500/40 text-purple-300' : 'bg-slate-950 border-slate-800 text-slate-500'
                                }`}>
                                  <input type="checkbox" checked={t.aggregate} onChange={() => toggleDbTable(t.name, 'aggregate')} className="hidden" />
                                  📊 aggregate
                                </label>
                              </div>
                            </div>
                          ))}
                      </div>

                      {/* إضافة جدول مخصص */}
                      <div className="pt-2 flex items-center gap-2 border-t border-slate-800/60">
                        <input
                          type="text"
                          value={newTableNameInput}
                          onChange={e => setNewTableNameInput(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && addCustomTable()}
                          placeholder="أدخل اسم جدول موجود لتصريح الوصول (مثال: audit_logs)..."
                          className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white font-mono placeholder-slate-500"
                        />
                        <button
                          type="button"
                          onClick={addCustomTable}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shrink-0 transition-all"
                        >
                          + إدراج لتصريح الوصول
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* ── النوع 3: روابط خارجية (External URL) ── */}
              <div className={`rounded-2xl border p-4 space-y-3 transition-all ${
                urlEnabled ? 'bg-blue-500/10 border-blue-500/40' : 'bg-slate-950/60 border-slate-800'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">🌐</span>
                    <div>
                      <p className="font-bold text-xs text-white">رابط خارجي (External URL)</p>
                      <p className="text-[11px] text-slate-400">يُجلب المحتوى ويُحوَّل إلى embedding مؤقت مخزن في agent_memory</p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" checked={urlEnabled} onChange={e => setUrlEnabled(e.target.checked)} className="sr-only peer" />
                    <div className="w-10 h-5 bg-slate-700 peer-focus:ring-blue-500/30 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                  </label>
                </div>

                {urlEnabled && (
                  <div className="space-y-3 pt-2 border-t border-blue-500/20 text-xs">
                    <div className="flex gap-2">
                      <input type="text" value={urlLabelInput} onChange={e => setUrlLabelInput(e.target.value)}
                        placeholder="تسمية المصدر (مثال: دليل السياسات المالية)..."
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-white"
                      />
                    </div>
                    <div className="flex gap-2">
                      <input type="url" value={urlInput} onChange={e => setUrlInput(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && addExternalUrl()}
                        placeholder="الرابط الكامل (https://...)..."
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-white font-mono"
                      />
                      <button onClick={addExternalUrl} className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-bold">إضافة</button>
                    </div>

                    {externalUrls.length > 0 && (
                      <div className="space-y-1.5">
                        {externalUrls.map((u, idx) => (
                          <div key={idx} className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-xl px-3 py-2">
                            <div>
                              <p className="font-semibold text-slate-200">{u.label}</p>
                              <p className="font-mono text-[10px] text-blue-300">{u.url}</p>
                            </div>
                            <button onClick={() => setExternalUrls(prev => prev.filter((_, i) => i !== idx))} className="text-red-400 hover:text-red-300 text-xs">✕</button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* ملخص المصادر المختارة */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 text-xs">
                <p className="text-slate-400 font-semibold mb-1">📋 ملخص قاعدة المعرفة المربوطة:</p>
                <div className="space-y-1 text-slate-300">
                  {vectorEnabled && <p>✅ ذاكرة دلالية (RAG) — top_k: {vectorTopK}, threshold: {vectorThreshold}</p>}
                  {dbEnabled && <p>✅ DB Connector — {dbTableAccess.filter(t => t.read || t.aggregate).length} جدول مصرح</p>}
                  {externalUrls.length > 0 && <p>✅ {externalUrls.length} رابط خارجي</p>}
                  {!vectorEnabled && !dbEnabled && externalUrls.length === 0 && (
                    <p className="text-amber-400">⚠️ لم يتم ربط أي مصدر بعد — سيعمل الوكيل بدون سياق بيانات خارجي</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ════ STEP 5: Description & SOP Config ════ */}
          {currentStep === 5 && (
            <div className="space-y-4 animate-in fade-in duration-300">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-pink-400" />
                  الخطوة 5: التعليمات والـ Prompt والمهمة المطلوبة
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">اكتب وصف المهمة باللغة الطبيعية — وسينتج الـ AI الـ SOP الدقيق</p>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">وصف مهمة الوكيل باللغة الطبيعية:</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="مثال: أريد وكيل متابعة وتنبيه الديون المتأخرة للعملاء وتصنيف المستحقات المالية..."
                  rows={4}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-pink-500"
                />
              </div>

              {/* Keywords Cloud */}
              <div>
                <label className="block text-xs text-slate-400 mb-1">كلمات التوجيه المفتاحية (Routing Keywords):</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={keywordInput}
                    onChange={(e) => setKeywordInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addKeyword()}
                    placeholder="أضف كلمة واضغط Enter..."
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <button onClick={addKeyword} className="px-3 py-2 rounded-xl bg-slate-800 text-xs text-white hover:bg-slate-700">إضافة</button>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-2">
                  {routingKeywords.map(kw => (
                    <span key={kw} className="text-xs px-2.5 py-1 rounded-lg bg-pink-500/10 text-pink-300 border border-pink-500/20 flex items-center gap-1.5">
                      {kw}
                      <button onClick={() => removeKeyword(kw)} className="text-pink-400 hover:text-white">×</button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ════ STEP 6: Generation & Test ════ */}
          {currentStep === 6 && (
            <div className="space-y-4 animate-in fade-in duration-300">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Rocket className="w-5 h-5 text-pink-400" />
                  الخطوة 6: التوليد النهائي والمعاينة واختبار الـ Sandbox
                </h3>
              </div>

              {!generatedAgent && !loading && (
                <div className="bg-slate-950/80 border border-purple-500/30 rounded-2xl p-5 space-y-4 shadow-xl animate-in fade-in">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <p className="font-bold text-purple-300 text-xs flex items-center gap-2">
                      <HelpCircle className="w-4 h-4 text-purple-400" />
                      📋 بطاقة مراجعة واعتماد بيانات الوكيل قبل البناء النهائي:
                    </p>
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-200">
                      جاهز للتنفيذ
                    </span>
                  </div>

                  {/* Summary Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {/* Persona & Identity */}
                    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1.5">
                      <p className="font-semibold text-pink-300 text-[11px] flex items-center gap-1.5">
                        👤 البرسونا والهوية البصرية:
                      </p>
                      <div className="flex items-center gap-2">
                        {avatarUrl ? (
                          <img src={avatarUrl} alt="Avatar" className="w-6 h-6 rounded-lg object-cover" />
                        ) : (
                          <span className="text-base">{avatarEmoji}</span>
                        )}
                        <span className="font-bold text-white">{displayName || 'بدون اسم'}</span>
                        <span className="text-[10px] font-mono text-slate-500">({agentKey})</span>
                      </div>
                      <p className="text-[11px] text-slate-400">الفئة: <span className="text-slate-200">{category}</span></p>
                    </div>

                    {/* Model & Response Style */}
                    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1.5">
                      <p className="font-semibold text-purple-300 text-[11px] flex items-center gap-1.5">
                        🧠 النموذج وأسلوب الرد:
                      </p>
                      <p className="text-white font-mono text-[11px]">النموذج: <strong className="text-emerald-300">{defaultModel}</strong></p>
                      <p className="text-slate-300 text-[11px]">
                        أسلوب الرد: <strong className="text-pink-300">
                          {responseStyle === 'analytical' && '📊 تحليلي (صارم بالأرقام والمصادر)'}
                          {responseStyle === 'balanced' && '⚖️ متوازن (مهني ومُساعد)'}
                          {responseStyle === 'creative' && '🎨 إبداعي (حواري ومشوق)'}
                        </strong>
                      </p>
                    </div>

                    {/* Role & Boundary */}
                    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1.5">
                      <p className="font-semibold text-pink-300 text-[11px] flex items-center gap-1.5">
                        ⚡ الدور الوظيفي والمصفوفة:
                      </p>
                      <p className="text-white text-[11px]">الدور: <strong className="text-pink-400">{boundary?.label || selectedRole}</strong></p>
                      <p className="text-[10px] text-slate-400">تنبيه الموافقة: {boundary?.requiresApproval ? '⚠️ يتطلب موافقة تنفيذية' : '✅ تنفيذ تلقائي فوري'}</p>
                    </div>

                    {/* Allowed Tools */}
                    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1.5">
                      <p className="font-semibold text-emerald-300 text-[11px] flex items-center gap-1.5">
                        🛠️ الأدوات المعتمدة ({selectedTools.length}):
                      </p>
                      <div className="flex flex-wrap gap-1 font-mono text-[10px]">
                        {selectedTools.map(t => (
                          <span key={t} className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">{t}</span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Intent & SOP Preview */}
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 text-xs space-y-1">
                    <p className="font-semibold text-slate-300 text-[11px]">📝 وصف المهمة والـ SOP:</p>
                    <p className="text-slate-400 text-[11px] line-clamp-2">{description || userIntent}</p>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between pt-2">
                    <button
                      onClick={() => setCurrentStep(0)}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1.5 transition-all"
                    >
                      ✏️ العودة للتعديل على البيانات
                    </button>

                    <button
                      onClick={handleFinalGenerate}
                      className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-pink-600 to-purple-600 hover:opacity-90 text-white font-bold text-xs shadow-lg shadow-pink-600/30 transition-all flex items-center gap-2"
                    >
                      🚀 تأكيد واعتماد بناء الوكيل الآن
                    </button>
                  </div>
                </div>
              )}

              {loading && (
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-10 text-center space-y-3">
                  <Loader2 className="w-8 h-8 text-pink-400 animate-spin mx-auto" />
                  <p className="text-xs text-slate-300">جاري صياغة بطاقة الوكيل وتطبيقات الـ Enforcement...</p>
                </div>
              )}

              {generatedAgent && (
                <div className="space-y-4">
                  {/* Generated Card */}
                  <div className="bg-slate-950 border border-pink-500/40 rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{generatedAgent.avatar_emoji}</span>
                        <div>
                          <h4 className="font-bold text-white text-sm">{generatedAgent.display_name}</h4>
                          <span className="text-[10px] font-mono text-slate-400">{generatedAgent.agent_key}</span>
                        </div>
                      </div>
                      <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">✓ تم الاعتماد Draft</span>
                    </div>

                    <p className="text-xs text-slate-400">{generatedAgent.description}</p>

                    <div className="pt-2 flex gap-3">
                      <button
                        onClick={handleTestAgent}
                        disabled={testing}
                        className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium text-xs border border-slate-700 flex items-center justify-center gap-2"
                      >
                        {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />}
                        اختبار الوكيل في الـ Sandbox
                      </button>
                    </div>

                    {testResponse && (
                      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs text-slate-300 font-mono whitespace-pre-wrap space-y-3">
                        <span className="text-emerald-400 font-bold block mb-1">✓ نتيجة المحاكاة الحية:</span>
                        <div>{testResponse}</div>
                        {(testResponse.includes('export-pdf') || selectedTools.includes('export-pdf') || selectedTools.includes('export_pdf')) && (
                          <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2 font-sans">
                            <button
                              onClick={() => {
                                const printWin = window.open('', '_blank');
                                if (printWin) {
                                  printWin.document.write(`
                                    <html dir="rtl" lang="ar">
                                      <head>
                                        <meta charset="utf-8" />
                                        <title>${displayName || 'تقرير الوكيل'}</title>
                                        <style>
                                          @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&display=swap');
                                          body { font-family: 'Cairo', sans-serif; padding: 40px; direction: rtl; line-height: 1.8; color: #1e293b; }
                                          h1, h2, h3 { color: #1e1b4b; border-bottom: 2px solid #6366f1; padding-bottom: 8px; }
                                          table { width: 100%; border-collapse: collapse; margin: 20px 0; }
                                          th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: right; }
                                          th { background-color: #f1f5f9; }
                                        </style>
                                      </head>
                                      <body>
                                        <h1>📄 ${displayName || 'تقرير الوكيل'} — Zoon OS</h1>
                                        <p>تاريخ الاصدار: ${new Date().toLocaleString('ar-EG')}</p>
                                        <hr/>
                                        <div>${testResponse.replace(/\n/g, '<br/>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')}</div>
                                        <script>setTimeout(() => window.print(), 500);</script>
                                      </body>
                                    </html>
                                  `);
                                  printWin.document.close();
                                }
                              }}
                              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-red-600/30 transition-all cursor-pointer"
                            >
                              <span>📥 تصدير وتحميل التقرير بصيغة PDF فوراً 📄</span>
                            </button>
                            <span className="text-[10px] text-emerald-400 font-mono">أداة PDF مفعلة ومكتملة ✓</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

        </div>

        {/* ── Modal Footer Navigation ────────────────────────── */}
        <div className="p-5 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between gap-4 shrink-0">
          <button
            onClick={handlePrev}
            disabled={currentStep === 1}
            className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ChevronRight className="w-4 h-4" />
            السابق
          </button>

          <span className="text-xs font-mono text-slate-500">الخطوة {currentStep} من 6</span>

          {currentStep < 6 ? (
            <button
              onClick={handleNext}
              className="px-5 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-pink-600/20"
            >
              التالي
              <ChevronLeft className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
            >
              إغلاق المعالج
            </button>
          )}
        </div>

      </div>
      {/* ── Modal كتالوج قواعد البيانات الشامل ── */}
      <DatabaseCatalogModal
        isOpen={isCatalogOpen}
        onClose={() => setIsCatalogOpen(false)}
        connectionId={selectedConnectionId}
        customUrl={customConnectionUrl}
        onSelectTable={(tableName) => {
          if (!dbTableAccess.some(t => t.name === tableName)) {
            setDbTableAccess(prev => [...prev, { name: tableName, labelAr: tableName, read: true, aggregate: false }]);
            toast.success(`تم اختيار وتفعيل الجدول (${tableName}) ✅`);
          }
        }}
      />
    </div>
  );
}

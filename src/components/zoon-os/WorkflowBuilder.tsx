// @ts-nocheck
"use client";

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import ReactFlow, {
  ReactFlowProvider,
  addEdge,
  useNodesState,
  useEdgesState,
  Controls,
  Background,
  MiniMap,
  Node,
  Edge,
  Connection,
  Handle,
  Position,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { toast } from 'react-hot-toast';
import {
  FiSave, FiPlay, FiTool, FiBox, FiList, FiCpu, FiCommand, FiActivity,
  FiShield, FiPlus, FiTrash2, FiLayers, FiSettings, FiX, FiCheckSquare,
  FiSquare, FiZap, FiGitCommit, FiMaximize, FiMinimize, FiZoomIn, FiZoomOut
} from 'react-icons/fi';

let id = Date.now();
const getId = () => `node_${id++}`;

// الأدوات التنفيذية والتصاريح الأمنية الملموسة (Executable Tools & Security Permissions)
const EXECUTABLE_TOOLS_LIST = [
  { id: 'get_real_data', label: 'جلب بيانات DB الحقيقية', permission: 'READ_FINANCIAL_DB', icon: '🗄️' },
  { id: 'web_search', label: 'بحث الويب المباشر', permission: 'EXTERNAL_WEB_SEARCH', icon: '🌐' },
  { id: 'pdf_generator', label: 'توليد تقارير PDF', permission: 'WRITE_STORAGE_PDF', icon: '📄' },
  { id: 'calculator', label: 'الحاسبة والعمليات الماليّة', permission: 'MATH_SANDBOX', icon: '🧮' },
  { id: 'native_chart', label: 'إنشاء الرسوم البيانية', permission: 'UI_CHART_RENDER', icon: '📊' },
  { id: 'code_execution', label: 'تنفيذ كود Sandbox', permission: 'SANDBOX_CODE_EXEC', icon: '⚡' },
  { id: 'get_inventory', label: 'جرد وإشعارات المخزون', permission: 'READ_INVENTORY_DB', icon: '📦' },
  { id: 'query_builder', label: 'استعلامات متقدمة', permission: 'ADVANCED_QUERY', icon: '🔍' },
];

// المهارات المعرفية والوعي (Reasoning Skills & Prompt Modules)
const REASONING_SKILLS_LIST = [
  { id: 'financial_analysis', label: 'تحليل واستنتاج مالي ومحاسبي', category: 'مالية' },
  { id: 'inventory_context', label: 'فهم سياق حركة المخزون والكميات', category: 'مخازن' },
  { id: 'strategic_reporting', label: 'صياغة تقارير ملخصة واستراتيجية', category: 'تقارير' },
  { id: 'market_intelligence', label: 'أبحاث السوق والدراسات التحليلية', category: 'بحث' },
  { id: 'code_synthesis', label: 'تجميع الكود والحلول المعقدة', category: 'هندسة' },
];


const AGENT_NAMES_MAP: Record<string, { name: string; category: string }> = {
  purchasing: { name: 'وكيل المشتريات', category: 'إدارة المشتريات' },
  reports: { name: 'وكيل التقارير والتحليل', category: 'إدارة التقارير' },
  inventory: { name: 'وكيل إدارة المخازن', category: 'إدارة المخزون' },
  accounting: { name: 'وكيل المحاسبة المالي', category: 'إدارة المالية' },
  researcher: { name: 'وكيل الأبحاث الذكي', category: 'أبحاث الويب' },
  notifications: { name: 'وكيل الإشعارات', category: 'التنبيهات' },
  smith: { name: 'SMITH', category: 'الوكيل السيادي' },
  general: { name: 'الوكيل العام', category: 'محادثة عامة' },
};

const TriggerNode = ({ data }: any) => (
  <div className="px-4 py-3 shadow-xl rounded-2xl bg-emerald-600 border-2 border-emerald-400 text-white min-w-[160px] text-center">
    <Handle type="source" position={Position.Bottom} className="w-3 h-3 bg-emerald-200" />
    <div className="flex items-center justify-center gap-2">
      <span className="text-base">🚀</span>
      <div className="flex flex-col">
        <span className="text-[10px] uppercase font-black opacity-80">Trigger Point</span>
        <span className="font-bold text-sm">{data?.label || 'نقطة التفعيل'}</span>
      </div>
    </div>
  </div>
);

const AgentNode = ({ data }: any) => {
  const agentKey = data?.agentId || (typeof data?.type === 'string' && data.type.startsWith('agent:') ? data.type.split(':')[1] : '');
  const agentInfo = AGENT_NAMES_MAP[agentKey];
  const displayName = data?.display_name || data?.label || agentInfo?.name || agentKey || 'وكيل ذكي';
  const displayCategory = data?.skill_category || data?.role_in_swarm || data?.role || agentInfo?.category || 'Agent';
  const assignedTools = data?.assigned_tools || [];
  const execMode = data?.execution_mode || 'auto';

  return (
    <div className="px-4 py-3 shadow-xl rounded-2xl bg-indigo-600 border-2 border-indigo-400 text-white min-w-[190px] text-center relative group">
      <Handle type="target" position={Position.Top} className="w-3 h-3 bg-indigo-200" />
      <div className="flex items-center gap-2 justify-center">
        <FiCpu className="w-5 h-5 flex-shrink-0" />
        <div className="flex flex-col text-right">
          <div className="flex items-center gap-1">
            <span className="text-[10px] uppercase font-black opacity-75 tracking-wider">{displayCategory}</span>
            {execMode === 'parallel' && (
              <span className="text-[9px] bg-amber-400 text-black px-1 rounded font-bold">⚡ توازي</span>
            )}
          </div>
          <span className="font-bold text-sm">{displayName}</span>
        </div>
      </div>

      {assignedTools.length > 0 && (
        <div className="mt-2 pt-1.5 border-t border-indigo-400/40 flex flex-wrap justify-center gap-1">
          {assignedTools.slice(0, 3).map((t: string) => (
            <span key={t} className="text-[9px] bg-indigo-900/80 px-1.5 py-0.5 rounded text-indigo-200 border border-indigo-400/30">
              {t}
            </span>
          ))}
          {assignedTools.length > 3 && (
            <span className="text-[9px] opacity-75">+{assignedTools.length - 3}</span>
          )}
        </div>
      )}

      <Handle type="source" position={Position.Bottom} className="w-3 h-3 bg-indigo-200" />
    </div>
  );
};

const ApprovalNode = ({ data }: any) => (
  <div className="px-4 py-3 shadow-xl rounded-2xl bg-gradient-to-r from-amber-600 to-orange-600 border-2 border-amber-300 text-white min-w-[180px] text-center">
    <Handle type="target" position={Position.Top} className="w-3 h-3 bg-amber-200" />
    <div className="flex items-center justify-center gap-2">
      <FiShield className="w-5 h-5 text-amber-200 animate-pulse" />
      <div className="flex flex-col text-right">
        <span className="text-[10px] uppercase font-black opacity-90 tracking-wider">Human Gate</span>
        <span className="font-bold text-sm">{data?.label || 'موافقة بشرية مطلوبة'}</span>
      </div>
    </div>
    <Handle type="source" position={Position.Bottom} className="w-3 h-3 bg-amber-200" />
  </div>
);

const AggregatorNode = ({ data }: any) => (
  <div className="px-4 py-3 shadow-xl rounded-2xl bg-amber-500 border-2 border-amber-300 text-white min-w-[170px] text-center">
    <Handle type="target" position={Position.Top} className="w-3 h-3 bg-amber-100" />
    <div className="flex items-center justify-center gap-2">
      <span className="text-base">📊</span>
      <div className="flex flex-col">
        <span className="text-[10px] uppercase font-black opacity-80">Aggregator</span>
        <span className="font-bold text-sm">{data?.template || data?.label || 'مجمّع النتايج'}</span>
      </div>
    </div>
  </div>
);

const SkillNode = ({ data }: any) => (
  <div className="px-4 py-3 shadow-xl rounded-2xl bg-white border-2 border-purple-400 text-purple-900 min-w-[150px]">
    <Handle type="target" position={Position.Top} className="w-3 h-3 bg-purple-400" />
    <div className="flex items-center gap-2">
      <FiCommand className="w-5 h-5 text-purple-600" />
      <div className="flex flex-col">
        <span className="text-[10px] uppercase font-black text-purple-400">Skill</span>
        <span className="font-bold text-sm">{data.label}</span>
      </div>
    </div>
    <Handle type="source" position={Position.Bottom} className="w-3 h-3 bg-purple-400" />
  </div>
);

const OrchestratorNode = ({ data }: any) => (
  <div className="px-4 py-3 shadow-2xl rounded-2xl bg-black border-2 border-slate-700 text-white min-w-[180px]">
    <div className="flex items-center gap-3">
      <div className="p-2 bg-indigo-600 rounded-lg animate-pulse">
        <FiActivity className="w-5 h-5" />
      </div>
      <div className="flex flex-col">
        <span className="text-[10px] uppercase font-black text-indigo-400 tracking-widest">Master Orchestrator</span>
        <span className="font-bold text-sm">Zoon Swarm Core</span>
      </div>
    </div>
    <Handle type="source" position={Position.Bottom} className="w-3 h-3 bg-indigo-600" />
  </div>
);

const FunctionNode = ({ data }: any) => (
  <div className="px-4 py-3 shadow-xl rounded-2xl bg-emerald-50 border-2 border-emerald-400 text-emerald-900 min-w-[150px]">
    <Handle type="target" position={Position.Top} className="w-3 h-3 bg-emerald-400" />
    <div className="flex items-center gap-2">
      <FiTool className="w-5 h-5 text-emerald-600" />
      <div className="flex flex-col">
        <span className="text-[10px] uppercase font-black text-emerald-400">Function / Tool</span>
        <span className="font-bold text-sm">{data.label}</span>
      </div>
    </div>
  </div>
);

const nodeTypes = {
  trigger: TriggerNode,
  agent: AgentNode,
  approval: ApprovalNode,
  aggregator: AggregatorNode,
  skill: SkillNode,
  orchestrator: OrchestratorNode,
  function: FunctionNode,
};

export default function WorkflowBuilder() {
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [reactFlowInstance, setReactFlowInstance] = useState<any>(null);
  
  // الوضعان: بسيط (Simple Cards) أو متقدم (Advanced ReactFlow Canvas)
  const [builderMode, setBuilderMode] = useState<'advanced' | 'simple'>('advanced');

  // استراتيجية السرب العامة (⚡ توازي | 🔗 تسلسلي | 🤖 تلقائي)
  const [executionStrategy, setExecutionStrategy] = useState<'auto' | 'parallel' | 'sequential'>('auto');

  // العقدة المحددة حالياً لتعديل إعداداتها وأدواتها (Node Settings Drawer)
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);

  // بيانات من DB
  const [availableAgents, setAvailableAgents] = useState<any[]>([]);
  const [availableSkills, setAvailableSkills] = useState<any[]>([]);
  const [availableFunctions, setAvailableFunctions] = useState<any[]>([]);
  const [savedPipelines, setSavedPipelines] = useState<any[]>([]);

  const [pipelineName, setPipelineName] = useState('new_pipeline');
  const [pipelineLabel, setPipelineLabel] = useState('مسار جديد');
  const [pipelineDesc, setPipelineDesc] = useState('وصف المسار...');

  // ── رصد تغيير حالة الـ Fullscreen من الخارج (مثل Escape) ──
  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  // ── تبديل الـ Fullscreen ──
  const toggleFullscreen = useCallback(async () => {
    if (!document.fullscreenElement) {
      await containerRef.current?.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  }, []);

  // ── تكبير وتصغير بطاقات الـ Canvas ──
  const handleZoomIn  = useCallback(() => reactFlowInstance?.zoomIn(),  [reactFlowInstance]);
  const handleZoomOut = useCallback(() => reactFlowInstance?.zoomOut(), [reactFlowInstance]);
  const handleFitView = useCallback(() => reactFlowInstance?.fitView({ padding: 0.15 }), [reactFlowInstance]);


  // ── جلب بيانات الوكلاء والمهارات والأدوات والأسراب ──
  useEffect(() => {
    const loadData = async () => {
      try {
        const [agentsRes, skillsData, functionsData, templatesRes] = await Promise.all([
          supabase!.from('agent_metadata_catalog').select('*'),
          fetch('/api/zoon/skills').then((r) => r.json()).catch(() => []),
          fetch('/api/zoon/functions').then((r) => r.json()).catch(() => []),
          fetch('/api/admin/swarm-templates').then((r) => r.json()).catch(() => ({ templates: [] })),
        ]);

        if (agentsRes?.data) setAvailableAgents(agentsRes.data);
        if (Array.isArray(skillsData)) setAvailableSkills(skillsData);
        if (Array.isArray(functionsData)) setAvailableFunctions(functionsData);
        if (templatesRes?.templates) setSavedPipelines(templatesRes.templates);
      } catch (error) {
        console.error('Error loading Zoon data:', error);
      }
    };
    loadData();
  }, []);



  const sanitizeNodes = (rawNodes: any[]) => {
    if (!Array.isArray(rawNodes)) return [];
    const seenIds = new Set<string>();

    return rawNodes.map((node: any, idx: number) => {
      let baseId = String(node?.id || `node_${idx}_${Date.now()}`);
      if (seenIds.has(baseId)) baseId = `${baseId}_dup_${idx}`;
      seenIds.add(baseId);

      let rawType = String(node?.type || 'agent');
      let nodeType = rawType;
      let agentId = node?.data?.agentId || node?.data?.agent_key;

      if (rawType.startsWith('agent:')) {
        agentId = agentId || rawType.split(':')[1];
        nodeType = 'agent';
      } else if (rawType.startsWith('approval')) {
        nodeType = 'approval';
      } else if (rawType.startsWith('skill:')) {
        nodeType = 'skill';
      } else if (rawType.startsWith('function:')) {
        nodeType = 'function';
      } else if (!['trigger', 'agent', 'approval', 'aggregator', 'skill', 'orchestrator', 'function'].includes(rawType)) {
        agentId = agentId || rawType;
        nodeType = 'agent';
      }

      return {
        ...node,
        id: baseId,
        type: nodeType,
        data: {
          ...(node.data || {}),
          agentId: agentId || node?.data?.agentId,
          label: node?.data?.label || node?.label || agentId,
          assigned_tools: node?.data?.assigned_tools || [],
          role_in_swarm: node?.data?.role_in_swarm || 'data_provider',
          execution_mode: node?.data?.execution_mode || 'auto',
        },
        position: {
          x: typeof node?.position?.x === 'number' ? node.position.x : 250,
          y: typeof node?.position?.y === 'number' ? node.position.y : (idx * 130),
        },
      };
    });
  };

  const sanitizeEdges = (rawEdges: any[]) => {
    if (!Array.isArray(rawEdges)) return [];
    const seenIds = new Set<string>();

    return rawEdges.map((edge: any, idx: number) => {
      let baseId = String(edge?.id || `edge_${idx}`);
      if (seenIds.has(baseId)) baseId = `${baseId}_dup_${idx}`;
      seenIds.add(baseId);
      return { ...edge, id: baseId };
    });
  };

  const loadPipeline = (pipeline: any) => {
    if (pipeline.agents && Array.isArray(pipeline.agents)) {
      const generatedNodes = pipeline.agents.map((ag: any, idx: number) => ({
        id: `node_${idx}_${Date.now()}`,
        type: ag.is_approval || ag.role_in_swarm === 'human_approval' ? 'approval' : 'agent',
        data: {
          label: ag.key,
          agentId: ag.key,
          assigned_tools: ag.assigned_tools || [],
          role_in_swarm: ag.role_in_swarm || 'data_provider',
          execution_mode: ag.level === 0 ? 'parallel' : 'sequential',
        },
        position: { x: 250, y: idx * 130 },
      }));

      const generatedEdges = generatedNodes.slice(0, -1).map((n: any, idx: number) => ({
        id: `edge_${idx}`,
        source: n.id,
        target: generatedNodes[idx + 1].id,
      }));

      setNodes(generatedNodes);
      setEdges(generatedEdges);
    } else {
      setNodes(sanitizeNodes(pipeline.nodes || []));
      setEdges(sanitizeEdges(pipeline.edges || []));
    }

    setPipelineName(pipeline.name);
    setPipelineLabel(pipeline.name);
    setExecutionStrategy(pipeline.execution_strategy || 'auto');
    toast.success(`تم تحميل مسار السرب: ${pipeline.name}`);
  };

  const onConnect = useCallback(
    (params: Edge | Connection) => setEdges((eds) => addEdge(params, eds)),
    [setEdges]
  );

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      if (!reactFlowInstance) return;

      const type = event.dataTransfer.getData('application/reactflow/type');
      const label = event.dataTransfer.getData('application/reactflow/label');

      if (typeof type === 'undefined' || !type) return;

      const position = reactFlowInstance.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      const realType = type.split(':')[0];
      const agentKey = type.startsWith('agent:') ? type.split(':')[1] : label;
      
      // جلب الأدوات المتاحة تلقائياً لهذا الوكيل
      const agentCatalog = availableAgents.find(a => a.agent_key === agentKey);
      const defaultTools = agentCatalog?.allowed_tools || [];

      const newNode: Node = {
        id: getId(),
        type: realType,
        position,
        data: {
          label,
          type,
          agentId: agentKey,
          assigned_tools: defaultTools,
          role_in_swarm: realType === 'approval' ? 'human_approval' : 'data_provider',
          execution_mode: 'auto',
        },
      };

      setNodes((nds) => nds.concat(newNode));
    },
    [reactFlowInstance, setNodes, availableAgents]
  );

  const [isSaving, setIsSaving] = useState(false);

  // Deploy / حفظ في قاعدة البيانات (swarm_templates + pipelines)
  const handleSave = async () => {
    if (nodes.length === 0) {
      toast.error('المسار فارغ! لا توجد عُقد للحفظ.');
      return;
    }

    setIsSaving(true);
    try {
      const res1 = await fetch('/api/admin/swarm-templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: pipelineName,
          description: pipelineDesc,
          trigger_keywords: [pipelineName, pipelineLabel],
          execution_strategy: executionStrategy,
          nodes,
          edges,
        }),
      });

      await fetch('/api/zoon/pipelines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: pipelineName,
          nodes,
          edges,
          is_active: true,
          updated_at: new Date().toISOString(),
        }),
      }).catch(() => {});

      const data1 = await res1.json();
      if (data1.success) {
        toast.success(`تم نشر المسار (Deploy) وتحديث قوالب السرب بنجاح! 🚀`);
      } else {
        throw new Error(data1.error);
      }
    } catch (err: any) {
      console.error(err);
      toast.error('أثناء الحفظ: ' + err.message);
    }
    setIsSaving(false);
  };

  // تجربة المسار
  const handleTest = async () => {
    toast.loading('جاري تشغيل محاكاة للمسار البصري...');
    try {
      const resp = await fetch('/api/zoon/pipelines/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'pipeline',
          steps: { nodes, edges },
          userId: 'admin',
        }),
      });

      const result = await resp.json();
      if (result.success) {
        toast.dismiss();
        toast.success('تمت التجربة بنجاح!');
      } else {
        throw new Error(result.error);
      }
    } catch (err: any) {
      toast.dismiss();
      toast.error('فشل التجربة: ' + err.message);
    }
  };

  // إضافة عقدة في الوضع البسيط
  const addAgentInSimpleMode = (agentKey: string, isApproval = false) => {
    const agentCatalog = availableAgents.find(a => a.agent_key === agentKey);
    const defaultTools = agentCatalog?.allowed_tools || [];

    const newNode: Node = {
      id: getId(),
      type: isApproval ? 'approval' : 'agent',
      position: { x: 250, y: nodes.length * 120 },
      data: {
        label: isApproval ? 'موافقة بشرية مطلوبة' : agentKey,
        agentId: agentKey,
        assigned_tools: defaultTools,
        role_in_swarm: isApproval ? 'human_approval' : (nodes.length === 0 ? 'data_provider' : 'synthesizer'),
        execution_mode: 'auto',
      },
    };

    setNodes((nds) => {
      const updated = [...nds, newNode];
      if (updated.length > 1) {
        const lastNode = updated[updated.length - 2];
        setEdges((eds) => [...eds, { id: `edge_${Date.now()}`, source: lastNode.id, target: newNode.id }]);
      }
      return updated;
    });
  };

  const removeNodeSimple = (nodeId: string) => {
    setNodes((nds) => nds.filter((n) => n.id !== nodeId));
    setEdges((eds) => eds.filter((e) => e.source !== nodeId && e.target !== nodeId));
    if (selectedNode?.id === nodeId) setSelectedNode(null);
  };

  // تحديث بيانات العقدة المحددة
  const updateSelectedNodeData = (key: string, val: any) => {
    if (!selectedNode) return;
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id === selectedNode.id) {
          const updatedNode = {
            ...n,
            data: { ...n.data, [key]: val },
          };
          setSelectedNode(updatedNode);
          return updatedNode;
        }
        return n;
      })
    );
  };

  const toggleToolForSelectedNode = (toolId: string) => {
    if (!selectedNode) return;
    const currentTools: string[] = selectedNode.data?.assigned_tools || [];
    const updated = currentTools.includes(toolId)
      ? currentTools.filter((t) => t !== toolId)
      : [...currentTools, toolId];
    updateSelectedNodeData('assigned_tools', updated);
  };

  return (
    <div
      ref={containerRef}
      className="flex flex-col bg-slate-950 text-slate-100 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl font-sans relative"
      style={isFullscreen
        ? { height: '100vh', width: '100vw', position: 'fixed', top: 0, left: 0, zIndex: 9999, borderRadius: 0 }
        : { height: 'calc(100vh - 220px)', minHeight: '700px' }
      }
      dir="rtl"
    >
      {/* Header */}
      <div className="p-4 bg-slate-900 border-b border-slate-800 flex justify-between items-center z-10 shadow-sm flex-wrap gap-3">
        <div className="flex gap-3 items-center w-full max-w-4xl flex-wrap">
          {/* Toggle Mode */}
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              onClick={() => setBuilderMode('advanced')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all ${
                builderMode === 'advanced' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FiLayers className="w-3.5 h-3.5" /> متقدم (DAG Canvas)
            </button>
            <button
              onClick={() => setBuilderMode('simple')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all ${
                builderMode === 'simple' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FiList className="w-3.5 h-3.5" /> بسيط (بطاقات)
            </button>
          </div>

          {/* Execution Strategy Selector */}
          <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs">
            <span className="text-[10px] text-slate-500 font-semibold px-2">النمط:</span>
            <button
              onClick={() => setExecutionStrategy('auto')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${executionStrategy === 'auto' ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/40' : 'text-slate-400'}`}
            >
              🤖 تلقائي (Auto)
            </button>
            <button
              onClick={() => setExecutionStrategy('parallel')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${executionStrategy === 'parallel' ? 'bg-amber-600/30 text-amber-300 border border-amber-500/40' : 'text-slate-400'}`}
            >
              ⚡ توازي (Parallel)
            </button>
            <button
              onClick={() => setExecutionStrategy('sequential')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${executionStrategy === 'sequential' ? 'bg-purple-600/30 text-purple-300 border border-purple-500/40' : 'text-slate-400'}`}
            >
              🔗 تسلسلي (Sequential)
            </button>
          </div>

          <select
            className="h-9 px-3 border border-slate-700 rounded-xl bg-slate-950 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 min-w-[160px]"
            value={pipelineName}
            onChange={(e) => {
              const p = savedPipelines.find((p) => p.name === e.target.value);
              if (p) loadPipeline(p);
              else {
                setNodes([]); setEdges([]); setPipelineName('new_pipeline'); setPipelineLabel('مسار جديد');
              }
            }}
          >
            <option value="new_pipeline">📂 اختر من DB...</option>
            {savedPipelines.map((p) => (
              <option key={p.name} value={p.name}>{p.name}</option>
            ))}
          </select>
        </div>

        <div className="flex gap-2 items-center">
          {/* أزرار Zoom للـ Canvas */}
          {builderMode === 'advanced' && (
            <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
              <button
                onClick={handleZoomOut}
                title="تصغير البطاقات"
                className="px-2.5 py-2 text-slate-400 hover:text-white hover:bg-slate-800 transition-all border-l border-slate-800"
              >
                <FiZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleFitView}
                title="ملاءمة العرض"
                className="px-2.5 py-2 text-slate-400 hover:text-white hover:bg-slate-800 transition-all text-[10px] font-bold"
              >
                Fit
              </button>
              <button
                onClick={handleZoomIn}
                title="تكبير البطاقات"
                className="px-2.5 py-2 text-slate-400 hover:text-white hover:bg-slate-800 transition-all border-r border-slate-800"
              >
                <FiZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* زر الـ Fullscreen */}
          <button
            onClick={toggleFullscreen}
            title={isFullscreen ? 'تصغير النافذة' : 'تكبير النافذة (Full Screen)'}
            className="p-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-400 hover:text-white hover:border-indigo-500 hover:bg-indigo-900/30 transition-all"
          >
            {isFullscreen ? <FiMinimize className="w-4 h-4" /> : <FiMaximize className="w-4 h-4" />}
          </button>

          <Button onClick={handleTest} variant="outline" className="gap-2 text-xs border-slate-700 hover:bg-slate-800 text-slate-300">
            <FiPlay /> تجربة
          </Button>
          <Button
            onClick={handleSave}
            disabled={isSaving}
            className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white gap-2 text-xs font-bold shadow-lg shadow-indigo-600/20"
          >
            {isSaving ? <span className="animate-spin">🌀</span> : <FiSave />}
            استخراج (Deploy)
          </Button>
        </div>
      </div>

      {/* ─── Status Bar ─── */}
      <div className="px-4 py-1.5 bg-slate-900/80 border-t border-slate-800 flex items-center justify-between text-[10px] text-slate-500 flex-shrink-0">
        <span className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse inline-block" />
          {nodes.length} عقدة · {edges.length} ربط
          {executionStrategy !== 'auto' && <span className="text-indigo-400 font-mono">· {executionStrategy}</span>}
        </span>
        <span className="flex items-center gap-3">
          {builderMode === 'advanced' && (
            <>
              <button onClick={handleZoomOut} className="hover:text-white transition-all">−</button>
              <span className="font-mono">Zoom</span>
              <button onClick={handleZoomIn} className="hover:text-white transition-all">+</button>
            </>
          )}
          <button
            onClick={toggleFullscreen}
            className="hover:text-white transition-all flex items-center gap-1"
          >
            {isFullscreen ? <FiMinimize className="w-3 h-3" /> : <FiMaximize className="w-3 h-3" />}
            {isFullscreen ? 'تصغير' : 'Full Screen'}
          </button>
        </span>
      </div>

      {/* Content Body */}
      {builderMode === 'advanced' ? (
        <div className="flex flex-1 h-full overflow-hidden">
          {/* Sidebar */}
          <div className="w-1/4 max-w-[260px] bg-slate-900 border-l border-slate-800 p-4 overflow-y-auto z-10">
            <h3 className="font-bold text-xs text-slate-300 mb-2 flex items-center gap-2">
              <FiBox className="text-indigo-400" /> العُقد المتاحة (Drag & Drop)
            </h3>

            <div className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <Label className="text-[10px] uppercase font-bold text-slate-500">التحكم الجبري والموافقة</Label>
                <SidebarNode type="orchestrator" label="المنسق الذكي" color="bg-slate-950 text-white border-slate-700" />
                <SidebarNode type="start" label="نقطة البداية" color="bg-emerald-600 text-white border-emerald-500" />
                <SidebarNode type="approval" label="🛡️ موافقة بشرية (Approval)" color="bg-gradient-to-r from-amber-600 to-orange-600 text-white border-amber-400" />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] uppercase font-bold text-slate-500">الوكلاء المتوفرون (Agents)</Label>
                {availableAgents.map((agent: any) => (
                  <SidebarNode
                    key={agent.agent_key || agent.id}
                    type={`agent:${agent.agent_key}`}
                    label={agent.display_name}
                    color="bg-indigo-600 text-white border-indigo-400"
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Canvas */}
          <div className="flex-1 h-full relative" ref={reactFlowWrapper}>
            <ReactFlowProvider>
              <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onInit={setReactFlowInstance}
                onDrop={onDrop}
                onDragOver={onDragOver}
                onNodeClick={(_evt, node) => setSelectedNode(node)}
                nodeTypes={nodeTypes}
                fitView
                dir="ltr"
              >
                <Background color="#334155" gap={16} />
                <Controls className="!right-4 !left-auto" />
                <MiniMap className="!right-4 !left-auto !bottom-4 !top-auto !border-2 !border-slate-800 !bg-slate-900 !rounded-xl" />
              </ReactFlow>
            </ReactFlowProvider>
          </div>
        </div>
      ) : (
        /* Simple Mode */
        <div className="flex-1 p-8 overflow-y-auto bg-slate-950">
          <div className="max-w-2xl mx-auto space-y-4">
            <div className="p-4 bg-indigo-950/30 border border-indigo-500/30 rounded-2xl text-xs text-indigo-300 flex items-center justify-between">
              <span>💡 اضغط على أي بطاقة لضبط الأدوات والمهارات المندجة لها صراحةً.</span>
              <button
                onClick={() => addAgentInSimpleMode('approval', true)}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg font-bold flex items-center gap-1"
              >
                <FiShield /> + موافقة بشرية
              </button>
            </div>

            <div className="space-y-3">
              {nodes.map((node, idx) => {
                const isApproval = node.type === 'approval';
                const isSelected = selectedNode?.id === node.id;
                const assignedTools = node.data?.assigned_tools || [];

                return (
                  <div key={node.id} className="relative">
                    <div
                      onClick={() => setSelectedNode(node)}
                      className={`p-4 rounded-xl border flex items-center justify-between shadow-lg cursor-pointer transition-all ${
                        isSelected
                          ? 'border-indigo-500 ring-2 ring-indigo-500/30 bg-slate-900'
                          : isApproval
                          ? 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                          : 'bg-slate-900/80 border-slate-800 text-slate-100 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-slate-800 border border-slate-700 text-xs font-bold flex items-center justify-center text-slate-400">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="font-bold text-sm flex items-center gap-2">
                            {node.data?.label || node.id}
                            {node.data?.execution_mode === 'parallel' && (
                              <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded">⚡ توازي</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                            الأدوات المسندة: {assignedTools.length > 0 ? assignedTools.join(', ') : 'تلقائية الكتالوج'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={(e) => { e.stopPropagation(); setSelectedNode(node); }}
                          className="p-2 text-indigo-400 hover:bg-indigo-500/10 rounded-lg"
                        >
                          <FiSettings className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); removeNodeSimple(node.id); }}
                          className="p-2 text-red-400 hover:bg-red-500/10 rounded-lg"
                        >
                          <FiTrash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-800">
              <label className="text-xs text-slate-400 block mb-2 font-semibold">إضافة وكيل إلى المسار:</label>
              <div className="flex flex-wrap gap-2">
                {availableAgents.map((ag) => (
                  <button
                    key={ag.agent_key || ag.id}
                    onClick={() => addAgentInSimpleMode(ag.agent_key || ag.display_name)}
                    className="text-xs bg-slate-900 hover:bg-indigo-600/30 hover:border-indigo-500 border border-slate-800 px-3 py-2 rounded-xl text-indigo-300 font-medium flex items-center gap-1.5 transition-all"
                  >
                    <FiPlus /> {ag.display_name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ★★★ لوحة إعدادات العقدة الجانبية (Node Settings Drawer) ★★★ */}
      {selectedNode && (
        <div className="absolute top-16 left-4 bottom-4 w-[320px] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-5 z-50 flex flex-col justify-between animate-in slide-in-from-left duration-200">
          <div>
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <div className="flex items-center gap-2 text-slate-100 font-bold text-sm">
                <FiSettings className="w-4 h-4 text-indigo-400" />
                إعدادات العقدة: {selectedNode.data?.label || selectedNode.id}
              </div>
              <button
                onClick={() => setSelectedNode(null)}
                className="p-1 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-slate-800"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* نمط تنفيذ العقدة */}
              <div>
                <label className="text-slate-400 font-semibold block mb-1">نمط التنفيذ في السرب:</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => updateSelectedNodeData('execution_mode', 'auto')}
                    className={`p-2 rounded-xl border font-semibold text-center transition-all ${
                      selectedNode.data?.execution_mode !== 'parallel'
                        ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    🔗 تسلسلي (اعتماد)
                  </button>
                  <button
                    onClick={() => updateSelectedNodeData('execution_mode', 'parallel')}
                    className={`p-2 rounded-xl border font-semibold text-center transition-all ${
                      selectedNode.data?.execution_mode === 'parallel'
                        ? 'bg-amber-600/20 border-amber-500/50 text-amber-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    ⚡ توازي عند البداية
                  </button>
                </div>
              </div>

              {/* الدور داخل السرب */}
              <div>
                <label className="text-slate-400 font-semibold block mb-1">الدور الوظيفي داخل السرب:</label>
                <select
                  value={selectedNode.data?.role_in_swarm || 'data_provider'}
                  onChange={(e) => updateSelectedNodeData('role_in_swarm', e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="data_provider">جالب بيانات (Data Provider)</option>
                  <option value="synthesizer">محلل ومستنتج (Synthesizer)</option>
                  <option value="researcher">باحث خارجي (Researcher)</option>
                  <option value="human_approval">موافقة بشرية (Human Approval)</option>
                  <option value="executor">منفذ أفعال (Executor)</option>
                </select>
              </div>

              {/* 1. المهارات والوعي المعرفي (Skills from DB) */}
              <div>
                <label className="text-slate-400 font-semibold block mb-1">المهارات المعرفية والوعي (سجل ai_skills الحقيقي في DB):</label>
                <div className="space-y-1 max-h-[110px] overflow-y-auto pr-1">
                  {availableSkills.length > 0 ? (
                    availableSkills.map((skill: any, idx: number) => {
                      const assignedSkills = selectedNode.data?.assigned_skills || [];
                      const skillKey = skill.name || skill.id;
                      const isChecked = assignedSkills.includes(skillKey);
                      return (
                        <div
                          key={`${skill.id || skill.name}_${idx}`}
                          onClick={() => {

                            const updated = isChecked
                              ? assignedSkills.filter((s: string) => s !== skillKey)
                              : [...assignedSkills, skillKey];
                            updateSelectedNodeData('assigned_skills', updated);
                          }}
                          className={`p-1.5 rounded-lg border flex items-center justify-between cursor-pointer transition-all ${
                            isChecked
                              ? 'bg-purple-950/40 border-purple-500/40 text-purple-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] bg-purple-900/60 px-1.5 py-0.5 rounded text-purple-300 font-mono">{skill.type || 'SOP'}</span>
                            <span className="font-medium text-[10px]">{skill.name}</span>
                          </div>
                          {isChecked ? <FiCheckSquare className="w-3.5 h-3.5 text-purple-400" /> : <FiSquare className="w-3.5 h-3.5 text-slate-600" />}
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-[10px] text-slate-500 p-2 border border-dashed border-slate-800 rounded">لا توجد مهارات مسجلة في DB بعد</div>
                  )}
                </div>
              </div>

              {/* 2. الأدوات التنفيذية والتصاريح الأمنية (Tools from DB & Handlers) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-400 font-semibold">الأدوات التنفيذية (من ai_skill_functions بـ DB):</label>
                  <span className="text-[9px] text-amber-400 font-mono">Access Follows Task 🛡️</span>
                </div>
                <div className="space-y-1.5 max-h-[180px] overflow-y-auto pr-1">
                  {(availableFunctions.length > 0 ? availableFunctions : EXECUTABLE_TOOLS_LIST).map((tool: any, idx: number) => {
                    const toolId = tool.name || tool.id || `fn_${idx}`;
                    const toolLabel = tool.label || tool.name || tool.id || `وظيفة ${idx + 1}`;
                    const perm = tool.permission || (tool.type === 'internal' ? 'READ_DATABASE' : 'EXECUTE_TOOL');
                    const isChecked = (selectedNode.data?.assigned_tools || []).includes(toolId);

                    return (
                      <div
                        key={`${toolId}_${idx}`}
                        onClick={() => toggleToolForSelectedNode(toolId)}
                        className={`p-2 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                          isChecked
                            ? 'bg-indigo-950/40 border-indigo-500/40 text-indigo-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >

                        <div className="flex items-center gap-2">
                          <span>{tool.icon || '🛠️'}</span>
                          <div className="flex flex-col text-right">
                            <span className="font-bold text-[11px]">{toolLabel}</span>
                            <span className="text-[8px] font-mono text-emerald-400 opacity-80">[{perm}]</span>
                          </div>
                        </div>
                        {isChecked ? <FiCheckSquare className="w-4 h-4 text-indigo-400" /> : <FiSquare className="w-4 h-4 text-slate-600" />}
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>
          </div>

          <button
            onClick={() => setSelectedNode(null)}
            className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold text-xs shadow-lg transition-all mt-3"
          >
            تم وسقّم الإعدادات
          </button>
        </div>
      )}
    </div>
  );
}


function SidebarNode({ type, label, color }: { type: string; label: string; color: string }) {
  const onDragStart = (event: React.DragEvent, nodeType: string, nodeLabel: string) => {
    event.dataTransfer.setData('application/reactflow/type', nodeType);
    event.dataTransfer.setData('application/reactflow/label', nodeLabel);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <div
      className={`p-2.5 border rounded-xl text-xs font-bold cursor-grab active:cursor-grabbing flex items-center justify-center transition-all hover:shadow-md ${color}`}
      onDragStart={(event) => onDragStart(event, type, label)}
      draggable
    >
      {label}
    </div>
  );
}

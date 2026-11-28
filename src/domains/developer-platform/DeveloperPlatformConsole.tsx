'use client';

import React, { useState, useEffect } from 'react';
import {
  DeveloperPlatformService,
  AgentDraft,
  WorkflowDraft,
  SkillDraft,
  SwarmDraft,
  ByokProviderConfig,
  ExportedPackageArtifact,
} from '@/core/developer-platform/developer-platform-service';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import {
  FiCpu, FiPlus, FiCheckCircle, FiAlertCircle, FiActivity, FiLayers,
  FiDollarSign, FiGlobe, FiPackage, FiZap, FiLock, FiServer, FiTrendingUp,
  FiRefreshCw, FiCheck, FiX, FiInfo, FiSliders, FiTerminal, FiKey, FiGitBranch,
  FiShare2, FiShield, FiFileText, FiPlayCircle, FiCode
} from 'react-icons/fi';

export const DeveloperPlatformConsole: React.FC = () => {
  const [activeTab, setActiveTab] = useState<
    'AGENTS' | 'WORKFLOWS' | 'SKILLS' | 'SWARMS' | 'BYOK' | 'PACKAGES'
  >('AGENTS');

  const [agents, setAgents] = useState<AgentDraft[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowDraft[]>([]);
  const [skills, setSkills] = useState<SkillDraft[]>([]);
  const [swarms, setSwarms] = useState<SwarmDraft[]>([]);
  const [byoks, setByoks] = useState<ByokProviderConfig[]>([]);
  const [packages, setPackages] = useState<ExportedPackageArtifact[]>([]);

  // Modals state
  const [showAddAgentModal, setShowAddAgentModal] = useState(false);
  const [showAddWfModal, setShowAddWfModal] = useState(false);
  const [showAddSkillModal, setShowAddSkillModal] = useState(false);
  const [showAddSwarmModal, setShowAddSwarmModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [selectedAgentForExport, setSelectedAgentForExport] = useState<AgentDraft | null>(null);

  // Forms State
  const [agName, setAgName] = useState('');
  const [agDesc, setAgDesc] = useState('');
  const [agModel, setAgModel] = useState('zoon.auto');
  const [agPrompt, setAgPrompt] = useState('');

  const [wfName, setWfName] = useState('');
  const [wfDesc, setWfDesc] = useState('');
  const [wfTopology, setWfTopology] = useState<'SEQUENTIAL' | 'PARALLEL' | 'CONDITIONAL'>('SEQUENTIAL');

  const [skKey, setSkKey] = useState('');
  const [skName, setSkName] = useState('');
  const [skDesc, setSkDesc] = useState('');
  const [skExecType, setSkExecType] = useState<'REST_API' | 'PYTHON_SCRIPT' | 'NODE_FUNCTION'>('PYTHON_SCRIPT');

  const [swName, setSwName] = useState('');
  const [swDesc, setSwDesc] = useState('');
  const [swTopology, setSwTopology] = useState<'HIERARCHICAL' | 'DECENTRALIZED' | 'PIPELINE'>('HIERARCHICAL');

  const [exportPkgName, setExportPkgName] = useState('');
  const [exportVersion, setExportVersion] = useState('1.0.0');

  // BYOK Input State
  const [editingProvider, setEditingProvider] = useState<string | null>(null);
  const [rawApiKey, setRawApiKey] = useState('');

  const refreshData = () => {
    DeveloperPlatformService.init();
    setAgents(DeveloperPlatformService.listAgents());
    setWorkflows(DeveloperPlatformService.listWorkflows());
    setSkills(DeveloperPlatformService.listSkills());
    setSwarms(DeveloperPlatformService.listSwarms());
    setByoks(DeveloperPlatformService.listByokConfigs());
    setPackages(DeveloperPlatformService.listExportedPackages());
  };

  useEffect(() => {
    refreshData();
  }, []);

  const handleSaveAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!agName || !agPrompt) return;
    const newAg = DeveloperPlatformService.saveAgent({
      agent_id: `ag-${Date.now().toString(36)}`,
      name: agName,
      description: agDesc,
      model_id: agModel,
      system_prompt: agPrompt,
      skills: ['sk-invoice-parse'],
      tools: ['tool-pdf-parser'],
      temperature: 0.3,
    });
    toast.success(`تم حفظ الوكيل جديد (${newAg.name}) في Agent Studio 🚀`);
    setAgName('');
    setAgDesc('');
    setAgPrompt('');
    setShowAddAgentModal(false);
    refreshData();
  };

  const handleSaveWorkflow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wfName) return;
    const newWf = DeveloperPlatformService.saveWorkflow({
      workflow_id: `wf-${Date.now().toString(36)}`,
      name: wfName,
      description: wfDesc,
      topology: wfTopology,
      steps: [{ step_id: 'st-1', name: 'الخطوة الأولى تلقائية', action_type: 'AGENT_EXECUTE' }],
    });
    toast.success(`تم إنشاء مسار العمل (${newWf.name}) بنجاح ⚡`);
    setWfName('');
    setWfDesc('');
    setShowAddWfModal(false);
    refreshData();
  };

  const handleSaveSkill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!skKey || !skName) return;
    const newSk = DeveloperPlatformService.saveSkill({
      skill_id: `sk-${Date.now().toString(36)}`,
      skill_key: skKey,
      name: skName,
      description: skDesc,
      execution_type: skExecType,
      input_schema_json: '{}',
      output_schema_json: '{}',
    });
    toast.success(`تم إضافة المهارة (${newSk.name}) في Skill Studio 🛠️`);
    setSkKey('');
    setSkName('');
    setSkDesc('');
    setShowAddSkillModal(false);
    refreshData();
  };

  const handleSaveSwarm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!swName) return;
    const newSw = DeveloperPlatformService.saveSwarm({
      swarm_id: `sw-${Date.now().toString(36)}`,
      name: swName,
      description: swDesc,
      topology: swTopology,
      participating_agent_ids: agents.map((a) => a.agent_id),
      max_recursion_depth: 5,
    });
    toast.success(`تم تشكيل سرب الوكلاء (${newSw.name}) في Swarm Studio 🐝`);
    setSwName('');
    setSwDesc('');
    setShowAddSwarmModal(false);
    refreshData();
  };

  const handleSaveByokKey = (providerId: any) => {
    if (!rawApiKey) return;
    DeveloperPlatformService.updateByokApiKey(providerId, rawApiKey);
    toast.success(`تم حفظ وتشفير مفتاح الـ API لمزود (${providerId}) بنجاح 🔒`);
    setEditingProvider(null);
    setRawApiKey('');
    refreshData();
  };

  const handleExportPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgentForExport || !exportPkgName) return;
    try {
      const pkg = await DeveloperPlatformService.exportAgentPackage({
        agentId: selectedAgentForExport.agent_id,
        packageName: exportPkgName,
        version: exportVersion,
      });
      toast.success(`تم تصدير وتوقيع حزمة الوكيل Ed25519 Signed Package (${pkg.package_name}) بنجاح 📦`);
    } catch (err) {
      toast.error(`فشل التصدير: ${(err as Error).message}`);
    }
    setShowExportModal(false);
    setExportPkgName('');
    setSelectedAgentForExport(null);
    refreshData();
  };

  return (
    <div className="space-y-6 text-slate-100 p-6 bg-slate-950 min-h-screen font-sans" dir="rtl">
      {/* ── HEADER BANNER ── */}
      <div className="p-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 border border-indigo-500/40 rounded-3xl space-y-4 shadow-2xl relative overflow-hidden">
        <div className="flex justify-between items-start flex-wrap gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2">
              <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/40 px-3 py-1 font-bold text-xs">
                💻 ZOON DEVELOPER PLATFORM · E2 Workstation & Studios
              </Badge>
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px] font-mono">
                BYOK Gateway · Ed25519 Exporter
              </Badge>
            </div>
            <h1 className="text-2xl font-black text-white mt-2">
              بيئة استوديوات المطورين وتصميم قدرات الوكلاء والتوقيع الرقمي
            </h1>
            <p className="text-xs text-slate-300 max-w-3xl mt-1 leading-relaxed">
              محطة عمل المطور لبناء وتصحيح وحزم أصول Zoon OS (وكلاء، مسارات، مهارات، أسراب) وتخصيص النماذج وتوقيعها رقمياً بـ Ed25519 قبل النشر في Marketplace.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="p-3 bg-slate-950/80 rounded-2xl border border-slate-800 text-xs font-mono space-y-1">
              <span className="text-slate-400 block text-[10px]">الرصيد التجريبي للمطور:</span>
              <span className="text-emerald-400 font-bold">500 AI Credits</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── STUDIOS NAVIGATION TABS ── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-2 overflow-x-auto">
          <Button
            variant={activeTab === 'AGENTS' ? 'default' : 'ghost'}
            onClick={() => setActiveTab('AGENTS')}
            className={`text-xs font-bold rounded-xl gap-2 ${
              activeTab === 'AGENTS' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400'
            }`}
          >
            <FiCpu /> 1. Agent Studio ({agents.length})
          </Button>

          <Button
            variant={activeTab === 'WORKFLOWS' ? 'default' : 'ghost'}
            onClick={() => setActiveTab('WORKFLOWS')}
            className={`text-xs font-bold rounded-xl gap-2 ${
              activeTab === 'WORKFLOWS' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400'
            }`}
          >
            <FiGitBranch /> 2. Workflow Studio ({workflows.length})
          </Button>

          <Button
            variant={activeTab === 'SKILLS' ? 'default' : 'ghost'}
            onClick={() => setActiveTab('SKILLS')}
            className={`text-xs font-bold rounded-xl gap-2 ${
              activeTab === 'SKILLS' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400'
            }`}
          >
            <FiCode /> 3. Skill Studio ({skills.length})
          </Button>

          <Button
            variant={activeTab === 'SWARMS' ? 'default' : 'ghost'}
            onClick={() => setActiveTab('SWARMS')}
            className={`text-xs font-bold rounded-xl gap-2 ${
              activeTab === 'SWARMS' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400'
            }`}
          >
            <FiShare2 /> 4. Swarm Studio ({swarms.length})
          </Button>

          <Button
            variant={activeTab === 'BYOK' ? 'default' : 'ghost'}
            onClick={() => setActiveTab('BYOK')}
            className={`text-xs font-bold rounded-xl gap-2 ${
              activeTab === 'BYOK' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400'
            }`}
          >
            <FiKey /> 5. BYOK Model Gateway ({byoks.length})
          </Button>

          <Button
            variant={activeTab === 'PACKAGES' ? 'default' : 'ghost'}
            onClick={() => setActiveTab('PACKAGES')}
            className={`text-xs font-bold rounded-xl gap-2 ${
              activeTab === 'PACKAGES' ? 'bg-emerald-600 text-white shadow-lg' : 'text-slate-400'
            }`}
          >
            <FiPackage /> 6. Package Exporter ({packages.length})
          </Button>
        </div>

        {/* ── TAB 1: AGENT STUDIO ── */}
        {activeTab === 'AGENTS' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <FiCpu className="text-indigo-400" /> استوديو تصميم الوكلاء (Agent Studio)
              </h3>
              <Button
                onClick={() => setShowAddAgentModal(true)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl px-4 py-2 gap-1.5"
              >
                <FiPlus /> تصميم وكيل جديد 🤖
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {agents.map((ag) => (
                <Card key={ag.agent_id} className="bg-slate-900 border-slate-800 text-slate-100 rounded-3xl overflow-hidden shadow-xl">
                  <CardHeader className="bg-slate-950 border-b border-slate-800 p-4">
                    <div className="flex justify-between items-center">
                      <span className="font-mono text-xs text-indigo-300 font-bold">{ag.agent_id}</span>
                      <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/30 text-[10px] font-mono">
                        {ag.model_id}
                      </Badge>
                    </div>
                    <h4 className="text-sm font-black text-white mt-1">{ag.name}</h4>
                  </CardHeader>
                  <CardContent className="p-4 space-y-3 text-xs">
                    <p className="text-slate-300 text-[11px] leading-relaxed">{ag.description}</p>
                    <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-[10px] font-mono space-y-1">
                      <span className="text-slate-400 block font-bold">التعليمات السيادية (System Prompt):</span>
                      <p className="text-slate-300 truncate">{ag.system_prompt}</p>
                    </div>
                  </CardContent>
                  <CardFooter className="bg-slate-950 border-t border-slate-800 p-3 flex justify-between">
                    <Button
                      size="sm"
                      onClick={() => {
                        setSelectedAgentForExport(ag);
                        setExportPkgName(`Package - ${ag.name}`);
                        setShowExportModal(true);
                      }}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl gap-1"
                    >
                      <FiPackage /> تصدير وتوقيع الحزمة 📦
                    </Button>
                    <span className="text-[10px] text-slate-500 self-center">Temp: {ag.temperature}</span>
                  </CardFooter>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* ── TAB 2: WORKFLOW STUDIO ── */}
        {activeTab === 'WORKFLOWS' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <FiGitBranch className="text-indigo-400" /> استوديو تصميم مسارات العمل (Workflow Studio)
              </h3>
              <Button
                onClick={() => setShowAddWfModal(true)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl px-4 py-2 gap-1.5"
              >
                <FiPlus /> إنشاء مسار عمل جديد ⚡
              </Button>
            </div>

            <div className="space-y-3">
              {workflows.map((wf) => (
                <div key={wf.workflow_id} className="p-5 bg-slate-900 rounded-3xl border border-slate-800 space-y-3">
                  <div className="flex justify-between items-center">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-indigo-300 font-bold">{wf.workflow_id}</span>
                        <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px] font-bold">
                          {wf.topology}
                        </Badge>
                      </div>
                      <h4 className="text-sm font-black text-white mt-1">{wf.name}</h4>
                    </div>
                    <span className="text-xs text-slate-500 font-mono">{wf.steps.length} خطوات</span>
                  </div>
                  <p className="text-xs text-slate-400">{wf.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── TAB 3: SKILL STUDIO ── */}
        {activeTab === 'SKILLS' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <FiCode className="text-indigo-400" /> استوديو بناء المهارات والأدوات (Skill Studio)
              </h3>
              <Button
                onClick={() => setShowAddSkillModal(true)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl px-4 py-2 gap-1.5"
              >
                <FiPlus /> إدراج مهارة جديدة 🛠️
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {skills.map((sk) => (
                <Card key={sk.skill_id} className="bg-slate-900 border-slate-800 text-slate-100 rounded-3xl overflow-hidden">
                  <CardHeader className="bg-slate-950 border-b border-slate-800 p-4">
                    <div className="flex justify-between items-center">
                      <span className="font-mono text-xs text-purple-300 font-bold">{sk.skill_key}</span>
                      <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/30 text-[10px] font-mono">
                        {sk.execution_type}
                      </Badge>
                    </div>
                    <h4 className="text-sm font-black text-white mt-1">{sk.name}</h4>
                  </CardHeader>
                  <CardContent className="p-4 space-y-2 text-xs">
                    <p className="text-slate-300 text-[11px]">{sk.description}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* ── TAB 4: SWARM STUDIO ── */}
        {activeTab === 'SWARMS' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <FiShare2 className="text-indigo-400" /> استوديو حوكمة أسراب الوكلاء (Swarm Studio)
              </h3>
              <Button
                onClick={() => setShowAddSwarmModal(true)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl px-4 py-2 gap-1.5"
              >
                <FiPlus /> تشكيل سرب جديد 🐝
              </Button>
            </div>

            <div className="space-y-3">
              {swarms.map((sw) => (
                <div key={sw.swarm_id} className="p-5 bg-slate-900 rounded-3xl border border-slate-800 space-y-2">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-purple-300 font-bold">{sw.swarm_id}</span>
                      <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 text-[10px] font-bold">
                        {sw.topology}
                      </Badge>
                    </div>
                  </div>
                  <h4 className="text-sm font-black text-white">{sw.name}</h4>
                  <p className="text-xs text-slate-400">{sw.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── TAB 5: BYOK MODEL GATEWAY ── */}
        {activeTab === 'BYOK' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <FiKey className="text-purple-400" /> تهيئة مفاتيح المزودين وتوجيه النماذج (BYOK Model Gateway)
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {byoks.map((cfg) => (
                <Card key={cfg.provider_id} className="bg-slate-900 border-slate-800 text-slate-100 rounded-3xl overflow-hidden shadow-xl">
                  <CardHeader className="bg-slate-950 border-b border-slate-800 p-4">
                    <div className="flex justify-between items-center">
                      <h4 className="text-sm font-black text-white">{cfg.display_name}</h4>
                      <Badge className={`text-[10px] font-bold ${
                        cfg.is_configured ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' : 'bg-slate-800 text-slate-400'
                      }`}>
                        {cfg.is_configured ? 'CONFIGURED' : 'NOT SET'}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 space-y-3 text-xs">
                    {cfg.api_key_masked && (
                      <div className="p-2.5 bg-slate-950 rounded-xl border border-slate-800 text-[11px] font-mono text-slate-300">
                        Key: {cfg.api_key_masked}
                      </div>
                    )}

                    {editingProvider === cfg.provider_id ? (
                      <div className="space-y-2">
                        <Input
                          type="password"
                          value={rawApiKey}
                          onChange={(e) => setRawApiKey(e.target.value)}
                          placeholder="أدخل مفتاح API الخاص بك (sk-...)"
                          className="bg-slate-950 border-slate-800 text-xs font-mono"
                        />
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => handleSaveByokKey(cfg.provider_id)} className="bg-purple-600 hover:bg-purple-500 text-xs font-bold">
                            حفظ وتشفير Key
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setEditingProvider(null)} className="border-slate-800 text-xs">
                            إلغاء
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditingProvider(cfg.provider_id)}
                        className="w-full border-purple-500/40 text-purple-300 text-xs font-bold"
                      >
                        {cfg.is_configured ? 'تعديل المفتاح (Update Key)' : 'إدخال المفتاح (Set Key)'}
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* ── TAB 6: PACKAGE EXPORTER (Ed25519) ── */}
        {activeTab === 'PACKAGES' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <FiPackage className="text-emerald-400" /> الحزم المصدّرة والموقّعة رقمياً (Ed25519 Signed Packages)
              </h3>
            </div>

            <div className="space-y-3">
              {packages.map((pkg) => (
                <div key={pkg.package_id} className="p-5 bg-slate-900 rounded-3xl border border-slate-800 space-y-3">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-emerald-400 font-bold">{pkg.package_id}</span>
                        <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px] font-mono">
                          v{pkg.version}
                        </Badge>
                      </div>
                      <h4 className="text-sm font-black text-white mt-1">{pkg.package_name}</h4>
                    </div>
                    <span className="text-xs text-slate-500 font-mono">{pkg.exported_at.split('T')[0]}</span>
                  </div>

                  <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-[10px] font-mono text-slate-300 space-y-1">
                    <div>SHA256 Checksum: <span className="text-purple-300">{pkg.sha256_hash}</span></div>
                    <div>Ed25519 Signature: <span className="text-emerald-400">{pkg.ed25519_signature}</span></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── MODAL: EXPORT PACKAGE ── */}
      {showExportModal && selectedAgentForExport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4" dir="rtl">
          <Card className="w-full max-w-lg bg-slate-900 border-slate-800 text-slate-100 shadow-2xl rounded-3xl overflow-hidden">
            <CardHeader className="bg-slate-950 border-b border-slate-800 p-6">
              <CardTitle className="text-lg font-black text-emerald-400 flex items-center gap-2">
                <FiPackage /> تصدير وتوقيع حزمة الوكيل Ed25519
              </CardTitle>
            </CardHeader>
            <form onSubmit={handleExportPackage}>
              <CardContent className="p-6 space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="font-bold text-slate-300">اسم الحزمة المصدّرة:</label>
                  <Input value={exportPkgName} onChange={(e) => setExportPkgName(e.target.value)} className="bg-slate-950 border-slate-800 text-xs" required />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-300">الإصدار (SemVer Version):</label>
                  <Input value={exportVersion} onChange={(e) => setExportVersion(e.target.value)} className="bg-slate-950 border-slate-800 text-xs font-mono" required />
                </div>
              </CardContent>
              <CardFooter className="bg-slate-950 border-t border-slate-800 p-4 flex justify-between">
                <Button type="button" variant="outline" onClick={() => setShowExportModal(false)} className="border-slate-800 text-slate-300">إلغاء</Button>
                <Button type="submit" className="bg-emerald-600 hover:bg-emerald-500 font-bold px-6">توقيع وتوليد الحزمة Ed25519 🚀</Button>
              </CardFooter>
            </form>
          </Card>
        </div>
      )}

      {/* ── MODALS FOR STUDIOS CREATION ── */}
      {showAddAgentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4" dir="rtl">
          <Card className="w-full max-w-lg bg-slate-900 border-slate-800 text-slate-100 shadow-2xl rounded-3xl overflow-hidden">
            <CardHeader className="bg-slate-950 border-b border-slate-800 p-6">
              <CardTitle className="text-lg font-black text-white flex items-center gap-2">
                <FiCpu className="text-indigo-400" /> تصميم وكيل جديد (Agent Studio)
              </CardTitle>
            </CardHeader>
            <form onSubmit={handleSaveAgent}>
              <CardContent className="p-6 space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="font-bold text-slate-300">اسم الوكيل:</label>
                  <Input value={agName} onChange={(e) => setAgName(e.target.value)} placeholder="وكيل التدقيق اللوجستي" className="bg-slate-950 border-slate-800 text-xs" required />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-300">الوصف الوظيفي:</label>
                  <Input value={agDesc} onChange={(e) => setAgDesc(e.target.value)} placeholder="شرح مهمة الوكيل..." className="bg-slate-950 border-slate-800 text-xs" />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-300">نموذج الذكاء الموجه (Model):</label>
                  <select value={agModel} onChange={(e) => setAgModel(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100">
                    <option value="zoon.auto">zoon.auto (التوجيه الآلي الموصى به)</option>
                    <option value="gpt-4o">OpenAI GPT-4o</option>
                    <option value="claude-3-5-sonnet">Anthropic Claude 3.5 Sonnet</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-300">التعليمات السيادية (System Prompt):</label>
                  <textarea value={agPrompt} onChange={(e) => setAgPrompt(e.target.value)} rows={3} placeholder="أنت وكيل متخصص في..." className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200" required />
                </div>
              </CardContent>
              <CardFooter className="bg-slate-950 border-t border-slate-800 p-4 flex justify-between">
                <Button type="button" variant="outline" onClick={() => setShowAddAgentModal(false)} className="border-slate-800 text-slate-300">إلغاء</Button>
                <Button type="submit" className="bg-indigo-600 hover:bg-indigo-500 font-bold px-6">حفظ الوكيل 🤖</Button>
              </CardFooter>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
};

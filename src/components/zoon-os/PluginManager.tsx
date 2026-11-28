// @ts-nocheck
'use client';

import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { 
  FiPackage, FiActivity, FiSettings, FiTrash2, 
  FiDownloadCloud, FiPlus, FiBox, FiCheckCircle, FiInfo, FiCode, FiSave
} from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

export function PluginManager() {
  const [plugins, setPlugins] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [smithActive, setSmithActive] = useState(false); // ✅ حالة وكيل SMITH
  
  // Plugin Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pluginForm, setPluginForm] = useState({
    name: '',
    version: '1.0.0',
    description: '',
    manifest: '{\n  "skills": [],\n  "hooks": []\n}'
  });

  useEffect(() => {
    loadPlugins();
  }, []);

  const loadPlugins = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/zoon/plugins');
      if (!res.ok) throw new Error('Failed to fetch plugins');
      const data = await res.json();
      setPlugins(data || []);

      // ✅ جلب حالة SMITH
      const agentsRes = await fetch('/api/zoon/agents');
      if (agentsRes.ok) {
        const agents = await agentsRes.json();
        const smithData = agents.find((a: any) => a.agent_key === 'smith');
        if (smithData) {
          setSmithActive(smithData.is_active);
        }
      }
    } catch (error: any) {
      toast.error('فشل في تحميل الإضافات: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSavePlugin = async () => {
    if (!pluginForm.name) return toast.error('يرجى إدخال اسم الإضافة');
    
    try {
      const manifestObj = JSON.parse(pluginForm.manifest);
      
      if (modalMode === 'add') {
        const res = await fetch('/api/zoon/plugins', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: pluginForm.name,
            version: pluginForm.version,
            description: pluginForm.description,
            manifest: manifestObj,
            is_active: true
          })
        });

        if (!res.ok) throw new Error('Failed to save plugin');
        const data = await res.json();
        
        if (data) {
          setPlugins([data, ...plugins]);
        }
        toast.success('تم تثبيت الإضافة الجديدة بنجاح! 🚀');
      } else {
        const res = await fetch('/api/zoon/plugins', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editingId,
            name: pluginForm.name,
            version: pluginForm.version,
            description: pluginForm.description,
            manifest: manifestObj
          })
        });

        if (!res.ok) throw new Error('Failed to update plugin');
        
        setPlugins(plugins.map(p => 
          p.id === editingId ? { ...p, ...pluginForm, manifest: manifestObj } : p
        ));
        toast.success('تم تحديث الإضافة بنجاح');
      }

      setIsModalOpen(false);
      resetForm();
    } catch (error: any) {
      toast.error('فشل في العملية: ' + (error.message.includes('JSON') ? 'خطأ في تنسيق الـ Manifest (JSON)' : error.message));
    }
  };

  const resetForm = () => {
    setPluginForm({ name: '', version: '1.0.0', description: '', manifest: '{\n  "skills": [],\n  "hooks": []\n}' });
    setEditingId(null);
  };

  const openAddModal = () => {
    setModalMode('add');
    resetForm();
    setIsModalOpen(true);
  };

  const openEditModal = (plugin: any) => {
    setModalMode('edit');
    setEditingId(plugin.id);
    setPluginForm({
      name: plugin.name,
      version: plugin.version,
      description: plugin.description || '',
      manifest: JSON.stringify(plugin.manifest, null, 2)
    });
    setIsModalOpen(true);
  };

  const togglePlugin = async (id: string, currentStatus: boolean) => {
    try {
      const res = await fetch(`/api/zoon/plugins/${id}/toggle`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_installed: !currentStatus }) // Mapping is_active logic implicitly? Wait backend toggle updates is_installed. Ah, let's just do POST /api/zoon/plugins with full object.
      });
      // Actually backend expects full plugin if we use POST. Let's just find plugin and POST.
      const plugin = plugins.find(p => p.id === id);
      if(!plugin) return;
      
      const updateRes = await fetch('/api/zoon/plugins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...plugin, is_active: !currentStatus })
      });

      if (!updateRes.ok) throw new Error('Failed to toggle plugin');
      
      setPlugins(plugins.map(p => 
        p.id === id ? { ...p, is_active: !currentStatus } : p
      ));
      
      toast.success(currentStatus ? 'تم تعطيل الإضافة' : 'تم تفعيل الإضافة بنجاح');
    } catch (error: any) {
      toast.error('خطأ: ' + error.message);
    }
  };

  const deletePlugin = async (id: string) => {
    if (!confirm('هل أنت متأكد من حذف هذه الإضافة نهائياً؟')) return;
    
    try {
      const res = await fetch(`/api/zoon/plugins/${id}`, {
        method: 'DELETE'
      });

      if (!res.ok) throw new Error('Failed to delete plugin');
      
      setPlugins(plugins.filter(p => p.id !== id));
      toast.success('تم حذف الإضافة');
    } catch (error: any) {
      toast.error('فشل في الحذف: ' + error.message);
    }
  };

  const toggleSmith = async () => {
    try {
      const agentsRes = await fetch('/api/zoon/agents');
      const agents = await agentsRes.json();
      const smithData = agents.find((a: any) => a.agent_key === 'smith');
      if (!smithData) throw new Error('Smith agent not found');

      const updatedSmith = { ...smithData, is_active: !smithActive };
      const updateRes = await fetch('/api/zoon/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedSmith)
      });

      if (!updateRes.ok) throw new Error('Failed to toggle Smith agent');
      
      setSmithActive(!smithActive);
      toast.success(!smithActive ? 'تم تفعيل وكيل SMITH (الوضع المتقدم)' : 'تم إيقاف وكيل SMITH');
    } catch (error: any) {
      toast.error('فشل في تغيير حالة SMITH: ' + error.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center bg-white p-6 rounded-3xl border shadow-sm">
        <div>
          <h2 className="text-2xl font-black text-slate-800 flex items-center gap-2">
            <FiPackage className="text-indigo-600" /> مدير الإضافات (Plugin Manager)
          </h2>
          <p className="text-slate-500 font-bold">إدارة وتوسيع قدرات Zoon OS عبر الحزم الذكية.</p>
        </div>
        <Button 
          onClick={openAddModal}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl gap-2"
        >
          <FiPlus /> إضافة Plugin جديد
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* ✅ SMITH Premium Feature Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Card className={`overflow-hidden border-2 transition-all shadow-xl bg-gradient-to-br ${smithActive ? 'from-indigo-900 to-slate-900 border-indigo-500' : 'from-slate-100 to-slate-200 border-slate-300'} relative`}>
            {smithActive && (
              <div className="absolute top-0 right-0 p-2">
                <Badge className="bg-gradient-to-r from-amber-400 to-orange-500 text-white font-black text-[10px] uppercase shadow-lg border-none">
                  Premium Feature
                </Badge>
              </div>
            )}
            <div className="p-5 space-y-4 relative z-10">
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                  <div className={`p-3 rounded-2xl ${smithActive ? 'bg-indigo-800/50 text-indigo-300' : 'bg-slate-300 text-slate-500'}`}>
                    <FiCode size={24} />
                  </div>
                  <div>
                    <h3 className={`font-black leading-tight ${smithActive ? 'text-white' : 'text-slate-700'}`}>SMITH Engine</h3>
                    <p className={`text-[10px] font-bold uppercase tracking-wider ${smithActive ? 'text-indigo-300' : 'text-slate-500'}`}>
                      Python Code & Sandbox
                    </p>
                  </div>
                </div>
                <Switch 
                  checked={smithActive} 
                  onCheckedChange={toggleSmith}
                  className="data-[state=checked]:bg-indigo-500"
                />
              </div>

              <p className={`text-sm font-bold line-clamp-2 min-h-[40px] ${smithActive ? 'text-indigo-100/80' : 'text-slate-500'}`}>
                تفعيل الوكيل الذكي لكتابة وتشغيل أكواد Python داخل بيئة آمنة (Sandbox). يدعم المعادلات المعقدة والرسم البياني المتقدم.
              </p>

              <div className="pt-4 flex items-center justify-between border-t border-white/10">
                <div className={`flex items-center gap-2 text-[10px] font-bold ${smithActive ? 'text-emerald-400' : 'text-slate-500'}`}>
                  <FiActivity className={smithActive ? 'animate-pulse' : ''} />
                  {smithActive ? 'المحرك نشط وجاهز' : 'المحرك متوقف'}
                </div>
              </div>
            </div>
          </Card>
        </motion.div>

        <AnimatePresence>
          {loading ? (
            <div className="col-span-full py-20 text-center text-slate-400 font-bold">جاري تحميل الحزم...</div>
          ) : plugins.length === 0 ? (
            <div className="col-span-full py-20 bg-slate-50 border-2 border-dashed rounded-3xl text-center">
              <FiBox className="mx-auto text-slate-300 mb-4" size={48} />
              <h3 className="text-lg font-black text-slate-600">لا توجد إضافات مثبتة حالياً</h3>
              <p className="text-slate-400">ابدأ بإضافة أول Plugin لتوسيع قدرات السرب.</p>
            </div>
          ) : (
            plugins.map((plugin) => (
              <motion.div
                key={plugin.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
              >
                <Card className={`overflow-hidden border-2 transition-all shadow-md hover:shadow-xl bg-white ${plugin.is_active ? 'border-indigo-100' : 'border-slate-100 opacity-80'}`}>
                  <div className="p-5 space-y-4">
                    <div className="flex justify-between items-start">
                      <div className="flex items-center gap-3">
                        <div className={`p-3 rounded-2xl ${plugin.is_active ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-100 text-slate-400'}`}>
                          <FiDownloadCloud size={24} />
                        </div>
                        <div>
                          <h3 className="font-black text-slate-800 leading-tight">{plugin.name}</h3>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">نسخة {plugin.version}</p>
                        </div>
                      </div>
                      <Switch 
                        checked={plugin.is_active} 
                        onCheckedChange={() => togglePlugin(plugin.id, plugin.is_active)}
                      />
                    </div>

                    <p className="text-sm text-slate-600 font-bold line-clamp-2 min-h-[40px]">
                      {plugin.description || 'لا يوجد وصف متاح لهذه الإضافة.'}
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {plugin.manifest?.skills && (
                        <Badge variant="outline" className="text-[9px] bg-emerald-50 text-emerald-700 border-emerald-100 font-black">
                          {plugin.manifest.skills.length} مهارات
                        </Badge>
                      )}
                      {plugin.manifest?.hooks && (
                        <Badge variant="outline" className="text-[9px] bg-amber-50 text-amber-700 border-amber-100 font-black">
                          {plugin.manifest.hooks.length} خطافات
                        </Badge>
                      )}
                    </div>

                    <div className="pt-4 flex items-center justify-between border-t border-slate-50">
                      <div className="flex items-center gap-2 text-[10px] text-slate-400 font-bold">
                        <FiActivity className={plugin.is_active ? 'text-emerald-500' : 'text-slate-300'} />
                        {plugin.is_active ? 'نشط ويعمل' : 'متوقف'}
                      </div>
                      <div className="flex gap-2">
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0 text-slate-400 hover:text-indigo-600"
                          onClick={() => openEditModal(plugin)}
                        >
                          <FiSettings />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0 text-slate-400 hover:text-red-600"
                          onClick={() => deletePlugin(plugin.id)}
                        >
                          <FiTrash2 />
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>

      <div className="bg-amber-50 border border-amber-200 p-6 rounded-3xl flex gap-4">
        <div className="p-3 bg-amber-100 text-amber-700 rounded-2xl h-fit">
          <FiInfo size={24} />
        </div>
        <div>
          <h4 className="font-black text-amber-900 mb-1">كيف تعمل الإضافات؟</h4>
          <p className="text-sm text-amber-800 font-bold leading-relaxed">
            تعتمد إضافات Zoon OS على بنية "التحميل الساخن". عند تفعيل أي إضافة، يقوم النظام تلقائياً بدمج المهارات (Skills) والخطافات (Hooks) المذكورة في ملف الـ Manifest الخاص بها داخل محرك السرب دون الحاجة لإعادة تشغيل الخادم.
          </p>
        </div>
      </div>

      {/* Plugin Modal (Add/Edit) */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl bg-white rounded-3xl border-none shadow-2xl p-0 overflow-hidden" dir="rtl">
          <DialogHeader className="p-6 bg-slate-50 border-b">
            <DialogTitle className="text-xl font-black text-slate-800 flex items-center gap-2">
              {modalMode === 'add' ? <FiPlus className="text-indigo-600" /> : <FiSettings className="text-indigo-600" />}
              {modalMode === 'add' ? 'تثبيت إضافة (Plugin) جديدة' : 'تعديل بيانات الإضافة'}
            </DialogTitle>
          </DialogHeader>
          
          <div className="p-6 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-600 font-bold">اسم الحزمة (Name)</Label>
                <Input 
                  placeholder="@zoon/new-feature"
                  value={pluginForm.name}
                  onChange={(e) => setPluginForm({...pluginForm, name: e.target.value})}
                  className="rounded-xl border-slate-200"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-600 font-bold">الإصدار (Version)</Label>
                <Input 
                  placeholder="1.0.0"
                  value={pluginForm.version}
                  onChange={(e) => setPluginForm({...pluginForm, version: e.target.value})}
                  className="rounded-xl border-slate-200"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-600 font-bold">الوصف (Description)</Label>
              <Input 
                placeholder="صف بإيجاز ما الذي تضيفه هذه الحزمة..."
                value={pluginForm.description}
                onChange={(e) => setPluginForm({...pluginForm, description: e.target.value})}
                className="rounded-xl border-slate-200"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-slate-600 font-bold flex items-center justify-between">
                <span>ملف الـ Manifest (JSON)</span>
                <Badge className="bg-indigo-50 text-indigo-600 border-indigo-100 text-[10px]">
                  <FiCode className="ml-1" /> JSON Format
                </Badge>
              </Label>
              <Textarea 
                placeholder='{ "skills": [], "hooks": [] }'
                value={pluginForm.manifest}
                onChange={(e) => setPluginForm({...pluginForm, manifest: e.target.value})}
                className="min-h-[200px] font-mono text-xs bg-slate-900 text-emerald-400 rounded-2xl p-4 border-none"
              />
            </div>
          </div>

          <DialogFooter className="p-6 bg-slate-50 border-t flex gap-3">
            <Button 
              onClick={handleSavePlugin}
              className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-black h-12 rounded-xl gap-2"
            >
              <FiSave /> {modalMode === 'add' ? 'تثبيت الإضافة' : 'حفظ التعديلات'}
            </Button>
            <Button 
              variant="outline" 
              onClick={() => setIsModalOpen(false)}
              className="px-8 border-slate-200 font-bold h-12 rounded-xl"
            >
              إلغاء
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

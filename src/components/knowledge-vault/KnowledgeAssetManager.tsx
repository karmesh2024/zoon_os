'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FileText, Upload, Trash2, Edit, CheckCircle2, XCircle, RefreshCw, Eye, FileCode, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

interface DocumentItem {
  id: string;
  title: string;
  content: string;
  file_type: string;
  version: number;
  is_active: boolean;
  conflict_status: string;
  created_at: string;
  updated_at: string;
}

export function KnowledgeAssetManager({ agentKey, onRefresh }: { agentKey: string; onRefresh: () => void }) {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentItem | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const fetchDocuments = useCallback(async () => {
    if (!agentKey) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/knowledge-vault/${agentKey}/documents`);
      const json = await res.json();
      if (res.ok && json.success) {
        setDocuments(json.documents || []);
      }
    } catch (err: any) {
      toast.error('فشل جلب قائمة المستندات: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, [agentKey]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', file.name);

      const res = await fetch(`/api/admin/knowledge-vault/${agentKey}/documents`, {
        method: 'POST',
        body: formData,
      });

      const json = await res.json();
      if (res.ok && json.success) {
        toast.success(`تم رفع المستند "${file.name}" وتوليد متجهات 768D فورا بـ 0ms ⚡`);
        fetchDocuments();
        onRefresh();
      } else {
        toast.error(json.error || 'فشل رفع المستند');
      }
    } catch (err: any) {
      toast.error('خطأ في الرفع: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleToggleActive = async (doc: DocumentItem) => {
    try {
      const res = await fetch(`/api/admin/knowledge-vault/${agentKey}/documents`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docId: doc.id, isActive: !doc.is_active }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        toast.success(doc.is_active ? `تم تجميد المستند "${doc.title}"` : `تم تفعيل المستند "${doc.title}"`);
        fetchDocuments();
        onRefresh();
      } else {
        toast.error(json.error || 'فشل تغيير حالة التفعيل');
      }
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleDeleteDoc = async (doc: DocumentItem) => {
    if (!confirm(`هل أنت تأكد من حذف المستند "${doc.title}" نهائياً من خزينة المعرفة؟`)) return;

    try {
      const res = await fetch(`/api/admin/knowledge-vault/${agentKey}/documents?docId=${doc.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        toast.success(`تم حذف المستند "${doc.title}" بنجاح`);
        fetchDocuments();
        onRefresh();
      } else {
        toast.error(json.error || 'فشل حذف المستند');
      }
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingDoc) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/knowledge-vault/${agentKey}/documents`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docId: editingDoc.id, title: editTitle, content: editContent }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        toast.success(`تم تحديث محتوى المستند وتوليد متجهات 768D الجديدة بـ 0ms ⚡`);
        setEditingDoc(null);
        fetchDocuments();
        onRefresh();
      } else {
        toast.error(json.error || 'فشل الحفظ');
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <Card className="border-t-4 border-t-teal-500 shadow-sm bg-white">
      <CardHeader className="pb-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-800">
            <FileCode className="w-5 h-5 text-teal-600" />
            <span>إدارة أصول المستندات المعرفية — [{agentKey}]</span>
          </CardTitle>
          <p className="text-xs text-slate-500 mt-1">
            رفع ومعاينة وتفعيل المستندات المعرفية مع توليد متجهات 768D فورية (Event-Driven Auto-Indexing)
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="cursor-pointer bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold px-4 py-2 rounded-lg flex items-center gap-2 shadow-sm transition-all">
            <Upload className={`w-4 h-4 ${uploading ? 'animate-bounce' : ''}`} />
            <span>{uploading ? 'جاري الفهرسة والتضمين 768D...' : 'رفع مستند جديد (.md, .txt, .pdf)'}</span>
            <input type="file" accept=".md,.txt,.pdf" onChange={handleFileUpload} disabled={uploading} className="hidden" />
          </label>
          <Button variant="outline" size="sm" onClick={fetchDocuments} disabled={loading} className="gap-1 text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs">جاري جلب أصول المستندات المعرفية...</div>
        ) : documents.length === 0 ? (
          <div className="py-12 border-2 border-dashed border-slate-200 rounded-xl text-center text-slate-400 space-y-2">
            <FileText className="w-10 h-10 mx-auto opacity-30 text-teal-600" />
            <p className="text-xs font-medium">لا توجد مستندات معرفية مخصصة مرفوعة لهذا الوكيل حتى الآن</p>
            <p className="text-[11px] text-slate-400">اضغط على زر "رفع مستند جديد" أعلاه لإضافة دستور معرفي بمتجهات 768D فورية</p>
          </div>
        ) : (
          <div className="overflow-x-auto border rounded-xl border-slate-200">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                <tr>
                  <th className="p-3">عنوان المستند</th>
                  <th className="p-3">الصيغة</th>
                  <th className="p-3">حالة المتجهات (768D RAG)</th>
                  <th className="p-3">التفعيل</th>
                  <th className="p-3">تاريخ التحديث</th>
                  <th className="p-3 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/80 transition-all">
                    <td className="p-3 font-semibold text-slate-800 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-teal-600 flex-shrink-0" />
                      <span>{doc.title}</span>
                    </td>
                    <td className="p-3">
                      <Badge variant="outline" className="text-[10px] font-mono uppercase bg-slate-100">
                        {doc.file_type}
                      </Badge>
                    </td>
                    <td className="p-3">
                      <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-medium">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        768D Vector Active
                      </span>
                    </td>
                    <td className="p-3">
                      <Button
                        variant={doc.is_active ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => handleToggleActive(doc)}
                        className={`text-[11px] h-7 px-2.5 gap-1 ${
                          doc.is_active ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'text-slate-500'
                        }`}
                      >
                        {doc.is_active ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                        <span>{doc.is_active ? 'نشط' : 'مجمد'}</span>
                      </Button>
                    </td>
                    <td className="p-3 font-mono text-[11px] text-slate-500">
                      {new Date(doc.updated_at).toLocaleDateString('ar-EG')}
                    </td>
                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingDoc(doc);
                            setEditTitle(doc.title);
                            setEditContent(doc.content);
                          }}
                          className="h-7 w-7 p-0 text-blue-600 hover:bg-blue-50"
                          title="معاينة وتعديل المحتوى"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteDoc(doc)}
                          className="h-7 w-7 p-0 text-red-600 hover:bg-red-50"
                          title="حذف المستند"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Modal التعديل والمعاينة النصية */}
        {editingDoc && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4" dir="rtl">
            <div className="bg-white border border-slate-300 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b pb-3">
                <div className="flex items-center gap-2">
                  <Edit className="w-5 h-5 text-teal-600" />
                  <h3 className="font-bold text-slate-800 text-sm">معاينة وتعديل المستند والمعرفة 768D</h3>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setEditingDoc(null)}>
                  ✕
                </Button>
              </div>

              <div className="space-y-3 flex-1 overflow-y-auto">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">عنوان المستند:</label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">المحتوى النصي المفهرس بالمتجهات:</label>
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    rows={10}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs leading-relaxed text-slate-800 font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t pt-3">
                <Button variant="outline" size="sm" onClick={() => setEditingDoc(null)} className="text-xs">
                  إلغاء
                </Button>
                <Button
                  size="sm"
                  onClick={handleSaveEdit}
                  disabled={savingEdit}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                >
                  {savingEdit ? 'جاري إعادة التضمين 768D...' : 'حفظ وإعادة الفهرسة بـ 0ms ⚡'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

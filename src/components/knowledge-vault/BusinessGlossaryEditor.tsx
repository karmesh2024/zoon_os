'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { BookOpen, Plus, Trash2, Edit, CheckCircle2, XCircle, RefreshCw, Database, Tag } from 'lucide-react';
import { toast } from 'sonner';

interface GlossaryItem {
  id: string;
  agent_key: string;
  term: string;
  synonyms: string[];
  maps_to_table: string;
  maps_to_column: string;
  query_type: 'aggregate' | 'list';
  aggregation_fn: string;
  default_filter?: string;
  is_active: boolean;
  updated_at: string;
}

export function BusinessGlossaryEditor({ agentKey, onRefresh }: { agentKey: string; onRefresh: () => void }) {
  const [items, setItems] = useState<GlossaryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItem, setEditingItem] = useState<GlossaryItem | null>(null);

  // Form states
  const [term, setTerm] = useState('');
  const [synonymsText, setSynonymsText] = useState('');
  const [mapsToTable, setMapsToTable] = useState('');
  const [mapsToColumn, setMapsToColumn] = useState('');
  const [queryType, setQueryType] = useState<'aggregate' | 'list'>('aggregate');
  const [aggregationFn, setAggregationFn] = useState('SUM');
  const [defaultFilter, setDefaultFilter] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchGlossary = useCallback(async () => {
    if (!agentKey) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/knowledge-vault/${agentKey}/glossary`);
      const json = await res.json();
      if (res.ok && json.success) {
        setItems(json.items || []);
      }
    } catch (err: any) {
      toast.error('فشل جلب القاموس التجاري: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, [agentKey]);

  useEffect(() => {
    fetchGlossary();
  }, [fetchGlossary]);

  const resetForm = () => {
    setTerm('');
    setSynonymsText('');
    setMapsToTable('');
    setMapsToColumn('');
    setQueryType('aggregate');
    setAggregationFn('SUM');
    setDefaultFilter('');
    setEditingItem(null);
  };

  const handleOpenAdd = () => {
    resetForm();
    setShowAddModal(true);
  };

  const handleOpenEdit = (item: GlossaryItem) => {
    setEditingItem(item);
    setTerm(item.term);
    setSynonymsText((item.synonyms || []).join(', '));
    setMapsToTable(item.maps_to_table);
    setMapsToColumn(item.maps_to_column);
    setQueryType(item.query_type || 'aggregate');
    setAggregationFn(item.aggregation_fn || 'SUM');
    setDefaultFilter(item.default_filter || '');
    setShowAddModal(true);
  };

  const handleSave = async () => {
    if (!term.trim() || !mapsToTable.trim() || !mapsToColumn.trim()) {
      toast.error('يرجى ملء الكلمة التجاري، الجدول المستهدف، والعمود المستهدف');
      return;
    }

    setSaving(true);
    try {
      const synonyms = synonymsText
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      if (!synonyms.includes(term.trim())) synonyms.unshift(term.trim());

      const payload = {
        term: term.trim(),
        synonyms,
        mapsToTable: mapsToTable.trim(),
        mapsToColumn: mapsToColumn.trim(),
        queryType,
        aggregationFn,
        defaultFilter: defaultFilter.trim() || null,
      };

      const url = `/api/admin/knowledge-vault/${agentKey}/glossary`;
      const method = editingItem ? 'PATCH' : 'POST';
      const bodyPayload = editingItem ? { itemId: editingItem.id, ...payload } : payload;

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        toast.success(editingItem ? 'تم تحديث المصطلح التجاري بنجاح' : 'تم إضافة المصطلح التجاري وإرسال إشارة الكاش ⚡');
        setShowAddModal(false);
        resetForm();
        fetchGlossary();
        onRefresh();
      } else {
        toast.error(json.error || 'فشل حفظ المصطلح');
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: GlossaryItem) => {
    try {
      const res = await fetch(`/api/admin/knowledge-vault/${agentKey}/glossary`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: item.id, isActive: !item.is_active }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        toast.success(item.is_active ? `تم تجميد المصطلح "${item.term}"` : `تم تفعيل المصطلح "${item.term}"`);
        fetchGlossary();
        onRefresh();
      }
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleDelete = async (item: GlossaryItem) => {
    if (!confirm(`هل أنت تأكد من حذف المصطلح التجاري "${item.term}" من القاموس؟`)) return;
    try {
      const res = await fetch(`/api/admin/knowledge-vault/${agentKey}/glossary?itemId=${item.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        toast.success(`تم حذف المصطلح "${item.term}" بنجاح`);
        fetchGlossary();
        onRefresh();
      }
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <Card className="border-t-4 border-t-purple-600 shadow-sm bg-white" dir="rtl">
      <CardHeader className="pb-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-800">
            <BookOpen className="w-5 h-5 text-purple-600" />
            <span>محرر القاموس التجاري والأمثلة (Business Glossary & Few-Shot) — [{agentKey}]</span>
          </CardTitle>
          <p className="text-xs text-slate-500 mt-1">
            ترجمة مفردات الموظفين اليومية إلى استعلامات تقنية آمنة بدون كود مع تمييز القوائم عن التجميع المالي
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            onClick={handleOpenAdd}
            size="sm"
            className="bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold gap-2 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            إضافة مصطلح تجاري جديد +
          </Button>
          <Button variant="outline" size="sm" onClick={fetchGlossary} disabled={loading} className="gap-1 text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs">جاري جلب القاموس التجاري...</div>
        ) : items.length === 0 ? (
          <div className="py-12 border-2 border-dashed border-slate-200 rounded-xl text-center text-slate-400 space-y-2">
            <BookOpen className="w-10 h-10 mx-auto opacity-30 text-purple-600" />
            <p className="text-xs font-medium text-slate-600">لا توجد مصطلحات تجارية مسجلة بهذا القاموس بعد</p>
            <p className="text-[11px] text-slate-400">اضغط على زر "إضافة مصطلح تجاري جديد" أعلاه لترجمة لغة الموظفين اليومية إلى بيانات</p>
          </div>
        ) : (
          <div className="overflow-x-auto border rounded-xl border-slate-200">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                <tr>
                  <th className="p-3">المصطلح التجاري</th>
                  <th className="p-3">المرادفات والشهرة</th>
                  <th className="p-3">الجدول والعمود المستهدف</th>
                  <th className="p-3">نوع الاستعلام والتجميع</th>
                  <th className="p-3">التفعيل</th>
                  <th className="p-3 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-all">
                    <td className="p-3 font-extrabold text-slate-900 flex items-center gap-2">
                      <Tag className="w-4 h-4 text-purple-600 flex-shrink-0" />
                      <span>{item.term}</span>
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        {(item.synonyms || []).map((s, idx) => (
                          <Badge key={idx} variant="outline" className="text-[10px] bg-purple-50 text-purple-700 border-purple-200">
                            {s}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="p-3">
                      <span className="font-mono text-xs text-slate-800 font-semibold flex items-center gap-1">
                        <Database className="w-3.5 h-3.5 text-slate-400" />
                        {item.maps_to_table}.{item.maps_to_column}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="space-y-0.5">
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-bold ${
                            item.query_type === 'aggregate'
                              ? 'bg-amber-50 text-amber-800 border-amber-300'
                              : 'bg-blue-50 text-blue-800 border-blue-300'
                          }`}
                        >
                          {item.query_type === 'aggregate' ? `تجمعي: ${item.aggregation_fn}` : 'قائمة (LIMIT 30)'}
                        </Badge>
                        {item.default_filter && (
                          <p className="text-[10px] font-mono text-slate-400 truncate max-w-[180px]" title={item.default_filter}>
                            Filter: {item.default_filter}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="p-3">
                      <Button
                        variant={item.is_active ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => handleToggleActive(item)}
                        className={`text-[11px] h-7 px-2.5 gap-1 ${
                          item.is_active ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'text-slate-500'
                        }`}
                      >
                        {item.is_active ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                        <span>{item.is_active ? 'نشط' : 'مجمد'}</span>
                      </Button>
                    </td>
                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenEdit(item)}
                          className="h-7 w-7 p-0 text-blue-600 hover:bg-blue-50"
                          title="تعديل المصطلح"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(item)}
                          className="h-7 w-7 p-0 text-red-600 hover:bg-red-50"
                          title="حذف المصطلح"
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

        {/* Modal الإضافة / التعديل */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white border border-slate-300 rounded-2xl max-w-xl w-full flex flex-col shadow-2xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                  <Tag className="w-4 h-4 text-purple-600" />
                  {editingItem ? 'تعديل المصطلح التجاري' : 'إضافة مصطلح تجاري جديد لـ Layer 2'}
                </h3>
                <Button variant="ghost" size="sm" onClick={() => setShowAddModal(false)}>
                  ✕
                </Button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">الكلمة التجارية (Term):</label>
                  <input
                    type="text"
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    placeholder="مثال: مبيعات، ديون متأخرة، مخزون"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">المرادفات والشهرة (مفصولة بفواصل):</label>
                  <input
                    type="text"
                    value={synonymsText}
                    onChange={(e) => setSynonymsText(e.target.value)}
                    placeholder="مثال: إيرادات، فواتير المبيعات، sales"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">الجدول المستهدف (Table):</label>
                    <input
                      type="text"
                      value={mapsToTable}
                      onChange={(e) => setMapsToTable(e.target.value)}
                      placeholder="sales_invoices"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">العمود المستهدف (Column):</label>
                    <input
                      type="text"
                      value={mapsToColumn}
                      onChange={(e) => setMapsToColumn(e.target.value)}
                      placeholder="total_amount"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono text-slate-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">نوع الاستعلام (Query Type):</label>
                    <select
                      value={queryType}
                      onChange={(e) => setQueryType(e.target.value as any)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 font-medium"
                    >
                      <option value="aggregate">تجمعي (Aggregate SUM/COUNT)</option>
                      <option value="list">قائمة تفصيلية (List LIMIT 30)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">دالة التجميع (Aggregation):</label>
                    <select
                      value={aggregationFn}
                      onChange={(e) => setAggregationFn(e.target.value)}
                      disabled={queryType === 'list'}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 font-medium disabled:opacity-50"
                    >
                      <option value="SUM">SUM (المجموع الإجمالي)</option>
                      <option value="COUNT">COUNT (العدد)</option>
                      <option value="AVG">AVG (المتوسط)</option>
                      <option value="MAX">MAX (الأقصى)</option>
                      <option value="MIN">MIN (الأدنى)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">التصفية الإضافية الاختيارية (Filter):</label>
                  <input
                    type="text"
                    value={defaultFilter}
                    onChange={(e) => setDefaultFilter(e.target.value)}
                    placeholder="مثال: status = 'unpaid' AND due_date < NOW()"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono text-slate-800"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t pt-3">
                <Button variant="outline" size="sm" onClick={() => setShowAddModal(false)} className="text-xs">
                  إلغاء
                </Button>
                <Button
                  size="sm"
                  onClick={handleSave}
                  disabled={saving}
                  className="bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
                >
                  {saving ? 'جاري الحفظ والبث...' : 'حفظ المصطلح وإرسال إشارة الكاش ⚡'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

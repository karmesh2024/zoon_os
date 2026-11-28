'use client';

import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Settings, Save, RotateCcw, Info } from 'lucide-react';
import { toast } from 'sonner';

interface RagSettingsPanelProps {
  agent: string;
  currentThreshold: number;
  recommendedThreshold: number;
  needsUpdate: boolean;
  onUpdate: (agentKey: string) => void;
}

export function RagSettingsPanel({
  agent,
  currentThreshold,
  recommendedThreshold,
  needsUpdate,
  onUpdate,
}: RagSettingsPanelProps) {
  const [threshold, setThreshold] = useState(currentThreshold);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/knowledge-vault/${agent}/rag`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threshold }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'فشل حفظ الإعدادات');
      }

      if (data.warning) {
        toast.warning(data.warning);
      } else {
        toast.success(`تم تحديث RAG Threshold بنجاح إلى ${threshold.toFixed(2)} وإبطال الكاش المباشر`);
      }
      onUpdate(agent);
    } catch (err: any) {
      toast.error(err?.message || 'فشل التحديث');
    } finally {
      setSaving(false);
    }
  };

  const getThresholdColor = (val: number) => {
    if (val < 0.60) return 'destructive';
    if (val < 0.70) return 'secondary';
    return 'default';
  };

  const getThresholdLabel = (val: number) => {
    if (val < 0.55) return 'تساهل عالٍ — غير موصى به للبيانات المالية';
    if (val < 0.65) return 'منخفض — مقبول للأدوار العامة والبحث';
    if (val < 0.75) return 'موصى به — مناسب للأدوار الحسابية والجردية';
    return 'صارم جداً — دقة استرجاع عالية';
  };

  return (
    <Card className="border-t-4 border-t-purple-500 shadow-sm bg-white">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base font-bold text-slate-800">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-purple-500" />
            <span>إعدادات RAG ومطابقة المعرفة — [{agent}]</span>
          </div>
          {needsUpdate && (
            <Badge variant="destructive" className="text-xs">
              ⚠️ يحتاج تحديث للمستوى الآمن (0.75)
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
          {/* Slider */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">عتبة المطابقة (RAG Threshold):</span>
              <div className="flex items-center gap-2">
                <Badge variant={getThresholdColor(threshold) as any} className="font-mono text-sm px-2.5">
                  {threshold.toFixed(2)}
                </Badge>
              </div>
            </div>

            <input
              type="range"
              min={0.30}
              max={0.95}
              step={0.05}
              value={threshold}
              onChange={(e) => setThreshold(parseFloat(e.target.value))}
              className="w-full accent-purple-600 cursor-pointer h-2 bg-slate-200 rounded-lg"
            />

            <div className="flex justify-between text-[10px] text-slate-400 font-mono">
              <span>0.30 (عام)</span>
              <span>0.65 (مقبول)</span>
              <span>0.75 (مالي موصى به)</span>
              <span>0.95 (صارم)</span>
            </div>

            <p className="text-xs text-slate-600 font-medium">
              🏷️ الحالة الحالية: <span className="text-purple-700 font-bold">{getThresholdLabel(threshold)}</span>
            </p>
          </div>

          {/* Info & Save Actions */}
          <div className="space-y-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
            <div className="flex items-start gap-2.5 text-xs text-slate-600">
              <Info className="w-4 h-4 text-purple-600 flex-shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                عند حفظ القيمة، يتم تحديث الداتابيز مباشرة وتطبيق دالة الـ RAG التكيفية مع التراجع المرن عند الشح، بالإضافة لإبطال الكاش المخبأ في الذاكرة فورياً.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <Button
                onClick={handleSave}
                disabled={saving}
                className="bg-purple-600 hover:bg-purple-700 text-white gap-2 text-xs font-semibold px-4"
              >
                <Save className="w-4 h-4" />
                {saving ? 'جاري الحفظ وإبطال الكاش...' : 'حفظ القيمة وإبطال الكاش'}
              </Button>
              {threshold !== recommendedThreshold && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setThreshold(recommendedThreshold)}
                  className="gap-1 text-xs text-slate-600"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  تعيين القيمة الموصى بها (0.75)
                </Button>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

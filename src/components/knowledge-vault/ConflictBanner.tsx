'use client';

import React, { useState } from 'react';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { AlertTriangle, ShieldAlert, ChevronDown, ChevronUp, Zap, SearchIcon, Brain } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Conflict {
  severity: 'warning' | 'blocked';
  globalExcerpt: string;
  roleExcerpt: string;
  recommendation: string;
  sourceTier?: string;
  detectedBy?: 'regex' | 'semantic' | 'llm';
}

function DetectedByBadge({ tier }: { tier?: string }) {
  if (!tier) return null;
  if (tier === 'regex') {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
        <Zap className="w-2.5 h-2.5 text-amber-500" />
        فُحص بواسطة: Regex (فوري)
      </span>
    );
  }
  if (tier === 'semantic') {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
        <SearchIcon className="w-2.5 h-2.5 text-blue-500" />
        فُحص بواسطة: Semantic Vector
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
      <Brain className="w-2.5 h-2.5 text-purple-500" />
      فُحص بواسطة: LLM Judge
    </span>
  );
}

export function ConflictBanner({ conflicts }: { conflicts: Conflict[] }) {
  const [expanded, setExpanded] = useState(true);

  if (!conflicts || conflicts.length === 0) return null;

  const blocked  = conflicts.filter((c) => c.severity === 'blocked');
  const warnings = conflicts.filter((c) => c.severity === 'warning');

  return (
    <div className="space-y-3">
      {/* ── تعارضات محظورة ── */}
      {blocked.length > 0 && (
        <Alert className="border-2 border-red-500 bg-red-50/90 shadow-sm">
          <ShieldAlert className="h-5 w-5 text-red-600" />
          <div className="flex items-center justify-between">
            <AlertTitle className="text-red-900 font-bold text-sm flex items-center gap-2">
              🚨 تعارض محظور صريح ({blocked.length}) — يجب المعالجة قبل النشر
            </AlertTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setExpanded(!expanded)}
              className="text-red-700 hover:bg-red-100/80 h-8 px-2"
            >
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </Button>
          </div>
          {expanded && (
            <AlertDescription className="text-red-800 mt-3 space-y-3">
              {blocked.map((c, i) => (
                <div key={i} className="bg-white border border-red-200 p-3 rounded-lg text-xs space-y-2 shadow-xs">
                  {/* Badge مستوى الكشف */}
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-500 font-medium">التعارض #{i + 1}</span>
                    <DetectedByBadge tier={c.detectedBy} />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <span className="font-bold text-red-900 block text-[11px] mb-1">
                        📜 الدستور العام (Global Constitution):
                      </span>
                      <p className="text-xs bg-red-50 p-2 rounded border border-red-100 text-red-800 font-mono">
                        "{c.globalExcerpt}"
                      </p>
                    </div>
                    <div>
                      <span className="font-bold text-red-900 block text-[11px] mb-1">
                        📝 توجيه الوكيل الحالي (Role Directive):
                      </span>
                      <p className="text-xs bg-red-50 p-2 rounded border border-red-100 text-red-800 font-mono">
                        "{c.roleExcerpt}"
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 text-xs text-slate-700 bg-amber-50 border border-amber-200 p-2 rounded">
                    <span>💡</span>
                    <span className="font-medium">{c.recommendation}</span>
                  </div>
                </div>
              ))}
            </AlertDescription>
          )}
        </Alert>
      )}

      {/* ── تحذيرات ── */}
      {warnings.length > 0 && (
        <Alert className="border border-amber-400 bg-amber-50/90 shadow-sm">
          <AlertTriangle className="h-5 w-5 text-amber-600" />
          <AlertTitle className="text-amber-900 font-bold text-sm">
            ⚠️ تنبيهات موصى بمراجعتها ({warnings.length})
          </AlertTitle>
          <AlertDescription className="text-amber-800 mt-2 space-y-2 text-xs">
            {warnings.map((c, i) => (
              <div key={i} className="bg-white border border-amber-200 p-2.5 rounded-lg space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-slate-500">تنبيه #{i + 1}</span>
                  <DetectedByBadge tier={c.detectedBy} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div>
                    <span className="font-bold text-[11px] text-amber-900 block">الدستور العام:</span>
                    <p className="text-[11px] italic text-slate-700">"{c.globalExcerpt}"</p>
                  </div>
                  <div>
                    <span className="font-bold text-[11px] text-amber-900 block">توجيه الوكيل:</span>
                    <p className="text-[11px] italic text-slate-700">"{c.roleExcerpt}"</p>
                  </div>
                </div>
                {c.recommendation && (
                  <p className="text-[11px] text-slate-600 bg-slate-50 p-1.5 rounded">💡 {c.recommendation}</p>
                )}
              </div>
            ))}
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}

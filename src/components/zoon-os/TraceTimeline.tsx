// @ts-nocheck
'use client';

import React from 'react';
import { CheckCircle2, Clock, Cpu, AlertTriangle, UserCheck } from 'lucide-react';

interface TraceStep {
  agent: string;
  action: string;
  status: 'done' | 'pending' | 'failed';
  duration: number;
  timestamp: string;
  output?: any;
}

interface TraceTimelineProps {
  steps: TraceStep[];
}

const agentIcons: Record<string, any> = {
  orchestrator: <Cpu className="w-4 h-4" />,
  accounting: <div className="text-[10px] font-bold">💰</div>,
  inventory: <div className="text-[10px] font-bold">📦</div>,
  reports: <div className="text-[10px] font-bold">📝</div>,
  reflection: <div className="text-[10px] font-bold">🧐</div>,
};

const agentNames: Record<string, string> = {
  orchestrator: 'المنسق الذكي',
  accounting: 'وكيل الحسابات',
  inventory: 'وكيل المخازن',
  reports: 'وكيل التقارير',
  reflection: 'المراجع الذكي',
};

export default function TraceTimeline({ steps }: TraceTimelineProps) {
  if (!steps || steps.length === 0) return (
    <div className="text-center p-8 text-gray-400 italic">لا توجد خطوات تتبع متاحة</div>
  );

  return (
    <div className="relative space-y-4 rtl" dir="rtl">
      {/* الخط العمودي الخلفي */}
      <div className="absolute top-0 bottom-0 right-[19px] w-0.5 bg-gradient-to-b from-blue-500 via-purple-500 to-green-500 rounded-full opacity-20" />

      {steps.map((step, idx) => {
        const isDone = step.status === 'done';
        const isPending = step.status === 'pending';
        
        return (
          <div key={idx} className="relative flex items-start gap-4 pr-12 animate-in slide-in-from-right-4 duration-500" style={{ animationDelay: `${idx * 100}ms` }}>
            {/* الأيقونة والنقطة */}
            <div className={`
              absolute right-0 w-10 h-10 rounded-full border-2 bg-white flex items-center justify-center z-10 shadow-sm
              ${isDone ? 'border-green-500 text-green-600' : isPending ? 'border-amber-500 text-amber-600 animate-pulse' : 'border-gray-200 text-gray-400'}
            `}>
              {agentIcons[step.agent] || <Cpu className="w-4 h-4" />}
            </div>

            {/* محتوى البطاقة */}
            <div className={`
              flex-1 bg-white border rounded-xl p-4 shadow-sm transition-all hover:shadow-md
              ${isDone ? 'border-green-100' : isPending ? 'border-amber-100 bg-amber-50/30' : 'border-gray-100'}
            `}>
              <div className="flex justify-between items-center mb-2">
                <h4 className="text-sm font-bold text-gray-800">
                  {agentNames[step.agent] || step.agent}
                </h4>
                <span className="text-[10px] text-gray-400 font-mono">
                  {new Date(step.timestamp).toLocaleTimeString('ar-SA')}
                </span>
              </div>
              
              <div className="flex items-center gap-2 text-[11px] text-gray-600 mb-2">
                <span className="bg-gray-100 px-2 py-0.5 rounded text-gray-500">
                  {step.action}
                </span>
                {step.duration > 0 && (
                  <span className="flex items-center gap-1 text-blue-500">
                    <Clock className="w-3 h-3" />
                    {step.duration}ms
                  </span>
                )}
              </div>

              {step.output && (
                <div className="mt-2 text-[10px] bg-gray-50 rounded p-2 text-gray-500 border-r-2 border-blue-400 overflow-hidden text-ellipsis whitespace-pre-wrap max-h-24 overflow-y-auto">
                  {typeof step.output === 'string' ? step.output : JSON.stringify(step.output, null, 2)}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

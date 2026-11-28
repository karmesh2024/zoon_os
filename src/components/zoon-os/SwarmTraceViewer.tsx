// @ts-nocheck
'use client';

import React, { useEffect, useState } from 'react';
import { 
  Activity, 
  Search, 
  Filter, 
  RefreshCw, 
  ExternalLink,
  ShieldCheck,
  Zap,
  DollarSign,
  BarChart3,
  BrainCircuit,
  Database
} from 'lucide-react';
import TraceTimeline from './TraceTimeline';
import { format } from 'date-fns';
import { ar } from 'date-fns/locale';

export default function SwarmTraceViewer() {
  const [traces, setTraces] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTrace, setSelectedTrace] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterIntent, setFilterIntent] = useState('all');

  const fetchTraces = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/traces?limit=50${filterIntent !== 'all' ? `&intent=${filterIntent}` : ''}`);
      const data = await res.json();
      if (data.data) {
        setTraces(data.data);
      }
    } catch (e) {
      console.error('Failed to fetch traces:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTraces();
  }, [filterIntent]);

  const filteredTraces = traces.filter(t => 
    t.session_id?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.intent?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="flex h-[700px] bg-white rounded-3xl border overflow-hidden font-tajawal rtl shadow-inner" dir="rtl">
      {/* ── Sidebar (List) ── */}
      <div className="w-1/3 border-l flex flex-col bg-slate-50/50">
        <div className="p-4 border-b space-y-3 bg-white">
          <div className="flex justify-between items-center mb-1">
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">تتبع العمليات</h3>
            <button onClick={fetchTraces} className="text-slate-400 hover:text-indigo-600">
               <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="relative">
            <Search className="absolute right-3 top-2.5 w-4 h-4 text-gray-400" />
            <input 
              type="text" 
              placeholder="بحث بالجلسة..." 
              className="w-full bg-slate-100 border-none rounded-xl py-2 pr-10 pl-4 text-xs focus:ring-2 focus:ring-indigo-500 transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {['all', 'inventory', 'accounting', 'reports'].map(intent => (
              <button
                key={intent}
                onClick={() => setFilterIntent(intent)}
                className={`px-2.5 py-1 rounded-lg text-[9px] font-black whitespace-nowrap transition-all ${
                  filterIntent === intent 
                  ? 'bg-indigo-600 text-white shadow-md' 
                  : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {intent === 'all' ? 'الكل' : intent === 'inventory' ? 'المخازن' : intent === 'accounting' ? 'الحسابات' : 'التقارير'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {loading && traces.length === 0 ? (
            Array(6).fill(0).map((_, i) => (
              <div key={i} className="p-4 animate-pulse">
                <div className="h-3 bg-slate-200 rounded w-3/4 mb-2" />
                <div className="h-2 bg-slate-100 rounded w-1/2" />
              </div>
            ))
          ) : filteredTraces.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs italic">لا توجد سجلات</div>
          ) : (
            filteredTraces.map(trace => (
              <button
                key={trace.id}
                onClick={() => setSelectedTrace(trace)}
                className={`w-full text-right p-4 transition-all hover:bg-white flex flex-col gap-1 ${
                  selectedTrace?.id === trace.id ? 'bg-white border-r-4 border-indigo-600' : ''
                }`}
              >
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-black text-slate-900 truncate">
                    {trace.session_id.split('-').pop()}...
                  </span>
                  <span className="text-[9px] text-slate-400 font-mono">
                    {format(new Date(trace.created_at), 'HH:mm')}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-[8px] px-1.5 py-0.5 rounded-md font-black uppercase ${
                    trace.intent === 'inventory' ? 'bg-orange-100 text-orange-700' :
                    trace.intent === 'accounting' ? 'bg-green-100 text-green-700' :
                    'bg-indigo-100 text-indigo-700'
                  }`}>
                    {trace.intent}
                  </span>
                  <span className="text-[9px] text-indigo-600 font-black">
                    ${(trace.total_cost || 0).toFixed(4)}
                  </span>
                  <span className={`text-[8px] font-bold ${trace.routing_level === 2 ? 'text-purple-600' : 'text-slate-400'}`}>
                    L{trace.routing_level || 1}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* ── Main Content (Details) ── */}
      <main className="flex-1 bg-white overflow-y-auto p-6">
        {selectedTrace ? (
          <div className="space-y-6">
            {/* ملخص الجلسة */}
            <div className="bg-slate-50 rounded-2xl p-5 border border-slate-100">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h2 className="text-lg font-black text-slate-800 mb-0.5">تفاصيل الجلسة</h2>
                  <p className="text-[10px] font-mono text-slate-400">{selectedTrace.session_id}</p>
                </div>
                <div className="text-left bg-white px-3 py-1.5 rounded-xl border shadow-sm">
                  <div className="text-[8px] font-black text-slate-400 uppercase tracking-tighter">المدة</div>
                  <div className="text-sm font-black text-indigo-600">{selectedTrace.duration_ms}ms</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-3">
                <div className="bg-white rounded-xl p-2.5 border border-slate-100 flex items-center gap-3">
                  <div className="w-8 h-8 bg-indigo-50 rounded-lg flex items-center justify-center text-indigo-600">
                     <BrainCircuit className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[8px] font-bold text-slate-400">النية والثقة</div>
                    <div className="text-[10px] font-black text-slate-700">
                      {selectedTrace.intent} <span className="text-slate-400">({Math.round((selectedTrace.similarity_score || 0) * 100)}%)</span>
                    </div>
                  </div>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-slate-100 flex items-center gap-3">
                  <div className="w-8 h-8 bg-purple-50 rounded-lg flex items-center justify-center text-purple-600">
                     <BarChart3 className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[8px] font-bold text-slate-400">التوجيه</div>
                    <div className="text-[10px] font-black text-purple-700">
                      {selectedTrace.routing_level === 2 ? 'Semantic (L2)' : 'Rule-based (L1)'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white rounded-xl p-2.5 border border-slate-100 flex items-center gap-3">
                  <div className="w-8 h-8 bg-blue-50 rounded-lg flex items-center justify-center text-blue-600">
                     <DollarSign className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[8px] font-bold text-slate-400">التكلفة</div>
                    <div className="text-[10px] font-black text-blue-700">${(selectedTrace.total_cost || 0).toFixed(4)}</div>
                  </div>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-slate-100 flex items-center gap-3">
                  <div className="w-8 h-8 bg-slate-50 rounded-lg flex items-center justify-center text-slate-600">
                     <Database className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[8px] font-bold text-slate-400">النموذج</div>
                    <div className="text-[10px] font-black text-slate-700 truncate max-w-[120px]">{selectedTrace.model_used || 'unknown'}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* المخطط الزمني */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-slate-400 px-1">
                <Activity className="w-4 h-4" />
                <span className="text-[10px] font-black uppercase tracking-widest">تسلسل الوكلاء</span>
              </div>
              
              <div className="px-2">
                <TraceTimeline steps={selectedTrace.steps_json || []} />
              </div>
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-4 opacity-50">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center">
              <Filter className="w-8 h-8 text-slate-300" />
            </div>
            <div className="text-center">
              <p className="font-black text-sm text-slate-500">اختر عملية للمراجعة</p>
              <p className="text-[10px]">سيتم عرض كافة خطوات التنفيذ هنا</p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

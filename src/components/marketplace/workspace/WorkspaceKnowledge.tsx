'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface KnowledgeSource {
  id: string;
  name: string;
  type: 'Document' | 'Dataset' | 'Schema' | 'BusinessRule' | 'Example';
  size: string;
  indexed: boolean;
  usedBy: string[];
}

const typeIcons: Record<string, string> = {
  Document: '📄',
  Dataset: '📊',
  Schema: '🗂️',
  BusinessRule: '📋',
  Example: '💡',
};

const typeColors: Record<string, string> = {
  Document: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  Dataset: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  Schema: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
  BusinessRule: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  Example: 'bg-teal-500/20 text-teal-300 border-teal-500/30',
};

const mockSources: KnowledgeSource[] = [
  { id: 'ks-001', name: 'procurement-policy.pdf', type: 'Document', size: '2.4 MB', indexed: true, usedBy: ['Procurement Agent', 'Supplier Risk Skill'] },
  { id: 'ks-002', name: 'supplier-data', type: 'Dataset', size: '12.8 MB', indexed: true, usedBy: ['Supplier Risk Skill'] },
  { id: 'ks-003', name: 'purchase-orders', type: 'Dataset', size: '5.1 MB', indexed: true, usedBy: ['PO Monitoring Skill', 'Procurement Agent'] },
  { id: 'ks-004', name: 'inventory-schema', type: 'Schema', size: '128 KB', indexed: true, usedBy: ['Inventory Tool', 'Warehouse Agent'] },
  { id: 'ks-005', name: 'approval-rules', type: 'BusinessRule', size: '48 KB', indexed: true, usedBy: ['Approval Workflow'] },
  { id: 'ks-006', name: 'employee-lookup-examples', type: 'Example', size: '320 KB', indexed: false, usedBy: [] },
  { id: 'ks-007', name: 'financial-standards.pdf', type: 'Document', size: '1.8 MB', indexed: true, usedBy: ['Finance Agent', 'Audit Skill'] },
  { id: 'ks-008', name: 'audit-trail-schema', type: 'Schema', size: '96 KB', indexed: false, usedBy: [] },
];

const vaultStats = [
  { label: 'Documents', count: 32, icon: '📄', color: 'text-blue-400' },
  { label: 'Datasets', count: 8, icon: '📊', color: 'text-emerald-400' },
  { label: 'Schemas', count: 5, icon: '🗂️', color: 'text-purple-400' },
  { label: 'Business Rules', count: 14, icon: '📋', color: 'text-amber-400' },
  { label: 'Examples', count: 9, icon: '💡', color: 'text-teal-400' },
];

export const WorkspaceKnowledge: React.FC = () => {
  const [sources, setSources] = useState<KnowledgeSource[]>(mockSources);
  const [filterType, setFilterType] = useState<string>('ALL');
  const [indexingId, setIndexingId] = useState<string | null>(null);

  const filtered = filterType === 'ALL' ? sources : sources.filter(s => s.type === filterType);

  const handleIndex = (id: string) => {
    setIndexingId(id);
    setTimeout(() => {
      setSources(prev => prev.map(s => s.id === id ? { ...s, indexed: true } : s));
      setIndexingId(null);
    }, 1500);
  };

  return (
    <div className="space-y-5">
      {/* Knowledge Architecture Principle */}
      <div className="p-4 rounded-2xl bg-purple-950/20 border border-purple-500/20 flex items-start gap-3">
        <span className="text-xl shrink-0">🧠</span>
        <div className="space-y-1">
          <p className="text-xs font-black text-purple-300">مكمن المعرفة المشترك للمشروع (Shared Project Knowledge Vault)</p>
          <p className="text-[11px] text-purple-200/80 leading-relaxed">
            المعرفة تتبع <strong>المشروع</strong> وليس الوكيل. يستطيع الوكلاء <em>الإشارة إلى المعرفة</em> ولا يملكونها.
            هذا يسمح بمشاركة المعرفة بين الوكلاء والمهارات والأسراب دون تكرار.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <span className="text-[10px] font-mono bg-purple-900/30 text-purple-400 px-2 py-0.5 rounded-full border border-purple-500/20">Agent references Knowledge ≠ Agent owns Knowledge</span>
          </div>
        </div>
      </div>

      {/* Vault Summary */}
      <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <span>📚</span> Project Knowledge Vault
              <Badge className="bg-purple-500/20 text-purple-300 border border-purple-500/40 font-mono text-[10px]">kv-dev-shared-01</Badge>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">Vector Index + Semantic Memory + DB Catalog</p>
          </div>
          <Button size="sm" className="bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl">
            + Add Knowledge
          </Button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {vaultStats.map(stat => (
            <div key={stat.label} className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center space-y-1">
              <p className="text-xl">{stat.icon}</p>
              <p className={`text-xl font-black ${stat.color}`}>{stat.count}</p>
              <p className="text-[10px] text-slate-500 font-bold">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* Index Status */}
        <div className="flex items-center gap-3 p-3 bg-slate-950 rounded-xl border border-slate-800">
          <div className="flex-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
              <span>Vector Index Coverage</span>
              <span className="font-bold text-emerald-400">75%</span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-1.5">
              <div className="bg-emerald-500 h-1.5 rounded-full" style={{ width: '75%' }} />
            </div>
          </div>
          <Button size="sm" className="bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] rounded-xl">
            🔄 Re-index All
          </Button>
        </div>
      </div>

      {/* Sources List */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-black text-slate-400">FILTER:</span>
          {['ALL', 'Document', 'Dataset', 'Schema', 'BusinessRule', 'Example'].map(t => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-all ${
                filterType === t ? 'bg-purple-600 text-white' : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {t === 'ALL' ? 'All Sources' : `${typeIcons[t]} ${t}`}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          {filtered.map(source => (
            <div key={source.id} className="p-4 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-all">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <span className="text-xl">{typeIcons[source.type]}</span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{source.name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <Badge className={`text-[9px] border ${typeColors[source.type]}`}>{source.type}</Badge>
                      <span className="text-[10px] text-slate-500">{source.size}</span>
                      {source.usedBy.length > 0 && (
                        <span className="text-[10px] text-slate-500">Used by: {source.usedBy.join(', ')}</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {source.indexed
                    ? <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px]">✓ Indexed</Badge>
                    : (
                      <Button
                        size="sm"
                        onClick={() => handleIndex(source.id)}
                        disabled={indexingId === source.id}
                        className="text-[11px] bg-purple-700 hover:bg-purple-600 text-white rounded-xl px-3"
                      >
                        {indexingId === source.id ? '⏳...' : 'Index'}
                      </Button>
                    )
                  }
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

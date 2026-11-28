'use client';

import React, { useState, useEffect } from 'react';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2 } from 'lucide-react';

interface Agent {
  agent_key: string;
  display_name: string;
  avatar_emoji?: string;
  category?: string;
}

interface AgentSelectorProps {
  value: string;
  onChange: (key: string) => void;
}

export function AgentSelector({ value, onChange }: AgentSelectorProps) {
  const [agents, setAgents]   = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res  = await fetch('/api/admin/agent-config');
        const json = await res.json();
        // جلب الوكلاء من قائمة الأدوار المعتمدة
        const rawRoles: any[] = json.roles || [];
        const list: Agent[] = rawRoles.map((r) => ({
          agent_key: r.role || r.role_key,
          display_name: r.label || r.display_name || r.role,
          avatar_emoji: r.icon || '🤖',
        }));
        if (list.length > 0) {
          setAgents(list);
          // إذا القيمة الحالية غير موجودة في القائمة، انتقل للأول
          if (value && !list.find((a) => a.agent_key === value)) {
            onChange(list[0].agent_key);
          }
        }
      } catch {
        // احتياط: استخدام الوكلاء المعروفين من الـ DB
        setAgents([
          { agent_key: 'reports',             display_name: 'وكيل التقارير والتحليل',           avatar_emoji: '📊' },
          { agent_key: 'inventory',           display_name: 'وكيل المخزون والمستودعات',         avatar_emoji: '📦' },
          { agent_key: 'financial_clarifier', display_name: 'وكيل التوضيح المالي',              avatar_emoji: '💰' },
          { agent_key: 'purchasing',          display_name: 'وكيل المشتريات',                   avatar_emoji: '🛒' },
          { agent_key: 'debt_collector',      display_name: 'وكيل تحصيل الديون',               avatar_emoji: '🏦' },
          { agent_key: 'profit_loss_reporter',display_name: 'وكيل تقارير الأرباح والخسائر',    avatar_emoji: '📈' },
          { agent_key: 'smith',               display_name: 'SMITH وكيل الكود والحسابات',       avatar_emoji: '🧠' },
          { agent_key: 'system_guide',        display_name: 'دليل Zoon OS الذكي',              avatar_emoji: '⚙️' },
          { agent_key: 'general',             display_name: 'وكيل عام (General)',               avatar_emoji: '🤖' },
        ]);
      } finally {
        setLoading(false);
      }
    }
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return (
      <div className="w-72 flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-400 text-xs">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        جاري تحميل الوكلاء...
      </div>
    );
  }

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-72 bg-white border-slate-200 text-slate-800 shadow-sm text-sm">
        <SelectValue placeholder="اختر وكيلاً للمعاينة..." />
      </SelectTrigger>
      <SelectContent className="max-h-80">
        <SelectGroup>
          <SelectLabel className="text-xs text-slate-400 font-normal px-2 py-1">
            الوكلاء المتاحون ({agents.length})
          </SelectLabel>
          {agents.map((agent) => (
            <SelectItem key={agent.agent_key} value={agent.agent_key}>
              <span className="flex items-center gap-2 text-sm font-medium">
                <span>{agent.avatar_emoji || '🤖'}</span>
                <span className="truncate max-w-[220px]">{agent.display_name}</span>
              </span>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

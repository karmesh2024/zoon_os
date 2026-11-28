import React from 'react';
import { AgentBuilderChat } from '@/components/zoon-os/admin/AgentBuilderChat';

export const metadata = {
  title: 'مولّد الوكلاء الذكي (AI Agent Builder) | Zoon OS',
  description: 'إنشاء واختبار واعتماد وكلاء الذكاء الاصطناعي الجدد باللغة الطبيعية مع الحوكمة الصارمة',
};

export default function AgentBuilderPage() {
  return (
    <main className="min-h-screen bg-slate-950 py-8 px-4">
      <AgentBuilderChat />
    </main>
  );
}

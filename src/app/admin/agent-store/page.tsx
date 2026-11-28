'use client';

import React from 'react';
import AgentStoreView from '@/components/zoon-os/AgentStoreView';

export default function AgentStorePage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 dir-rtl p-6 md:p-10 font-sans">
      <div className="max-w-7xl mx-auto">
        <AgentStoreView />
      </div>
    </div>
  );
}

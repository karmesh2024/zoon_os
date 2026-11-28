// @ts-nocheck
'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { 
  Check, X, Clock, UserCheck, ShieldCheck, 
  AlertCircle, ChevronRight, Fingerprint 
} from 'lucide-react';
import { toast } from 'react-hot-toast';

interface PendingApproval {
  id: string;
  function_name: string;
  parameters: any;
  status: string;
  requested_by: string;
  created_at: string;
}

export const ApprovalCenter: React.FC = () => {
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadApprovals();
    
    // تفعيل التحديث اللحظي (Real-time)
    const channel = supabase!
      .channel('approvals-change')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'zoon_pending_approvals' }, () => {
        loadApprovals();
        toast('🔔 طلب موافقة جديد بانتظار قرارك', { icon: '🔐' });
      })
      .subscribe();

    return () => { supabase!.removeChannel(channel); };
  }, []);

  const loadApprovals = async () => {
    const { data } = await supabase!
      .from('zoon_pending_approvals')
      .select('*')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    
    if (data) setApprovals(data);
    setLoading(false);
  };

  const handleDecision = async (id: string, decision: 'approved' | 'rejected') => {
    try {
      const { error } = await supabase!
        .from('zoon_pending_approvals')
        .update({ status: decision })
        .eq('id', id);

      if (error) throw error;
      
      // إذا تمت الموافقة، نقوم باستدعاء محرك الاستئناف فوراً
      if (decision === 'approved') {
        toast.loading('جاري تنفيذ العملية بعد الموافقة...', { id: 'executing' });
        await fetch('/api/zoon/hitl-resume', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approvalId: id })
        });
        toast.success('تم التنفيذ بنجاح ✅', { id: 'executing' });
      } else {
        toast.success('تم رفض الطلب ❌');
      }

      setApprovals(approvals.filter(a => a.id !== id));
    } catch (error) {
      toast.error('فشل في تنفيذ القرار');
    }
  };

  if (loading) return <div className="p-10 text-center animate-pulse text-slate-400">جاري فحص بوابات الأمن...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-black text-slate-900 flex items-center gap-3">
          <ShieldCheck className="text-orange-500 w-8 h-8" />
          مركز الموافقات السيادية (HITL Gate)
        </h2>
        <span className="bg-orange-50 text-orange-600 px-4 py-1 rounded-full text-xs font-black border border-orange-100">
          {approvals.length} طلبات معلقة
        </span>
      </div>

      {approvals.length === 0 ? (
        <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-[2rem] p-20 text-center">
          <Fingerprint className="w-16 h-16 text-slate-300 mx-auto mb-4" />
          <p className="text-slate-500 font-bold">لا توجد عمليات تتطلب تدخلاً بشرياً حالياً.</p>
          <p className="text-slate-400 text-sm mt-1">السرب يعمل بكفاءة ذاتية كاملة.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {approvals.map((app) => (
            <div key={app.id} className="bg-white border-2 border-slate-100 rounded-[2rem] p-6 hover:border-orange-200 transition-all shadow-sm group">
              <div className="flex items-start justify-between">
                <div className="flex gap-4">
                  <div className="w-12 h-12 bg-orange-50 rounded-2xl flex items-center justify-center text-orange-500">
                    <UserCheck size={24} />
                  </div>
                  <div>
                    <h3 className="font-black text-slate-800 text-lg flex items-center gap-2">
                      مطلوب موافقة لـ: <span className="text-orange-600 underline decoration-orange-200">{app.function_name}</span>
                    </h3>
                    <p className="text-xs text-slate-400 font-medium mt-1">
                      بواسطة: {app.requested_by} • {new Date(app.created_at).toLocaleString('ar-EG')}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={() => handleDecision(app.id, 'rejected')}
                    className="p-3 text-red-400 hover:bg-red-50 rounded-xl transition-all"
                  >
                    <X size={24} />
                  </button>
                  <button 
                    onClick={() => handleDecision(app.id, 'approved')}
                    className="bg-orange-600 hover:bg-orange-500 text-white px-6 py-3 rounded-2xl font-black flex items-center gap-2 shadow-lg shadow-orange-900/20 transition-all"
                  >
                    <Check size={20} />
                    موافقة وتمرير
                  </button>
                </div>
              </div>

              <div className="mt-6 bg-slate-50 rounded-2xl p-4 border border-slate-100">
                 <p className="text-[10px] font-black text-slate-400 uppercase mb-2">المعاملات الممررة (Payload):</p>
                 <pre className="text-xs font-mono text-slate-600 overflow-x-auto">
                    {JSON.stringify(app.parameters, null, 2)}
                 </pre>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Knowledge Vault API Route
 * 📁 /api/admin/knowledge-vault/[agentKey]
 * ═══════════════════════════════════════════════════════════════
 * GET  → جلب المصادر الأربعة بالتوازي (Promise.allSettled)
 *        + فحص التعارضات وإرجاع حالة الوكيل وRAG Settings
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';
import { scanConflicts } from '@/core/knowledge/conflict-scanner';
import { getHardCodeMatrix } from '@/core/knowledge/hard-code-loader';
import { getGlobalConstitution, getGlobalConstitutionAsync } from '@/core/knowledge/global-constitution';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  try {
    const { agentKey } = await params;

    if (!agentKey || typeof agentKey !== 'string') {
      return NextResponse.json(
        { success: false, error: 'رمز الوكيل agentKey مطلوب' },
        { status: 400 }
      );
    }

    const db = supabaseServiceRole as any;

    // جلب المصادر الأربعة بالتوازي المأمون بـ Promise.allSettled (عدم الانهيار في حال فشل أحد المصادر)
    const results = await Promise.allSettled([
      Promise.resolve(getHardCodeMatrix(agentKey)),
      getRoleFromDB(db, agentKey),
      getKnowledgeDocs(db, agentKey),
      getGlobalConstitutionAsync(),
    ]);

    const hardCode = results[0].status === 'fulfilled' ? results[0].value : getHardCodeMatrix(agentKey);
    const roleDB = results[1].status === 'fulfilled' ? results[1].value : { sop: '', guardrail_rules: '', rag_threshold: 0.75, current_version: 1 };
    const knowledgeDocs = results[2].status === 'fulfilled' ? results[2].value : [];
    const globalRules = results[3].status === 'fulfilled' ? (results[3].value as any) : getGlobalConstitution();

    const rawSop = typeof roleDB?.sop === 'string' ? roleDB.sop : '';
    const rawRules = typeof roleDB?.guardrail_rules === 'string'
      ? roleDB.guardrail_rules
      : typeof roleDB?.guardrail_rules === 'object' && roleDB.guardrail_rules !== null
      ? JSON.stringify(roleDB.guardrail_rules)
      : '';

    const roleDirectiveStr = rawSop.trim() || rawRules || '';

    // فحص التعارضات
    const conflicts = await scanConflicts({
      roleDirective: roleDirectiveStr,
      globalConstitution: typeof globalRules?.fullText === 'string' ? globalRules.fullText : '',
      hardCodeConstraints: hardCode,
    });

    const hasBlocked = conflicts.some((c) => c.severity === 'blocked');
    const hasWarnings = conflicts.some((c) => c.severity === 'warning');
    const overallStatus = hasBlocked ? 'blocked' : hasWarnings ? 'warning' : 'clean';

    return NextResponse.json({
      success: true,
      agent: agentKey,
      status: overallStatus,
      sources: {
        hardCode,
        roleDB,
        knowledgeDocs,
        globalRules,
      },
      conflicts,
      ragSettings: {
        currentThreshold: roleDB.rag_threshold ?? 0.75,
        recommendedThreshold: 0.75,
        needsUpdate: (roleDB.rag_threshold ?? 0.75) < 0.65,
      },
    });
  } catch (error: any) {
    console.error('[KnowledgeVault API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'فشل تحميل بيانات Knowledge Vault', detail: error?.message },
      { status: 500 }
    );
  }
}

async function getRoleFromDB(db: any, agentKey: string) {
  const { data, error } = await db
    .from('agent_metadata_catalog')
    .select('agent_key, display_name, sop, description, guardrail_rules, rag_threshold, allowed_tools, current_version, updated_at')
    .eq('agent_key', agentKey)
    .maybeSingle();

  if (error) throw error;
  return data || { sop: '', guardrail_rules: '', rag_threshold: 0.75, current_version: 1 };
}

async function getKnowledgeDocs(db: any, agentKey: string) {
  const { data, error } = await db
    .from('knowledge_vault')
    .select('id, title, content, version, file_type, conflict_status, updated_at')
    .eq('role_key', agentKey)
    .eq('layer', 'role')
    .eq('is_active', true)
    .order('updated_at', { ascending: false });

  if (error) {
    console.warn('[KnowledgeVault API] Notice: knowledge_vault query notice:', error.message);
    return [];
  }
  return data || [];
}

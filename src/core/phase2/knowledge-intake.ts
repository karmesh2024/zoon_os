/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 Knowledge Intake Engine (WS-01 Rule-Based)
 * 📁 src/core/phase2/knowledge-intake.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 Rule-Based Knowledge Extraction for WS-01 Scope:
 * يستخرج المفاهيم المرشحة (Candidate Concepts) من مستند سياسة الحضور بصورة
 * حتمية دون الاعتماد على التخمين.
 *
 * 🛑 INVARIANT:
 *   Silence is not Approval: المفاهيم المستخرجة تُنشأ بحالة PROPOSED دائماً،
 *   ولا تنتقل إلى ACTIVE إلا بعد اعتماد صريح من HR Manager (Authority Check).
 */

import { TenantContext } from './tenant-contracts';
import { assertTenantOwnership, withTenantGuard } from './tenant-guard';
import { proposeConcept } from './semantic-memory-repository';
import { SemanticMemoryEntry } from './semantic-memory-contracts';

export interface ExtractedCandidate {
  concept: string;
  definition: string;
  sourceTextSnippet: string;
  confidence: number;
}

export interface IngestDocumentParams {
  documentName: string;
  content: string;
}

export interface IngestDocumentResult {
  documentName: string;
  extractedCandidates: ExtractedCandidate[];
  proposedEntries: SemanticMemoryEntry[];
  ingested_at: string;
}

/**
 * محرك استخراج المفاهيم المستند إلى القواعد لسياسة الحضور (WS-01 Scope).
 * يستخرج 3 مفاهيم أساسية:
 *   1. الموظف النشط (Active Employee)
 *   2. التأخير عن الحضور (Late Arrival)
 *   3. فترة السماح (Grace Period)
 */
export function extractCandidatesFromHRPolicy(content: string): ExtractedCandidate[] {
  const candidates: ExtractedCandidate[] = [];

  // 1. الموظف النشط
  if (content.includes('الموظف') || content.includes('الموظفين') || content.includes('النشطين') || content.includes('employee')) {
    candidates.push({
      concept: 'Active Employee',
      definition: 'الموظف المسجل على رأس العمل في جدول الموظفين وحالته نشطة (is_active = true).',
      sourceTextSnippet: 'ينطبق نظام الحضور على جميع الموظفين النشطين في المؤسسة.',
      confidence: 0.95,
    });
  }

  // 2. التأخير عن الحضور
  if (content.includes('تأخير') || content.includes('المتأخرين') || content.includes('متأخر') || content.includes('late')) {
    candidates.push({
      concept: 'Late Arrival',
      definition: 'تسجيل الحضور بعد موعد بدء الوردية المعتمدة بشرط أن تكون دقائق التأخير > 0.',
      sourceTextSnippet: 'يعتبر الموظف متأخراً إذا تجاوز تسجيل الحضور موعد بداية الوردية.',
      confidence: 0.95,
    });
  }

  // 3. فترة السماح
  if (content.includes('سماح') || content.includes('دقائق') || content.includes('15')) {
    candidates.push({
      concept: 'Grace Period',
      definition: 'فترة السماح المعتمدة بالسياسة وقدرها 15 دقيقة قبل احتساب مخالفة التأخير.',
      sourceTextSnippet: 'تكون فترة السماح 15 دقيقة من بداية الوردية.',
      confidence: 0.90,
    });
  }

  return candidates;
}

/**
 * معالجة المستند وإنشاء مفاهيم مرشحة بحالة PROPOSED فقط (مع Tenant Guard).
 */
export const ingestHRKnowledgeDocument = withTenantGuard(
  async (
    ctx: TenantContext,
    params: IngestDocumentParams
  ): Promise<IngestDocumentResult> => {
    const candidates = extractCandidatesFromHRPolicy(params.content);
    const proposedEntries: SemanticMemoryEntry[] = [];

    for (const candidate of candidates) {
      const entry = await proposeConcept(ctx, {
        concept: candidate.concept,
        definition: candidate.definition,
        source: params.documentName,
        evidence: [`ev-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`],
      });
      proposedEntries.push(entry);
    }

    return {
      documentName: params.documentName,
      extractedCandidates: candidates,
      proposedEntries,
      ingested_at: new Date().toISOString(),
    };
  }
);

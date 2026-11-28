/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 Knowledge Intake API Route
 * 📁 src/app/api/admin/phase2/knowledge/route.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 Ingests HR Knowledge Document and proposes candidate concepts (PROPOSED).
 */

import { NextResponse } from 'next/server';
import { TenantContext } from '@/core/phase2/tenant-contracts';
import { ingestHRKnowledgeDocument } from '@/core/phase2/knowledge-intake';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { context, documentName, content } = body as {
      context: TenantContext;
      documentName: string;
      content: string;
    };

    if (!context || !context.tenant_id) {
      return NextResponse.json(
        { error: 'TENANT_SECURITY_VIOLATION: context and tenant_id are required.' },
        { status: 400 }
      );
    }

    if (!documentName || !content) {
      return NextResponse.json(
        { error: 'MISSING_FIELDS: documentName and content are required.' },
        { status: 400 }
      );
    }

    const result = await ingestHRKnowledgeDocument(context, {
      documentName,
      content,
    });

    return NextResponse.json({
      success: true,
      result,
      message: `تمت معالجة المستند [${documentName}] بنجاح وتوليد ${result.proposedEntries.length} مفاهيم مرشحة بحالة PROPOSED.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'حدث خطأ في معالجة المعرفة.' },
      { status: 500 }
    );
  }
}

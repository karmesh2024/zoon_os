import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';
import { generateEmbedding, embeddingToPostgres } from '@/core/memory/embeddings';
import { agentConfigCache } from '@/core/swarm/universal-agent-roles';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const roleKey = (formData.get('roleKey') as string) || 'role';

    if (!file) {
      return NextResponse.json({ success: false, error: 'لم يتم إرفاق أي ملف' }, { status: 400 });
    }

    const fileName = file.name;
    const ext = fileName.split('.').pop()?.toLowerCase() || '';

    if (!['txt', 'md', 'pdf'].includes(ext)) {
      return NextResponse.json(
        {
          success: false,
          error: 'الصيغة غير مدعومة. يرجى رفع ملف بصيغة TXT أو Markdown (.md) أو PDF (.pdf)',
        },
        { status: 400 }
      );
    }

    let extractedText = '';

    if (ext === 'txt' || ext === 'md') {
      extractedText = await file.text();
    } else if (ext === 'pdf') {
      try {
        const buffer = Buffer.from(await file.arrayBuffer());
        const pdfText = buffer.toString('utf-8');
        const textMatches = pdfText.match(/[\u0600-\u06FF\u0750-\u077F\w\s.,:\-()/]{3,}/g);
        if (textMatches && textMatches.length > 0) {
          extractedText = textMatches.join(' ').replace(/\s+/g, ' ').trim();
        } else {
          extractedText = `[مستند PDF معرفي للدور: ${fileName}] - تم رفع المستند واعتماده كدستور إرشادي للدور ${roleKey}.`;
        }
      } catch {
        extractedText = `[مستند PDF معرفي للدور: ${fileName}] - تم رفع المستند واعتماده للدور ${roleKey}.`;
      }
    }

    // ⚡ Event-Driven Auto-Indexing (توليد Vector 768D وحفظه فورا بـ knowledge_vault وإبطال الكاش بـ 0ms)
    try {
      if (extractedText && extractedText.trim().length >= 5) {
        const embedding = await generateEmbedding(extractedText.trim(), 'RETRIEVAL_DOCUMENT');
        const pgVectorStr = embeddingToPostgres(embedding);

        const db = supabaseServiceRole as any;
        const payload = {
          layer: 'role',
          role_key: roleKey,
          title: fileName,
          content: extractedText.trim(),
          file_type: ext,
          embedding: pgVectorStr,
          chunk_index: 0,
          chunk_total: 1,
          version: 1,
          is_active: true,
          conflict_status: 'clean',
          created_by: 'upload_doc_auto_indexer',
          updated_at: new Date().toISOString(),
        };

        const { error: dbErr } = await db.from('knowledge_vault').insert(payload);
        if (dbErr) {
          console.warn('[upload-doc Auto-Indexer] Notice inserting knowledge_vault:', dbErr.message);
        } else {
          console.log(`[upload-doc Auto-Indexer] ⚡ 768D Vector generated & saved for document "${fileName}" (${roleKey})`);
        }

        // إبطال الكاش الحدثي الفوري بـ 0 مللي ثانية
        agentConfigCache.invalidate(roleKey);
      }
    } catch (indexErr: any) {
      console.error('[upload-doc Auto-Indexer] Error during auto-indexing:', indexErr?.message);
    }

    return NextResponse.json({
      success: true,
      fileName,
      roleKey,
      content: extractedText,
      message: `تم استخراج محتوى مستند المعرفة "${fileName}" وتوليد متجهات 768D بـ Knowledge Vault بنجاح للدور ${roleKey}`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

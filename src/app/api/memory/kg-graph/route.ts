// @ts-nocheck
import { NextRequest } from 'next/server';
export const dynamic = 'force-dynamic';
import { createClient } from '@supabase/supabase-js';

export async function GET(_req: NextRequest) {
  try {
    // Ø§Ø³ØªØ®Ø¯Ø§Ù… Service Role Ù„Ù„ÙˆØµÙˆÙ„ Ø§Ù„Ù…Ø¨Ø§Ø´Ø± Ù„Ù‚Ø§Ø¹Ø¯Ø© Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ù„ÙƒÙˆÙ† Ù‡Ø°Ù‡ Ù„ÙˆØ­Ø© ØªØ­ÙƒÙ… Ø¥Ø¯Ø§Ø±ÙŠØ©
    const serviceClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // Ø¬Ù„Ø¨ Ø¬Ù…ÙŠØ¹ Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ø¨Ø¯ÙˆÙ† ÙÙ„ØªØ±Ø© Ø¨Ø§Ù„Ù…Ø³ØªØ®Ø¯Ù… Ù„Ø£Ù† Ø§Ù„ÙˆØ§Ø¬Ù‡Ø© Ø§Ù„Ø¬Ø¯ÙŠØ¯Ø© Ù…Ø®ØµØµØ© Ù„Ù„Ù…Ø¯ÙŠØ± (Admin)
    const { data, error } = await serviceClient
      .from('kg_unified_view')
      .select('id, subject, predicate, object, confidence, created_at');

    if (error) {
      console.error('[KG Graph API] DB Error:', error.message);
      return Response.json({ error: error.message }, { status: 500 });
    }

    console.log(`[KG Graph API] âœ… Returned ${data?.length ?? 0} edges from unified view.`);
    return Response.json({ graph: data ?? [] });

  } catch (err: any) {
    console.error('[KG Graph API] Unexpected error:', err.message);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}


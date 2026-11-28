// @ts-nocheck
import { createBrowserClient } from '@supabase/ssr';

let client: ReturnType<typeof createBrowserClient> | null = null;

/**
 * ðŸ”’ Singleton Supabase Client (For Client Components)
 * ÙŠØ³ØªØ®Ø¯Ù… createBrowserClient Ù…Ù† @supabase/ssr Ù„Ø¶Ù…Ø§Ù† Ø§Ù„ØªÙˆØ§ÙÙ‚ Ù…Ø¹ supabase-js v2
 * Ù…Ù„Ø§Ø­Ø¸Ø©: createClientComponentClient Ù…Ù† auth-helpers-nextjs@0.10 ÙŠØ®Ø²Ù† Ø§Ù„ÙƒÙˆÙƒÙŠØ²
 * Ø¨ØµÙŠØºØ© base64- ØºÙŠØ± Ù…ØªÙˆØ§ÙÙ‚Ø© Ù…Ø¹ supabase-js@2.49+ Ù…Ù…Ø§ ÙŠØ³Ø¨Ø¨ Ø®Ø·Ø£:
 * "Failed to parse cookie string: base64-eyJ..."
 */
export const createClient = () => {
  if (client) return client;
  client = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
  return client;
}


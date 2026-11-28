// @ts-nocheck
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

/**
 * ðŸ”’ Supabase Server Client (For Server Components & API Routes)
 * ÙŠØ³ØªØ®Ø¯Ù… createServerClient Ù…Ù† @supabase/ssr Ù„Ù‚Ø±Ø§Ø¡Ø© Ø§Ù„ÙƒÙˆÙƒÙŠØ² Ù…Ù† Ø§Ù„Ø·Ù„Ø¨
 * Ù…Ù†Ø§Ø³Ø¨ Ù„Ù„Ø§Ø³ØªØ®Ø¯Ø§Ù… ÙÙŠ: Server Components, API Routes, Server Actions
 *
 * Ù…Ù„Ø§Ø­Ø¸Ø©: ÙÙŠ Next.js 15 Ø£ØµØ¨Ø­Øª cookies() Ø¯Ø§Ù„Ø© async ØªØ¹ÙŠØ¯ Promise
 * Ù„Ø°Ø§ ÙŠØ¬Ø¨ Ø£Ù† ØªÙƒÙˆÙ† createClient Ø¯Ø§Ù„Ø© async Ø£ÙŠØ¶Ø§Ù‹
 */
export const createClient = async () => {
  const cookieStore = await cookies(); // âœ… Next.js 15: cookies() Ø£ØµØ¨Ø­Øª async

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll(); // âœ… Ø§Ù„Ø¢Ù† cookieStore Ù‡Ùˆ ReadonlyRequestCookies
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // ÙŠÙ…ÙƒÙ† ØªØ¬Ø§Ù‡Ù„ Ù‡Ø°Ø§ Ø§Ù„Ø®Ø·Ø£ ÙÙŠ Server Components
            // Ø­ÙŠØ« Ù„Ø§ ÙŠÙ…ÙƒÙ† ØªØ¹Ø¯ÙŠÙ„ Ø§Ù„ÙƒÙˆÙƒÙŠØ² Ù…Ù† Server Component
          }
        },
      },
    }
  );
};


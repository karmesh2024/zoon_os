// @ts-nocheck
import { createClient, SupabaseClient } from '@supabase/supabase-js';

// ØªØ¹Ø±ÙŠÙ Ù†ÙˆØ¹ Database Ø§Ù„Ø¨Ø³ÙŠØ· Ø¥Ø°Ø§ Ù„Ù… ÙŠÙƒÙ† Ù…Ø´ØªØ±ÙƒÙ‹Ø§ Ø¨Ø§Ù„ÙØ¹Ù„
// ÙŠÙ…ÙƒÙ†Ùƒ Ø§Ø³ØªÙŠØ±Ø§Ø¯Ù‡ Ù…Ù† Ù…Ù„Ù supabase.ts Ø¥Ø°Ø§ ÙƒØ§Ù† Ù…Ø¹Ø±ÙÙ‹Ø§ Ù‡Ù†Ø§Ùƒ Ø¨Ø´ÙƒÙ„ Ø¹Ø§Ù…
interface Database {
  public: {
    Tables: {
      [key: string]: {
        Row: Record<string, unknown>;
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
      };
    };
    Views: Record<string, unknown>;
    Functions: Record<string, unknown>;
    Enums: Record<string, unknown>;
  };
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl) {
  console.error('Missing environment variable: NEXT_PUBLIC_SUPABASE_URL');
  throw new Error('Missing environment variable: NEXT_PUBLIC_SUPABASE_URL');
}

if (!supabaseServiceRoleKey) {
  console.error('Missing environment variable: SUPABASE_SERVICE_ROLE_KEY');
  throw new Error('Missing environment variable: SUPABASE_SERVICE_ROLE_KEY');
}

// ØªÙ‡ÙŠØ¦Ø© Ø¹Ù…ÙŠÙ„ Supabase Ø§Ù„Ø®Ø§Øµ Ø¨Ø§Ù„Ø®Ø§Ø¯Ù…
// Ù‡Ø°Ø§ Ø§Ù„Ø¹Ù…ÙŠÙ„ ÙŠØ¬Ø¨ Ø£Ù† ÙŠØ³ØªØ®Ø¯Ù… Ø­ØµØ±ÙŠÙ‹Ø§ ÙÙŠ Ø³ÙŠØ§Ù‚ Ø§Ù„Ø®Ø§Ø¯Ù… (API routes, server-side functions)
// Ù„Ø£Ù†Ù‡ ÙŠØ³ØªØ®Ø¯Ù… Ù…ÙØªØ§Ø­ service_role Ø§Ù„Ø°ÙŠ ÙŠØªØ¬Ø§ÙˆØ² Ø³ÙŠØ§Ø³Ø§Øª RLS.
const supabaseAdmin: SupabaseClient<Database> = createClient<Database>(supabaseUrl, supabaseServiceRoleKey);

export { supabaseAdmin }; 


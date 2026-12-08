// @ts-nocheck
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { logger } from "../logger-safe";

// ØªØ¹Ø±ÙŠÙ Ù†ÙˆØ¹ Database Ø§Ù„Ø¨Ø³ÙŠØ·
export type Database = {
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
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
// This generic client belongs to the legacy Supabase app only. ZOON credentials must
// be paired exclusively by src/lib/supabase/zoon-admin.ts with the ZOON project URL.
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

// Use createClient (universal) instead of createBrowserClient which is browser-only
// This ensures server-side API routes get a working client
let supabaseInstance: SupabaseClient<Database> | null = null;
if (supabaseUrl && supabaseAnonKey) {
  supabaseInstance = createClient<Database>(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    }
  });
} else {
  logger.error('Supabase URL or Anon Key not found. Client not initialized.');
}

export const supabase = supabaseInstance as SupabaseClient<Database>;

// Service Role client - bypasses RLS, always initialized on server
let supabaseServiceRoleInstance: SupabaseClient<Database> | null = null;
if (supabaseUrl && supabaseServiceRoleKey) {
  supabaseServiceRoleInstance = createClient<Database>(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    }
  });
}

export const supabaseServiceRole = supabaseServiceRoleInstance as SupabaseClient<Database>;

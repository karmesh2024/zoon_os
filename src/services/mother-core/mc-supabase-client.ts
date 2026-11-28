/**
 * Mother Core — Supabase Client
 * يستخدم Singleton Client لـ Client & Server Components
 * أمان كامل متوافق مع Turbopack والمتصفح و Node/Jest CLI.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Safe environment loading for Node.js / Jest CLI environments only (prevents Turbopack/Browser crashes)
if (typeof window === 'undefined') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const dotenv = require('dotenv');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path');
    if (dotenv && typeof dotenv.config === 'function' && path) {
      dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
    }
  } catch {
    // Browser bundle fallback silently ignores Node-only imports
  }
}

let _client: SupabaseClient | null = null;

/**
 * Singleton Client لـ Mother Core Console
 */
export function getMCClient(): SupabaseClient {
  if (_client) return _client;
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.ZOON_SUPABASE_URL ||
    'https://yytjguijpbahrltqjdks.supabase.co';
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl5dGpndWlqcGJhaHJsdHFqZGtzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MTk3NjUxNzYsImV4cCI6MjAzNTM0MTE3Nn0.TcI0xpwyVzppPjwjMHdqEKVibHji_nJMSiMB66oFlA0';

  _client = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return _client;
}

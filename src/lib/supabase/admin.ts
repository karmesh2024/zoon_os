import { createClient } from '@supabase/supabase-js';

export const getSupabaseAdmin = () => {
    const supabaseUrl = process.env.ZOON_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseKey) {
        throw new Error('Supabase credentials missing');
    }
    return createClient(supabaseUrl, supabaseKey);
};

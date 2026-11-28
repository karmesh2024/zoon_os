// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

export async function GET() {
    try {
        const supabase = getSupabaseAdmin();
        const { data, error } = await supabase.from('zoon_plugins').select('*').order('installed_at', { ascending: false });
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const supabase = getSupabaseAdmin();
        const plugin = await req.json();
        const { data, error } = await supabase.from('zoon_plugins').upsert(plugin).select().single();
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

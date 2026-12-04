// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';

export async function GET() {
    try {
        const { data, error } = await getSupabaseAdmin().from('zoon_agents').select('*').order('created_at', { ascending: true });
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const agent = await req.json();
        const { data, error } = await getSupabaseAdmin().from('zoon_agents').upsert(agent).select().single();
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

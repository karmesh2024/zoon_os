import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const limit = parseInt(searchParams.get('limit') || '50');
        const intent = searchParams.get('intent');

        let query = supabase.from('zoon_orchestration_traces').select('*').order('created_at', { ascending: false }).limit(limit);
        
        if (intent && intent !== 'all') {
            query = query.eq('intent', intent);
        }
        
        const { data, error } = await query;
        if (error) {
            // Return empty array if table doesn't exist to prevent UI crashes
            return NextResponse.json({ data: [] });
        }
        
        return NextResponse.json({ data });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

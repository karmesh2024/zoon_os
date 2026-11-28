// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const id = (await params).id;
        const { is_installed } = await req.json();
        const { data, error } = await getSupabaseAdmin()
            .from('zoon_plugins')
            .update({ is_active: is_installed } as any)
            .eq('id', id)
            .select()
            .single();
        if (error) throw error;
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    try {
        const { functionId, payload } = await req.json();
        return NextResponse.json({ success: true, result: `Executed ${functionId} with payload`, data: payload });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

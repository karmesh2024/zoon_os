import { NextRequest, NextResponse } from 'next/server';
import { runPipeline } from '@/core/functions/pipeline/pipeline-engine';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    try {
        const payload = await req.json();
        // payload expects { steps, context } or { pipelineId, context }
        // The UI sends { type: 'pipeline', steps: { nodes, edges }, userId: 'admin' }
        
        let result;
        if (payload.type === 'pipeline' && payload.steps) {
            result = await runPipeline(payload.steps, { userId: payload.userId || 'admin' });
        } else {
            result = await runPipeline(payload.pipelineId || payload.steps, { userId: payload.userId || 'admin' });
        }
        
        return NextResponse.json({ success: true, result });
    } catch (error: any) {
        console.error('[Pipeline Run Error]', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

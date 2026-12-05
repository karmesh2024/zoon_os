// ═══════════════════════════════════════════════════════════════════
// ZOON OS — Pipeline Execution Engine
// 📁 الملف: src/core/swarm/pipeline/pipeline-engine.ts
// ═══════════════════════════════════════════════════════════════════

import { ZoonState } from '../../types/state';
import { universalAgent } from '../universal-agent';
import { logger } from '../../utils/logger';

export class PipelineEngine {

  async execute(pipeline: any, state: ZoonState): Promise<Partial<ZoonState>> {
    // Temporary fail-closed containment: pipeline execution has no verified
    // task authority or tenant-scoped runtime context yet.
    throw new Error('ZOON_EXECUTION_AUTHORITY_REQUIRED');
    logger.info(`[PipelineEngine] 🚀 Starting pipeline execution: ${pipeline.name}`);
    const graph = pipeline.graph || { nodes: [], edges: [] };
    const nodes: any[] = graph.nodes || [];
    const edges: any[] = graph.edges || [];

    const nodeOutputs = new Map<string, any>();
    const executedNodesInfo: any[] = [];
    const startTime = Date.now();

    // البحث عن عقدة الـ Trigger
    let currentId = nodes.find((n: any) => n.type === 'trigger')?.id || nodes[0]?.id;
    let accumulatedOutputs: Record<string, any> = { ...state.agentOutputs };
    let lastAgentOutputText = '';
    let finalState: Partial<ZoonState> = {};

    while (currentId && currentId !== 'end') {
      const node = nodes.find((n: any) => n.id === currentId);
      if (!node) break;

      logger.info(`[PipelineEngine] ▶️ Executing Node: ${node.id} (type: ${node.type})`);

      if (node.type === 'agent' && node.data?.agentId) {
        const agentId = node.data.agentId;
        
        // تجهيز المدخلات للوكيل الحالي متضمنة سياق مخرجات الوكلاء السابقين
        let enrichedInput = state.userInput || '';
        if (lastAgentOutputText) {
          enrichedInput = `${enrichedInput}\n\n========== [نتائج الوكلاء السابقين في المسار] ==========\n${lastAgentOutputText}\n======================================================`;
        }

        const agentState: ZoonState = {
          ...state,
          userInput: enrichedInput,
          activeAgent: agentId as any,
          agentOutputs: accumulatedOutputs,
        };

        const agentResult = await universalAgent(agentId, agentState);
        nodeOutputs.set(node.id, agentResult);

        // دمج مخرجات الوكيل
        if (agentResult.agentOutputs) {
          accumulatedOutputs = { ...accumulatedOutputs, ...agentResult.agentOutputs };
          const currentOutput = (agentResult.agentOutputs as any)[agentId]?.result?.summary ||
                                (agentResult.agentOutputs as any)[agentId]?.result?.text || '';
          if (currentOutput) {
            lastAgentOutputText = currentOutput;
          }
        }

        executedNodesInfo.push({
          nodeId: node.id,
          agentId,
          role: node.data.role,
          status: 'success',
          timestamp: new Date().toISOString(),
        });

        finalState = { ...finalState, ...agentResult };
      }

      // الانتقال للعقدة التالية حسب الـ Edges
      const edge = edges.find((e: any) => e.source === currentId);
      currentId = edge?.target || null;
    }

    const durationMs = Date.now() - startTime;
    logger.info(`[PipelineEngine] ✅ Pipeline "${pipeline.name}" completed in ${durationMs}ms`);

    return {
      ...state,
      ...finalState,
      agentOutputs: accumulatedOutputs,
      trace: [
        ...(state.trace || []),
        {
          timestamp: new Date().toISOString(),
          agent: 'pipeline_engine' as any,
          action: 'pipeline_executed',
          output: {
            pipelineId: pipeline.id,
            pipelineName: pipeline.name,
            executedNodes: executedNodesInfo,
            durationMs,
          },
        },
      ],
      pipelineExecution: {
        status: 'success',
        pipelineId: pipeline.id,
        pipelineName: pipeline.name,
        executedNodes: executedNodesInfo,
        durationMs,
      },
    } as any;
  }
}

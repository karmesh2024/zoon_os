// @ts-nocheck
import { supabase } from '@/lib/supabase';
import { executeSovereignFunction } from '../orchestrator';

export interface PipelineStep {
  id: string;
  type: string;
  data: any;
}

/**
 * المحرك الموحد لتشغيل المسارات
 */
export async function runPipeline(stepsOrId: any, context: any) {
  // Temporary fail-closed containment: this legacy engine accepts caller-
  // supplied graphs/steps and has no canonical ExecutionContext boundary.
  throw new Error('ZOON_EXECUTION_AUTHORITY_REQUIRED');
  try {
    // ١. إذا كان المدخل ID لمسار محفوظ
    if (typeof stepsOrId === 'string') {
      const { data: pipeline, error } = await supabase!
        .from('function_pipelines')
        .select('*')
        .eq('id', stepsOrId)
        .single();

      if (error || !pipeline) throw new Error('Visual Pipeline not found in DB');
      return await executeVisualGraph(pipeline.nodes, pipeline.edges, context);
    }
    
    // ٢. إذا كان المدخل عبارة عن كائن الرسم البصري (للتجربة اللحظية)
    if (stepsOrId && typeof stepsOrId === 'object' && stepsOrId.nodes) {
      return await executeVisualGraph(stepsOrId.nodes, stepsOrId.edges, context);
    }

    // ٣. إذا كان مساراً خطياً قديماً (Array)
    if (Array.isArray(stepsOrId)) {
      let state = {};
      for (const step of stepsOrId) {
        const result = await executeSingleNode(step, state);
        state = { ...state, ...result };
      }
      return { success: true, finalState: state, traceId: context.traceId };
    }

    throw new Error('Invalid pipeline input format');
  } catch (error: any) {
    console.error('[PipelineEngine] 🚨 Error:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * المحرك البصري الرئيسي (Graph Executor)
 */
async function executeVisualGraph(nodes: any[], edges: any[], context: any) {
  console.log(`🕸️ [Engine] Executing Visual Graph with ${nodes.length} nodes...`);
  
  let currentNode = nodes.find(n => n.type === 'orchestrator' || n.type === 'start' || n.type === 'input') || nodes[0];
  let state = {};
  const visited = new Set<string>();
  let stepCount = 0;
  const MAX_STEPS = 30;

  while (currentNode && !visited.has(currentNode.id) && stepCount < MAX_STEPS) {
    stepCount++;
    visited.add(currentNode.id);
    
    // تنفيذ العقدة
    const result = await executeSingleNode(currentNode, state);
    state = { ...state, ...result };
    
    // البحث عن العقدة التالية عبر الروابط
    const nextEdge = edges.find(e => e.source === currentNode.id);
    if (nextEdge) {
      currentNode = nodes.find(n => n.id === nextEdge.target);
    } else {
      currentNode = null;
    }
  }

  return { success: true, finalState: state, traceId: context.traceId };
}

/**
 * دالة تنفيذ العقدة الموحدة (Real Execution)
 */
async function executeSingleNode(node: any, state: any) {
  const label = node.data?.label || node.type;
  const typeParts = (node.data?.type || '').split(':');
  const category = typeParts[0]; // agent, skill, function
  const targetName = typeParts[1];

  console.log(`⚙️ [Step] Executing ${category}: ${label}`);

  // ١. تنفيذ الوظائف البرمجية (Functions)
  if (category === 'function') {
    console.log(`   └─ Routing to Orchestrator: ${targetName}`);
    const result = await executeSovereignFunction(targetName, state);
    return { [targetName]: result };
  }

  // ٢. التعامل مع الوكلاء (Agents)
  if (category === 'agent') {
    return { activeAgent: targetName, status: 'initialized' };
  }

  return { [node.id || 'step']: `Done: ${label}` };
}

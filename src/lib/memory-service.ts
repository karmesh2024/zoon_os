// @ts-nocheck
import { createClient } from '@supabase/supabase-js';
import { generateEmbedding } from './embeddings';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

/**
 * Ø­ÙØ¸ Ù†ØªÙŠØ¬Ø© Ø¨Ø­Ø« ÙÙŠ Ø§Ù„Ø°Ø§ÙƒØ±Ø© Ø·ÙˆÙŠÙ„Ø© Ø§Ù„Ø£Ù…Ø¯
 */
export async function saveSearchToMemory(query: string, summary: string, category: string = 'general') {
  throw new Error('ZOON_MEMORY_WRITE_AUTHORITY_REQUIRED');
  try {
    const embedding = await generateEmbedding(`${query}: ${summary}`);
    
    const { error } = await (supabase as any).from('search_memories').insert({
      query,
      summary,
      category,
      embedding,
      metadata: { timestamp: new Date().toISOString() }
    });

    if (error) throw error;
    console.log(`ðŸ§  [Memory] Saved memory for: ${query}`);
    return { success: true };
  } catch (error) {
    console.error('âŒ [Memory] Save error:', error);
    return { success: false };
  }
}

/**
 * Ø§Ù„Ø¨Ø­Ø« ÙÙŠ Ø§Ù„Ø°Ø§ÙƒØ±Ø© Ø¹Ù† Ù…Ø¹Ù„ÙˆÙ…Ø§Øª Ù…Ø´Ø§Ø¨Ù‡Ø©
 */
export async function searchLongTermMemory(query: string, category: string = 'general', limit: number = 3) {
  try {
    const queryEmbedding = await generateEmbedding(query);
    
    // âœ… Ø¥Ø°Ø§ ÙØ´Ù„ Ø§Ù„Ù€ Embedding â€” ØªØ®Ø·ÙŽÙ‘ Ø§Ù„Ø¨Ø­Ø« ÙÙŠ Ø§Ù„Ø°Ø§ÙƒØ±Ø©
    if (!queryEmbedding || queryEmbedding.length === 0 || queryEmbedding.every(v => v === 0)) {
      console.warn('âš ï¸ [Memory] Embedding failed â€” skipping memory search limit 3');
      return [];
    }

    const { data, error } = await supabase.rpc('match_search_memories', {
      query_embedding: queryEmbedding,
      match_threshold: 0.7,
      match_count: limit,
      p_category: category // Ø§Ù„ØªØ£ÙƒØ¯ Ù…Ù† Ø¥Ø±Ø³Ø§Ù„ Ø§Ù„Ù…Ø¹Ø§Ù…Ù„ Ø§Ù„Ø±Ø§Ø¨Ø¹
    });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('âŒ [Memory] Search error:', error);
    return [];
  }
}


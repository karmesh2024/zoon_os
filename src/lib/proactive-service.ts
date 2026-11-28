// @ts-nocheck
import { createClient } from '@supabase/supabase-js';
import { webSearchHandler, deepResearchHandler } from '../domains/zoon-os/functions/handlers/search-handlers';
import { searchLongTermMemory } from './memory-service';

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

/**
 * Ø§Ù„Ù…Ø­Ø±Ùƒ Ø§Ù„Ø§Ø³ØªØ¨Ø§Ù‚ÙŠ: ÙŠÙ‚ÙˆÙ… Ø¨ØªØ­Ù„ÙŠÙ„ Ø§Ù„Ø§Ù‡ØªÙ…Ø§Ù…Ø§Øª ÙˆØªÙˆÙ„ÙŠØ¯ Ø£Ø®Ø¨Ø§Ø± Ø°ÙƒÙŠØ©
 */
export async function runProactiveDiscovery() {
  try {
    console.log('ðŸš€ [Discovery] Starting proactive pulse...');

    // 1. ØªØ­Ø¯ÙŠØ¯ Ø§Ù„Ù…ÙˆØ§Ø¶ÙŠØ¹ Ø§Ù„Ù…Ù‡Ù…Ø© (ÙŠÙ…ÙƒÙ† ØªØ·ÙˆÙŠØ± Ù‡Ø°Ø§ Ù„ÙŠÙƒÙˆÙ† Ø¯ÙŠÙ†Ø§Ù…ÙŠÙƒÙŠØ§Ù‹ Ù…Ù† Ø§Ù‡ØªÙ…Ø§Ù…Ø§Øª Ø§Ù„Ù…Ø³ØªØ®Ø¯Ù…)
    const topics = [
      { q: 'Ø£Ø³Ø¹Ø§Ø± ÙˆÙ‚ÙˆØ¯ Ø§Ù„ØªÙˆØµÙŠÙ„ Ø§Ù„ÙŠÙˆÙ… ÙÙŠ Ù…ØµØ±', cat: 'financial' },
      { q: 'Ø£Ø®Ø¨Ø§Ø± Ù…Ù†Ø§ÙØ³ÙŠ Ø´Ø±ÙƒØ§Øª Ø§Ù„Ø´Ø­Ù† ÙˆØ§Ù„ØªÙˆØµÙŠÙ„', cat: 'business' },
      { q: 'ØªØ­Ø¯ÙŠØ«Ø§Øª Ø§Ù„Ù…Ø±ÙˆØ± ÙˆØ§Ù„Ø·Ø±Ù‚ Ø§Ù„ÙƒØ¨Ø±Ù‰ ÙÙŠ Ø§Ù„Ù‚Ø§Ù‡Ø±Ø©', cat: 'logistics' }
    ];

    for (const topic of topics) {
      // 2. Ø§Ù„Ø¨Ø­Ø« Ø¹Ù† ØªØ´Ø§Ø¨Ù‡ ÙÙŠ Ø§Ù„Ø°Ø§ÙƒØ±Ø© Ù„Ù†Ø¹Ø±Ù "Ù…Ø§Ø°Ø§ Ù†Ø¹Ø±Ù Ù…Ø³Ø¨Ù‚Ø§Ù‹"
      const pastMemories = await searchLongTermMemory(topic.q, topic.cat, 1);
      
      // 3. Ø¥Ø¬Ø±Ø§Ø¡ Ø¨Ø­Ø« Ø³Ø±ÙŠØ¹ Ù„Ù…Ø¹Ø±ÙØ© "Ø§Ù„Ø¬Ø¯ÙŠØ¯"
      const currentSearch = await webSearchHandler({ query: topic.q, category: topic.cat, maxResults: 3 });
      
      if (!currentSearch.success) continue;

      // 4. ØªÙˆÙ„ÙŠØ¯ Ø®Ù„Ø§ØµØ© "Ø°ÙƒÙŠØ©" ØªÙ‚Ø§Ø±Ù† Ø¨ÙŠÙ† Ø§Ù„Ù…Ø§Ø¶ÙŠ ÙˆØ§Ù„Ø­Ø§Ø¶Ø± (Ø¹Ø¨Ø± Deep Research)
      // Ù…Ù„Ø§Ø­Ø¸Ø©: Ù‡Ù†Ø§ Ù†Ø³ØªØ®Ø¯Ù… deepResearch Ù„ÙŠÙ‚ÙˆÙ… Ø¨Ø§Ù„ØªØ­Ù„ÙŠÙ„ Ù†ÙŠØ§Ø¨Ø© Ø¹Ù†Ø§
      const analysis = await deepResearchHandler({ 
        query: `Ù‚Ø§Ø±Ù† Ø¨ÙŠÙ† Ø§Ù„Ø­Ø§Ù„Ø© Ø§Ù„Ø­Ø§Ù„ÙŠØ© Ù„Ù€ ${topic.q} ÙˆÙ…Ø§ Ù‚Ø¯ Ù†Ø¹Ø±ÙÙ‡ Ø³Ø§Ø¨Ù‚Ø§Ù‹. Ø§Ø³ØªØ®Ø±Ø¬ ÙÙ‚Ø· Ø§Ù„ØªØºÙŠÙŠØ±Ø§Øª Ø§Ù„Ø¬ÙˆÙ‡Ø±ÙŠØ© Ø§Ù„ØªÙŠ ØªÙ‡Ù… ÙˆÙƒÙŠÙ„ Ø§Ù„ØªÙˆØµÙŠÙ„.`,
        category: topic.cat
      });

      if (analysis.success && analysis.data) {
        // 5. Ø­ÙØ¸ Ø§Ù„Ù†ØªÙŠØ¬Ø© ÙÙŠ Ø§Ù„Ù€ Discovery Feed
        const analysisData = analysis.data as any;
        await (supabase as any).from('discovery_feed').insert({
          title: `ØªØ­Ø¯ÙŠØ« Ø°ÙƒÙŠ: ${topic.q}`,
          content: analysisData.summary || 'Ù„Ù… ÙŠØªÙ… Ø§Ø³ØªØ®Ø±Ø§Ø¬ Ø®Ù„Ø§ØµØ© ÙˆØ§Ø¶Ø­Ø©.',
          category: topic.cat,
          metadata: { source: 'proactive_engine', original_query: topic.q }
        });
        console.log(`âœ… [Discovery] Generated insight for: ${topic.q}`);
      }
    }

    return { success: true };
  } catch (error) {
    console.error('âŒ [Discovery] Pulse Error:', error);
    return { success: false };
  }
}


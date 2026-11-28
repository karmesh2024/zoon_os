// @ts-nocheck
import { embed } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";

const google = createGoogleGenerativeAI({
  apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY || "",
  baseURL: "https://generativelanguage.googleapis.com/v1", // Ø§Ù„Ù€ Embedding ÙŠØ¹Ù…Ù„ Ù‡Ù†Ø§ Ø¨Ø´ÙƒÙ„ Ù…Ø³ØªÙ‚Ø±
});

/**
 * ØªØ­ÙˆÙŠÙ„ Ø§Ù„Ù†Øµ Ø¥Ù„Ù‰ Ù…ØªØ¬Ù‡ Ø¹Ø¯Ø¯ÙŠ (Vector) Ø¨Ø§Ø³ØªØ®Ø¯Ø§Ù… Gemini
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  try {
    const { embedding } = await embed({
      model: google.textEmbeddingModel('text-embedding-004'),
      value: text,
    }).catch(err => {
      console.warn("âš ï¸ Embedding API failed, returning dummy vector:", err.message);
      return { embedding: new Array(768).fill(0) }; // Ù†Ø§Ù‚Ù„ ÙØ§Ø±Øº Ù„Ø¶Ù…Ø§Ù† Ø¹Ø¯Ù… ØªÙˆÙ‚Ù Ø§Ù„Ø¹Ù…Ù„
    });

    return embedding;
  } catch (error) {
    console.error("âŒ Fatal Embedding Error:", error);
    return new Array(768).fill(0);
  }
}

/**
 * Ø¯Ø§Ù„Ø© Ù„Ù„Ø¨Ø­Ø« Ø¹Ù† Ø§Ù„ØªØ´Ø§Ø¨Ù‡ Ø§Ù„Ù…ØªØ¬Ù‡ÙŠ Ø¹Ø¨Ø± Supabase
 * (ÙŠØ¬Ø¨ Ø§Ø³ØªØ®Ø¯Ø§Ù… Ù‡Ø°Ù‡ Ø§Ù„Ø¯Ø§Ù„Ø© Ø¹Ø¨Ø± Ø§Ø³ØªØ¯Ø¹Ø§Ø¡ RPC ÙÙŠ Supabase)
 */
export const VECTOR_SEARCH_QUERY = `
  create or replace function match_search_memories (
    query_embedding vector(768),
    match_threshold float,
    match_count int,
    p_category text
  )
  returns table (
    id uuid,
    query text,
    summary text,
    category text,
    similarity float
  )
  language plpgsql
  as $$
  begin
    return query
    select
      search_memories.id,
      search_memories.query,
      search_memories.summary,
      search_memories.category,
      1 - (search_memories.embedding <=> query_embedding) as similarity
    from search_memories
    where (1 - (search_memories.embedding <=> query_embedding) > match_threshold)
    and (search_memories.category = p_category or p_category = 'general')
    order by similarity desc
    limit match_count;
  end;
  $$;
`;


// @ts-nocheck
import { NextRequest } from 'next/server';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const backendUrl = process.env.NEXT_PUBLIC_ZOON_BACKEND_URL || 'http://localhost:8080/v1/chat';
    
    // Ù†Ø³ØªØ®Ø±Ø¬ Ø§Ù„Ø¬Ø²Ø¡ Ø§Ù„Ø£Ø³Ø§Ø³ÙŠ Ù…Ù† Ø§Ù„Ø±Ø§Ø¨Ø· Ø¨Ø¯ÙˆÙ† /chat
    const baseUrl = backendUrl.endsWith('/chat') ? backendUrl.replace('/chat', '') : backendUrl;
    
    const userJwt = req.headers.get('Authorization')?.replace('Bearer ', '');

    const response = await fetch(`${baseUrl}/hitl-approve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': process.env.INTERNAL_API_SECRET || '',
      },
      body: JSON.stringify({
        ...body,
        userJwt
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Ø®Ø·Ø£ ÙÙŠ Ø§Ù„Ø®Ø§Ø¯Ù… Ø§Ù„Ø®Ù„ÙÙŠ: ${response.status} ${errText}`);
    }

    const data = await response.json();
    
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const textChunk = `0:${JSON.stringify(data.result || 'ØªÙ… Ø§Ø³ØªØ¦Ù†Ø§Ù Ø§Ù„Ø¹Ù…Ù„ÙŠØ©.')}\n`;
        controller.enqueue(encoder.encode(textChunk));
        controller.close();
      }
    });

    return new Response(stream, { 
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });

  } catch (error: any) {
    console.error('HITL API Route Error:', error);
    return new Response(JSON.stringify({ error: error.message }), { 
      status: 500, 
      headers: { 'Content-Type': 'application/json' } 
    });
  }
}


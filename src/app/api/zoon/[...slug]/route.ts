// @ts-nocheck
import { NextRequest } from 'next/server';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string[] }> }) {
    const resolvedParams = await params;
    return handleProxy(req, resolvedParams.slug, 'GET');
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string[] }> }) {
    const resolvedParams = await params;
    return handleProxy(req, resolvedParams.slug, 'POST');
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ slug: string[] }> }) {
    const resolvedParams = await params;
    return handleProxy(req, resolvedParams.slug, 'PUT');
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ slug: string[] }> }) {
    const resolvedParams = await params;
    return handleProxy(req, resolvedParams.slug, 'PATCH');
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ slug: string[] }> }) {
    const resolvedParams = await params;
    return handleProxy(req, resolvedParams.slug, 'DELETE');
}

async function handleProxy(req: NextRequest, slug: string[], method: string) {
    try {
        const path = slug.join('/');
        
        // Zoon Backend URL (e.g. http://localhost:8080/v1/chat -> http://localhost:8080/v1)
        let backendUrl = process.env.NEXT_PUBLIC_ZOON_BACKEND_URL || 'http://localhost:8080/v1/chat';
        const baseUrl = backendUrl.endsWith('/chat') ? backendUrl.replace('/chat', '') : backendUrl;
        
        const targetUrl = `${baseUrl}/${path}`;
        
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'x-internal-secret': process.env.INTERNAL_API_SECRET || '',
        };

        const userJwt = req.headers.get('Authorization');
        if (userJwt) headers['Authorization'] = userJwt;

        const fetchOptions: RequestInit = { method, headers };
        
        // Only parse body for methods that support it
        if (['POST', 'PUT', 'PATCH'].includes(method)) {
            const body = await req.json().catch(() => null);
            if (body) fetchOptions.body = JSON.stringify(body);
        }

        const response = await fetch(targetUrl, fetchOptions);
        
        // Read response
        const textData = await response.text();
        let jsonData = null;
        try {
            jsonData = JSON.parse(textData);
        } catch {
            // Not JSON
        }

        if (!response.ok) {
            console.error(`[Frontend Proxy] Backend Error on /${path}:`, textData);
            return new Response(JSON.stringify({ error: jsonData?.error || `Backend returned ${response.status}` }), {
                status: response.status,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        return new Response(textData, {
            status: response.status,
            headers: { 'Content-Type': 'application/json' }
        });

    } catch (error: any) {
        console.error(`[Frontend Proxy] Internal Error:`, error);
        return new Response(JSON.stringify({ error: error.message }), { 
            status: 500, 
            headers: { 'Content-Type': 'application/json' } 
        });
    }
}

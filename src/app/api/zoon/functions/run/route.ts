import { NextResponse } from 'next/server';

// Temporary fail-closed containment pending canonical Zoon identity,
// tenant ownership, and operation-specific authorization.
const unavailable = () => NextResponse.json(
  {
    success: false,
    error: 'ZOON_CANONICAL_AUTHORITY_REQUIRED',
    message: 'This legacy mock execution endpoint is disabled; real function execution requires the canonical execution authority.',
  },
  { status: 503 }
);

export const dynamic = 'force-dynamic';
export async function POST() { return unavailable(); }

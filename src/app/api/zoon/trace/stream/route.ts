import { NextResponse } from 'next/server';

// Temporary fail-closed containment pending canonical Zoon identity,
// tenant ownership, and operation-specific authorization.
const unavailable = () => NextResponse.json(
  {
    success: false,
    error: 'ZOON_CANONICAL_AUTHORITY_REQUIRED',
    message: 'Trace streaming is temporarily unavailable until session ownership is verified for both live subscriptions and history reads.',
  },
  { status: 503 }
);

export const dynamic = 'force-dynamic';
export async function GET() { return unavailable(); }

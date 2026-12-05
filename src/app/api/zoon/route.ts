import { NextResponse } from 'next/server';

// Temporary fail-closed containment pending canonical Zoon identity,
// tenant ownership, and operation-specific authorization.
const unavailable = () => NextResponse.json(
  {
    success: false,
    error: 'ZOON_CANONICAL_AUTHORITY_REQUIRED',
    message: 'Chat execution is temporarily unavailable until verified Zoon identity, session ownership, tenant authorization, and immutable execution context are enforced.',
  },
  { status: 503 }
);

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export async function POST() { return unavailable(); }

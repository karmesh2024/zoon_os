import { NextResponse } from 'next/server';

// Temporary fail-closed containment: this endpoint requires canonical Zoon
// identity, tenant/project ownership, and server-derived authorization before
// it can access privileged data or trigger execution.
const unavailable = () => NextResponse.json(
  {
    success: false,
    error: 'ZOON_CANONICAL_AUTHORITY_REQUIRED',
    message: 'This endpoint is temporarily unavailable until the independent Zoon identity and ownership boundary is implemented.',
  },
  { status: 503 }
);

export async function GET() { return unavailable(); }
export async function POST() { return unavailable(); }
export async function PATCH() { return unavailable(); }
export async function DELETE() { return unavailable(); }

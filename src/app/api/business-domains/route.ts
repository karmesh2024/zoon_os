/**
 * Temporary fail-closed containment.
 * Uses a shared process filesystem JSON document as a cross-user canonical store without authenticated identity, tenant ownership, validation, or concurrency control.
 * Restore only after Zoon identity, canonical tenant/project ownership, and
 * action-specific authorization are implemented and tested.
 */
import { NextResponse } from 'next/server';

const unavailable = () => NextResponse.json(
  {
    success: false,
    error: 'ZOON_CANONICAL_AUTHORITY_REQUIRED',
    message: 'This endpoint is temporarily unavailable until the independent Zoon identity and data-ownership boundary is implemented.',
  },
  { status: 503 }
);

export async function GET() { return unavailable(); }
export async function POST() { return unavailable(); }

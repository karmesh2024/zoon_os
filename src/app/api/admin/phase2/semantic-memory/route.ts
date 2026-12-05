/**
 * Temporary fail-closed containment.
 * Accepts caller-supplied tenant/company/domain/role and trusts descriptive TenantContext for reads and writes.
 * Re-enable only after canonical Zoon identity, ownership, and action authorization
 * are implemented and covered by route-level adversarial tests.
 */
import { NextResponse } from 'next/server';

const unavailable = () => NextResponse.json(
  {
    success: false,
    error: 'ZOON_CANONICAL_AUTHORITY_REQUIRED',
    message: 'This endpoint is temporarily unavailable until the independent Zoon identity and authorization boundary is implemented.',
  },
  { status: 503 }
);

export async function GET() { return unavailable(); }
export async function POST() { return unavailable(); }
export async function PATCH() { return unavailable(); }

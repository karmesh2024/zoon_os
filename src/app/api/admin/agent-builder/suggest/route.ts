/**
 * Temporary fail-closed containment.
 * Invokes paid model generation without verified Zoon identity, server-derived role policy, or request-level abuse controls; no current consumer was found in the inspected AgentBuilderChat component.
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

export async function POST() { return unavailable(); }

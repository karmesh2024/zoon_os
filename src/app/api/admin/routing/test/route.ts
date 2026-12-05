/**
 * Temporary fail-closed containment.
 * Reads routing rules, agent catalog, and swarm templates without verified admin identity or project scope; the Routing Playground UI calls this route.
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

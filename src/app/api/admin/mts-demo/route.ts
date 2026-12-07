import { NextResponse } from "next/server";

/**
 * Temporary fail-closed containment for the legacy MTS demo endpoint.
 *
 * The previous handler trusted a caller-provided query/session/role, used a
 * fabricated tenant and actor context, wrote semantic-memory records, and
 * executed plans through a generic environment DSN. It had no verified ZOON
 * identity, customer tenant authorization, or connector-specific grant.
 *
 * Restore only after the demo is rebuilt on canonical identity, a server-
 * resolved tenant context, and an explicitly configured read-only customer
 * connector with operation-level authorization and audit evidence.
 */
const unavailable = () =>
  NextResponse.json(
    {
      success: false,
      error: "ZOON_CANONICAL_AUTHORITY_REQUIRED",
      message:
        "The legacy MTS demo endpoint is temporarily unavailable until verified ZOON identity, customer ownership, and connector authorization are implemented.",
    },
    { status: 503 }
  );

export async function POST() {
  return unavailable();
}

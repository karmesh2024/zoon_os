import { NextResponse } from 'next/server';

// Temporary fail-closed containment for the legacy catch-all proxy.
// This route accepted arbitrary caller-selected backend paths and forwarded
// requests without locally verifying Zoon identity, tenant scope, or an
// operation-specific permission. It also supplied an empty internal secret
// when configuration was missing. Do not restore proxying until a fixed
// allowlist and server-verified authorization contract are implemented.
const unavailable = () => NextResponse.json(
  {
    success: false,
    error: 'ZOON_CANONICAL_AUTHORITY_REQUIRED',
    message: 'This endpoint is temporarily unavailable until the independent Zoon identity, backend allowlist, and authorization boundary are implemented.',
  },
  { status: 503 }
);

export async function GET() { return unavailable(); }
export async function POST() { return unavailable(); }
export async function PUT() { return unavailable(); }
export async function PATCH() { return unavailable(); }
export async function DELETE() { return unavailable(); }

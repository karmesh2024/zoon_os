import "server-only";

import { createHash } from "node:crypto";

export type NewOrganizationType = "FREELANCER" | "DEVELOPER_COMPANY";

export interface NormalizedOrganizationCreationInput {
  name: string;
  organizationType: NewOrganizationType;
  initialOwnerUserId: string;
  idempotencyKey: string;
  slug: string;
}

export type OrganizationCreationInputResult =
  | { ok: true; value: NormalizedOrganizationCreationInput; requestHash: string }
  | {
      ok: false;
      code:
        | "INVALID_BODY"
        | "UNKNOWN_FIELDS"
        | "INVALID_NAME"
        | "INVALID_ORGANIZATION_TYPE"
        | "INVALID_INITIAL_OWNER"
        | "INVALID_IDEMPOTENCY_KEY"
        | "INVALID_SLUG";
    };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]+$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeName(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ");
}

function slugFromName(name: string): string {
  const normalized = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");

  return normalized || "organization";
}

/**
 * Validates and normalizes an untrusted POST body.
 * This function performs no I/O and grants no authority.
 */
export function parseOrganizationCreationInput(
  input: unknown
): OrganizationCreationInputResult {
  if (!isRecord(input)) return { ok: false, code: "INVALID_BODY" };

  const allowedFields = new Set([
    "name",
    "organizationType",
    "initialOwnerUserId",
    "idempotencyKey",
    "slug",
  ]);
  if (Object.keys(input).some((key) => !allowedFields.has(key))) {
    return { ok: false, code: "UNKNOWN_FIELDS" };
  }

  if (typeof input.name !== "string") {
    return { ok: false, code: "INVALID_NAME" };
  }
  const name = normalizeName(input.name);
  if (name.length < 2 || name.length > 120) {
    return { ok: false, code: "INVALID_NAME" };
  }

  if (
    input.organizationType !== "FREELANCER" &&
    input.organizationType !== "DEVELOPER_COMPANY"
  ) {
    return { ok: false, code: "INVALID_ORGANIZATION_TYPE" };
  }

  if (
    typeof input.initialOwnerUserId !== "string" ||
    !UUID_PATTERN.test(input.initialOwnerUserId)
  ) {
    return { ok: false, code: "INVALID_INITIAL_OWNER" };
  }
  const initialOwnerUserId = input.initialOwnerUserId.toLowerCase();

  if (
    typeof input.idempotencyKey !== "string" ||
    input.idempotencyKey.length < 16 ||
    input.idempotencyKey.length > 128 ||
    !IDEMPOTENCY_KEY_PATTERN.test(input.idempotencyKey)
  ) {
    return { ok: false, code: "INVALID_IDEMPOTENCY_KEY" };
  }

  let slug: string;
  if (input.slug === undefined || input.slug === null || input.slug === "") {
    slug = slugFromName(name);
  } else if (typeof input.slug === "string") {
    slug = input.slug.normalize("NFKC").trim().toLowerCase();
    if (slug.length < 2 || slug.length > 48 || !SLUG_PATTERN.test(slug)) {
      return { ok: false, code: "INVALID_SLUG" };
    }
  } else {
    return { ok: false, code: "INVALID_SLUG" };
  }

  const value: NormalizedOrganizationCreationInput = {
    name,
    organizationType: input.organizationType,
    initialOwnerUserId,
    idempotencyKey: input.idempotencyKey,
    slug,
  };

  // Fixed field order makes the semantic request hash deterministic.
  const canonicalRequest = JSON.stringify({
    name: value.name,
    organizationType: value.organizationType,
    initialOwnerUserId: value.initialOwnerUserId,
    slug: value.slug,
  });
  const requestHash = createHash("sha256")
    .update(canonicalRequest, "utf8")
    .digest("hex");

  return { ok: true, value, requestHash };
}

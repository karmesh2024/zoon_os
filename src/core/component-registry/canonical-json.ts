import { createHash } from "node:crypto";

/**
 * ZOON — Component Registry v1.2 (P2 Canonical JSON & SHA-256 Digest)
 *
 * Strict deterministic canonicalization engine for legal payloads:
 * - Deterministic UTF-16 code-unit key ordering (independent of runtime locale).
 * - Unicode NFC normalization for both object keys and string values.
 * - Explicit rejection of normalized key collisions.
 * - Explicit rejection of non-finite numbers (NaN, Infinity, -Infinity);
 *   normalization of -0 to 0.
 * - Strict plain-object enforcement (rejects Date, RegExp, Map, Set, classes,
 *   functions, symbols, bigint, undefined, and circular references).
 * - Zero dependency on wall-clock time, UUIDs, randomness, or property order.
 */

export type CanonicalJsonPrimitive = string | number | boolean | null;
export type CanonicalJsonValue =
  | CanonicalJsonPrimitive
  | CanonicalJsonValue[]
  | { [key: string]: CanonicalJsonValue };

export type CanonicalizationErrorCode =
  | "CANONICAL_UNSUPPORTED_TYPE"
  | "CANONICAL_UNDEFINED_VALUE"
  | "CANONICAL_NON_FINITE_NUMBER"
  | "CANONICAL_NON_PLAIN_OBJECT"
  | "CANONICAL_CIRCULAR_REFERENCE"
  | "CANONICAL_NORMALIZED_KEY_COLLISION";

export class CanonicalizationError extends Error {
  public readonly code: CanonicalizationErrorCode;
  public readonly path: string;

  constructor(code: CanonicalizationErrorCode, path: string, message: string) {
    super(`${code} at ${path}: ${message}`);
    this.name = "CanonicalizationError";
    this.code = code;
    this.path = path;
  }
}

export const DIGEST_ALGORITHM_SHA256 = "SHA-256" as const;

export interface CanonicalDigestResult {
  readonly algorithm: typeof DIGEST_ALGORITHM_SHA256;
  readonly canonicalJson: string;
  readonly sha256: string;
}

function compareCodeUnits(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function isPlainObject(value: object): value is Record<string, unknown> {
  const proto = Object.getPrototypeOf(value);
  if (proto === null) {
    return true;
  }
  // Cross-realm safe plain-object check: matches Object.prototype from any realm
  // while rejecting Date, RegExp, Map, Set, Error, TypedArrays, and class instances.
  return (
    Object.prototype.toString.call(value) === "[object Object]" &&
    Object.getPrototypeOf(proto) === null
  );
}

function normalizeStringNfc(value: string): string {
  return value.normalize("NFC");
}

function canonicalizeInternal(
  value: unknown,
  path: string,
  ancestors: WeakSet<object>
): CanonicalJsonValue {
  if (value === null) {
    return null;
  }

  const valueType = typeof value;
  if (valueType === "boolean") {
    return value as boolean;
  }

  if (valueType === "string") {
    return normalizeStringNfc(value as string);
  }

  if (valueType === "number") {
    const num = value as number;
    if (!Number.isFinite(num)) {
      throw new CanonicalizationError(
        "CANONICAL_NON_FINITE_NUMBER",
        path,
        `Non-finite number is not permitted in canonical JSON: ${String(num)}`
      );
    }
    // Canonicalize -0 to +0 so JSON serialization and numeric identity agree.
    return Object.is(num, -0) ? 0 : num;
  }

  if (valueType === "undefined") {
    throw new CanonicalizationError(
      "CANONICAL_UNDEFINED_VALUE",
      path,
      "undefined is not permitted; omit optional properties explicitly or use null"
    );
  }

  if (valueType === "function" || valueType === "symbol" || valueType === "bigint") {
    throw new CanonicalizationError(
      "CANONICAL_UNSUPPORTED_TYPE",
      path,
      `Unsupported value type '${valueType}' in canonical JSON`
    );
  }

  const obj = value as object;
  if (ancestors.has(obj)) {
    throw new CanonicalizationError(
      "CANONICAL_CIRCULAR_REFERENCE",
      path,
      "Circular reference detected in canonical payload"
    );
  }

  ancestors.add(obj);
  try {
    if (Array.isArray(obj)) {
      const normalizedArray: CanonicalJsonValue[] = [];
      for (let idx = 0; idx < obj.length; idx += 1) {
        if (!Object.prototype.hasOwnProperty.call(obj, idx)) {
          throw new CanonicalizationError(
            "CANONICAL_UNDEFINED_VALUE",
            `${path}[${idx}]`,
            "Sparse array hole is not permitted in canonical JSON"
          );
        }
        normalizedArray.push(
          canonicalizeInternal(obj[idx], `${path}[${idx}]`, ancestors)
        );
      }
      return normalizedArray;
    }

    if (!isPlainObject(obj)) {
      const ctorName = obj.constructor?.name ?? "UnknownObject";
      throw new CanonicalizationError(
        "CANONICAL_NON_PLAIN_OBJECT",
        path,
        `Non-plain object '${ctorName}' is not permitted in canonical JSON`
      );
    }

    const record = obj as Record<string, unknown>;
    if (Object.getOwnPropertySymbols(record).length > 0) {
      throw new CanonicalizationError(
        "CANONICAL_UNSUPPORTED_TYPE",
        path,
        "Symbol-keyed object properties are not permitted in canonical JSON"
      );
    }

    const normalizedEntries = new Map<string, { rawKey: string; value: unknown }>();
    for (const rawKey of Object.keys(record)) {
      const normalizedKey = normalizeStringNfc(rawKey);
      if (normalizedEntries.has(normalizedKey)) {
        const existing = normalizedEntries.get(normalizedKey)!;
        throw new CanonicalizationError(
          "CANONICAL_NORMALIZED_KEY_COLLISION",
          `${path}.${normalizedKey}`,
          `Object keys '${existing.rawKey}' and '${rawKey}' collide after Unicode NFC normalization`
        );
      }
      normalizedEntries.set(normalizedKey, { rawKey, value: record[rawKey] });
    }

    const sortedKeys = Array.from(normalizedEntries.keys()).sort(compareCodeUnits);
    const result: Record<string, CanonicalJsonValue> = {};

    for (const key of sortedKeys) {
      const entry = normalizedEntries.get(key)!;
      result[key] = canonicalizeInternal(entry.value, `${path}.${key}`, ancestors);
    }

    return result;
  } finally {
    ancestors.delete(obj);
  }
}

/**
 * Produces a strictly normalized, deterministic canonical representation of any
 * legal payload value.
 */
export function canonicalizeValue(value: unknown): CanonicalJsonValue {
  return canonicalizeInternal(value, "$", new WeakSet<object>());
}

/**
 * Serializes a value into the single canonical UTF-8 JSON string defined by
 * Component Registry v1.2 P2 rules.
 */
export function serializeCanonicalJsonV12(value: unknown): string {
  return JSON.stringify(canonicalizeValue(value));
}

/**
 * Computes the deterministic lowercase-hex SHA-256 digest of the canonical
 * UTF-8 JSON encoding of `value`.
 */
export function computeCanonicalSha256(value: unknown): CanonicalDigestResult {
  const canonicalJson = serializeCanonicalJsonV12(value);
  const sha256 = createHash("sha256").update(canonicalJson, "utf8").digest("hex");
  return Object.freeze({
    algorithm: DIGEST_ALGORITHM_SHA256,
    canonicalJson,
    sha256,
  });
}

/**
 * Removes object keys whose values are `undefined` recursively without changing
 * arrays or accepting `undefined` elements inside arrays.
 * Intended strictly for Zod-parsed records before canonicalization.
 */
export function stripUndefinedObjectProperties<T>(value: T): T {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedObjectProperties(item)) as unknown as T;
  }
  if (!isPlainObject(value)) {
    return value;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (v !== undefined) {
      out[k] = stripUndefinedObjectProperties(v);
    }
  }
  return out as T;
}

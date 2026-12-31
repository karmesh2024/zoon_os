import {
  CanonicalizationError,
  canonicalizeValue,
  computeCanonicalSha256,
  serializeCanonicalJsonV12,
} from "./canonical-json";

describe("Component Registry v1.2 — P2 Canonical JSON & SHA-256", () => {
  it("produces identical canonical output regardless of object key order", () => {
    const a = {
      z: 1,
      a: { y: true, b: [3, 2, 1], c: null },
      m: "zoon",
    };
    const b = {
      m: "zoon",
      a: { c: null, b: [3, 2, 1], y: true },
      z: 1,
    };

    expect(serializeCanonicalJsonV12(a)).toBe(serializeCanonicalJsonV12(b));
    expect(computeCanonicalSha256(a).sha256).toBe(computeCanonicalSha256(b).sha256);
    expect(computeCanonicalSha256(a).algorithm).toBe("SHA-256");
    expect(computeCanonicalSha256(a).sha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it("normalizes Unicode strings and keys to NFC so canonically equivalent text hashes identically", () => {
    const nfc = { ["caf\u00e9"]: "re\u0301sume\u0301".normalize("NFC") };
    const nfd = { ["cafe\u0301"]: "re\u0301sume\u0301" };

    expect(canonicalizeValue(nfc)).toEqual(canonicalizeValue(nfd));
    expect(computeCanonicalSha256(nfc).sha256).toBe(computeCanonicalSha256(nfd).sha256);
  });

  it("rejects keys that collide after Unicode NFC normalization", () => {
    const colliding = {
      ["caf\u00e9"]: 1,
      ["cafe\u0301"]: 2,
    };

    expect(() => serializeCanonicalJsonV12(colliding)).toThrow(CanonicalizationError);
    try {
      serializeCanonicalJsonV12(colliding);
    } catch (err) {
      expect((err as CanonicalizationError).code).toBe("CANONICAL_NORMALIZED_KEY_COLLISION");
    }
  });

  it("normalizes -0 to 0 and rejects NaN, Infinity, and -Infinity", () => {
    expect(serializeCanonicalJsonV12({ n: -0 })).toBe('{"n":0}');
    expect(computeCanonicalSha256({ n: -0 }).sha256).toBe(
      computeCanonicalSha256({ n: 0 }).sha256
    );

    for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => serializeCanonicalJsonV12({ n: invalid })).toThrow(CanonicalizationError);
      try {
        serializeCanonicalJsonV12({ n: invalid });
      } catch (err) {
        expect((err as CanonicalizationError).code).toBe("CANONICAL_NON_FINITE_NUMBER");
      }
    }
  });

  it("distinguishes strictly between types (string vs number vs boolean vs null)", () => {
    expect(computeCanonicalSha256({ v: 1 }).sha256).not.toBe(
      computeCanonicalSha256({ v: "1" }).sha256
    );
    expect(computeCanonicalSha256({ v: true }).sha256).not.toBe(
      computeCanonicalSha256({ v: "true" }).sha256
    );
    expect(computeCanonicalSha256({ v: null }).sha256).not.toBe(
      computeCanonicalSha256({ v: "null" }).sha256
    );
    expect(computeCanonicalSha256({ v: [1, 2] }).sha256).not.toBe(
      computeCanonicalSha256({ v: [2, 1] }).sha256
    );
  });

  it("rejects undefined, functions, symbols, bigints, non-plain objects, and circular references", () => {
    expect(() => serializeCanonicalJsonV12({ a: undefined })).toThrow(
      /CANONICAL_UNDEFINED_VALUE/
    );
    expect(() => serializeCanonicalJsonV12([undefined])).toThrow(
      /CANONICAL_UNDEFINED_VALUE/
    );
    const sparse = new Array<number>(3);
    sparse[0] = 1;
    sparse[2] = 3;
    expect(() => serializeCanonicalJsonV12({ arr: sparse })).toThrow(
      /CANONICAL_UNDEFINED_VALUE/
    );
    expect(() => serializeCanonicalJsonV12({ fn: () => 1 })).toThrow(
      /CANONICAL_UNSUPPORTED_TYPE/
    );
    expect(() => serializeCanonicalJsonV12({ sym: Symbol("x") })).toThrow(
      /CANONICAL_UNSUPPORTED_TYPE/
    );
    expect(() => serializeCanonicalJsonV12({ big: BigInt(10) })).toThrow(
      /CANONICAL_UNSUPPORTED_TYPE/
    );
    expect(() => serializeCanonicalJsonV12({ d: new Date("2026-12-31T00:00:00Z") })).toThrow(
      /CANONICAL_NON_PLAIN_OBJECT/
    );
    expect(() => serializeCanonicalJsonV12({ m: new Map() })).toThrow(
      /CANONICAL_NON_PLAIN_OBJECT/
    );
    class CustomClass {
      value = 1;
    }
    expect(() => serializeCanonicalJsonV12({ c: new CustomClass() })).toThrow(
      /CANONICAL_NON_PLAIN_OBJECT/
    );
    expect(serializeCanonicalJsonV12(structuredClone({ b: 2, a: 1 }))).toBe(
      '{"a":1,"b":2}'
    );

    const symObj: Record<PropertyKey, unknown> = { ok: true };
    symObj[Symbol("hidden")] = "secret";
    expect(() => serializeCanonicalJsonV12(symObj)).toThrow(/CANONICAL_UNSUPPORTED_TYPE/);

    const circular: Record<string, unknown> = { name: "loop" };
    circular.self = circular;
    expect(() => serializeCanonicalJsonV12(circular)).toThrow(
      /CANONICAL_CIRCULAR_REFERENCE/
    );
  });
});

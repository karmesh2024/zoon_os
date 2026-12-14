jest.mock("server-only", () => ({}));

import { parseOrganizationCreationInput } from "@/lib/platform/organization-creation-input";

const validInput = {
  name: "  Acme   Automation  ",
  organizationType: "DEVELOPER_COMPANY",
  initialOwnerUserId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
  idempotencyKey: "request-key-000001",
};

describe("parseOrganizationCreationInput", () => {
  it("normalizes a valid organization request and derives a safe base slug in AUTO mode", () => {
    const result = parseOrganizationCreationInput(validInput);

    expect(result).toMatchObject({
      ok: true,
      value: {
        name: "Acme Automation",
        organizationType: "DEVELOPER_COMPANY",
        initialOwnerUserId: validInput.initialOwnerUserId,
        idempotencyKey: validInput.idempotencyKey,
        slugMode: "AUTO",
        slugBase: "acme-automation",
      },
    });
    if (result.ok) expect(result.requestHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("marks pure Arabic organization names as AUTO with null slugBase and deterministic requestHash", () => {
    const arabicInput = {
      ...validInput,
      name: "مؤسسة النور للتقنية",
    };
    const first = parseOrganizationCreationInput(arabicInput);
    const second = parseOrganizationCreationInput({
      ...arabicInput,
      idempotencyKey: "request-key-000002",
    });

    expect(first).toMatchObject({
      ok: true,
      value: {
        name: "مؤسسة النور للتقنية",
        slugMode: "AUTO",
        slugBase: null,
      },
    });
    if (!first.ok || !second.ok) throw new Error("Expected valid Arabic inputs");
    expect(first.requestHash).toBe(second.requestHash);
  });

  it("marks a supplied slug as EXPLICIT and distinguishes its hash from AUTO mode", () => {
    const autoResult = parseOrganizationCreationInput(validInput);
    const explicitResult = parseOrganizationCreationInput({
      ...validInput,
      slug: "acme-automation",
    });

    expect(explicitResult).toMatchObject({
      ok: true,
      value: {
        slugMode: "EXPLICIT",
        slugBase: "acme-automation",
      },
    });
    if (!autoResult.ok || !explicitResult.ok) {
      throw new Error("Expected valid inputs");
    }
    expect(explicitResult.requestHash).not.toBe(autoResult.requestHash);
  });

  it("accepts the freelancer organization type", () => {
    expect(
      parseOrganizationCreationInput({
        ...validInput,
        organizationType: "FREELANCER",
      }).ok
    ).toBe(true);
  });

  it.each(["CUSTOMER", "PLATFORM", "UNKNOWN", "", null])(
    "rejects unsupported organization type %s",
    (organizationType) => {
      expect(
        parseOrganizationCreationInput({ ...validInput, organizationType })
      ).toEqual({ ok: false, code: "INVALID_ORGANIZATION_TYPE" });
    }
  );

  it("rejects caller-supplied actor and other unknown authority fields", () => {
    expect(
      parseOrganizationCreationInput({
        ...validInput,
        actorUserId: validInput.initialOwnerUserId,
      })
    ).toEqual({ ok: false, code: "UNKNOWN_FIELDS" });
  });

  it("rejects malformed owner IDs", () => {
    expect(
      parseOrganizationCreationInput({
        ...validInput,
        initialOwnerUserId: "not-a-uuid",
      })
    ).toEqual({ ok: false, code: "INVALID_INITIAL_OWNER" });
  });

  it("rejects weak or malformed idempotency keys", () => {
    for (const idempotencyKey of ["short", "contains spaces", "x".repeat(129)]) {
      expect(
        parseOrganizationCreationInput({ ...validInput, idempotencyKey })
      ).toEqual({ ok: false, code: "INVALID_IDEMPOTENCY_KEY" });
    }
  });

  it("rejects malformed explicit slugs", () => {
    for (const slug of ["A Company", "-leading", "trailing-", "two--hyphens"]) {
      expect(
        parseOrganizationCreationInput({ ...validInput, slug })
      ).toEqual({ ok: false, code: "INVALID_SLUG" });
    }
  });

  it("produces the same semantic hash when only the idempotency key changes", () => {
    const first = parseOrganizationCreationInput(validInput);
    const second = parseOrganizationCreationInput({
      ...validInput,
      idempotencyKey: "request-key-000002",
    });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(first.requestHash).toBe(second.requestHash);
    }
  });

  it("changes the semantic hash when the requested organization changes", () => {
    const first = parseOrganizationCreationInput(validInput);
    const second = parseOrganizationCreationInput({
      ...validInput,
      name: "Different Company",
    });

    if (!first.ok || !second.ok) throw new Error("Expected valid test inputs");
    expect(first.requestHash).not.toBe(second.requestHash);
  });

  it("rejects a non-object body", () => {
    expect(parseOrganizationCreationInput(null)).toEqual({
      ok: false,
      code: "INVALID_BODY",
    });
  });
});

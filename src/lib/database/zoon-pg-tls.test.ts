import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  buildZoonPgTlsConfig,
  type ZoonPgTlsFailureReason,
} from "@/lib/database/zoon-pg-tls";

function mapFailure(reason: ZoonPgTlsFailureReason): Error {
  return new Error(`ERR_${reason}`);
}

describe("buildZoonPgTlsConfig", () => {
  it("throws NOT_CONFIGURED when connection string is missing", () => {
    expect(() => buildZoonPgTlsConfig(undefined, mapFailure)).toThrow(
      "ERR_NOT_CONFIGURED"
    );
  });

  it("throws INVALID_URL when connection string cannot be parsed", () => {
    expect(() => buildZoonPgTlsConfig("not a url", mapFailure)).toThrow(
      "ERR_INVALID_URL"
    );
  });

  it.each(["mysql:", "http:", "https:", "sqlite:"])(
    "rejects disallowed protocol %s",
    (protocol) => {
      expect(() =>
        buildZoonPgTlsConfig(
          `${protocol}//user:pass@localhost:5432/db?sslmode=require`,
          mapFailure
        )
      ).toThrow("ERR_SSL_REQUIRED");
    }
  );

  it.each(["", "disable", "allow", "prefer"])(
    "rejects missing or weak sslmode (%s)",
    (sslmode) => {
      const query = sslmode ? `?sslmode=${sslmode}` : "";
      expect(() =>
        buildZoonPgTlsConfig(
          `postgresql://user:pass@localhost:5432/db${query}`,
          mapFailure
        )
      ).toThrow("ERR_SSL_REQUIRED");
    }
  );

  it.each([
    ["postgres:", "require"],
    ["postgresql:", "require"],
    ["postgres:", "verify-ca"],
    ["postgresql:", "verify-ca"],
    ["postgres:", "verify-full"],
    ["postgresql:", "verify-full"],
  ])(
    "accepts %s with sslmode=%s, strips libpq TLS params, and configures Supabase CA",
    (protocol, sslmode) => {
      const config = buildZoonPgTlsConfig(
        `${protocol}//reader:secret@db.example.com:6543/postgres?sslmode=${sslmode}&sslrootcert=/tmp/ca.crt&sslcert=/tmp/c.crt&sslkey=/tmp/k.key&pgbouncer=true`,
        mapFailure
      );

      const parsed = new URL(config.connectionString);
      expect(parsed.protocol).toBe(protocol);
      expect(parsed.searchParams.has("sslmode")).toBe(false);
      expect(parsed.searchParams.has("sslrootcert")).toBe(false);
      expect(parsed.searchParams.has("sslcert")).toBe(false);
      expect(parsed.searchParams.has("sslkey")).toBe(false);
      expect(parsed.searchParams.get("pgbouncer")).toBe("true");

      const expectedCa = readFileSync(
        resolve(process.cwd(), "certs", "prod-ca-2021.crt"),
        "utf8"
      );
      expect(config.ssl).toEqual({
        ca: expectedCa,
        rejectUnauthorized: true,
      });
    }
  );
});

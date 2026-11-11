import { describe, expect, it } from "vitest";
import { buildPoolConfig } from "@/server/db-config";

describe("buildPoolConfig", () => {
  it("sem CA mantém a configuração sem a chave ssl", () => {
    const config = buildPoolConfig({
      connectionString: "postgresql://u:p@h:5432/db",
      max: 5,
    });
    expect(config).toEqual({
      connectionString: "postgresql://u:p@h:5432/db",
      max: 5,
    });
    expect("ssl" in config).toBe(false);
  });

  it("com CA inclui ssl.ca e preserva connectionString e max", () => {
    const ca = "-----BEGIN CERTIFICATE-----\nABC\n-----END CERTIFICATE-----";
    expect(
      buildPoolConfig({
        connectionString: "postgresql://u:p@h:5432/db",
        max: 3,
        ca,
      }),
    ).toEqual({
      connectionString: "postgresql://u:p@h:5432/db",
      max: 3,
      ssl: { ca },
    });
  });
});

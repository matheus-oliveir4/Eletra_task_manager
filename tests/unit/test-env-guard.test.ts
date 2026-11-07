import { describe, expect, it } from "vitest";
import { assertLocalTestDatabase } from "../support/test-env.mts";

describe("assertLocalTestDatabase", () => {
  it("aceita banco local terminado em _test", () => {
    expect(() =>
      assertLocalTestDatabase("postgresql://u:p@localhost:5432/eletra_test"),
    ).not.toThrow();
  });

  it("recusa host remoto", () => {
    expect(() =>
      assertLocalTestDatabase(
        "postgresql://u:p@db.example.com:5432/eletra_test",
      ),
    ).toThrow(/local/);
  });

  it("recusa nome que não termina em _test", () => {
    expect(() =>
      assertLocalTestDatabase("postgresql://u:p@localhost:5432/eletra_dev"),
    ).toThrow(/_test/);
  });

  it("recusa parâmetros na URL", () => {
    expect(() =>
      assertLocalTestDatabase(
        "postgresql://u:p@localhost:5432/eletra_test?host=remote.example.com",
      ),
    ).toThrow(/parâmetros/);
  });
});

import { describe, expect, it } from "vitest";
import {
  accessLinkPath,
  effectiveLinkStatus,
  linkExpiry,
} from "@/lib/access-links";

const now = new Date("2026-11-07T12:00:00Z");

describe("links de acesso", () => {
  it("convite vale 7 dias e redefinição 24 horas", () => {
    expect(linkExpiry("INVITE", now).toISOString()).toBe(
      "2026-11-14T12:00:00.000Z",
    );
    expect(linkExpiry("PASSWORD_RESET", now).toISOString()).toBe(
      "2026-11-08T12:00:00.000Z",
    );
  });
  it("pendente vencido é expirado", () => {
    expect(
      effectiveLinkStatus(
        { status: "PENDING", expiresAt: new Date("2026-11-07T11:59:59Z") },
        now,
      ),
    ).toBe("EXPIRED");
  });
  it("pendente com vencimento exatamente agora é expirado", () => {
    expect(
      effectiveLinkStatus({ status: "PENDING", expiresAt: now }, now),
    ).toBe("EXPIRED");
  });
  it("pendente no prazo continua pendente", () => {
    expect(
      effectiveLinkStatus(
        { status: "PENDING", expiresAt: new Date("2026-11-07T12:00:01Z") },
        now,
      ),
    ).toBe("PENDING");
  });
  it("aceito ou revogado não vira expirado", () => {
    const past = new Date("2020-01-01T00:00:00Z");
    expect(
      effectiveLinkStatus({ status: "ACCEPTED", expiresAt: past }, now),
    ).toBe("ACCEPTED");
    expect(
      effectiveLinkStatus({ status: "REVOKED", expiresAt: past }, now),
    ).toBe("REVOKED");
  });
  it("monta o caminho por propósito", () => {
    expect(accessLinkPath("INVITE", "tok")).toBe("/convite/tok");
    expect(accessLinkPath("PASSWORD_RESET", "tok")).toBe(
      "/redefinir-senha/tok",
    );
  });
});

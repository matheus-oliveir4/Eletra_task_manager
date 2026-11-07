import { describe, expect, it } from "vitest";
import { isAllowedAuthPath } from "@/server/auth/allowed-paths";

describe("isAllowedAuthPath", () => {
  it.each([
    "/api/auth/sign-in/username",
    "/api/auth/sign-out",
    "/api/auth/get-session",
  ])("permite %s", (path) => {
    expect(isAllowedAuthPath(path)).toBe(true);
  });

  it("ignora barra final", () => {
    expect(isAllowedAuthPath("/api/auth/get-session/")).toBe(true);
    expect(isAllowedAuthPath("/api/auth/sign-out//")).toBe(true);
  });

  it.each([
    "/api/auth/update-user",
    "/api/auth/sign-in/email",
    "/api/auth/sign-in/username/../update-user",
    "/api/auth/sign-in/username/extra",
    "/api/auth/",
    "/api/auth",
    "",
    "/",
  ])("recusa %j", (path) => {
    expect(isAllowedAuthPath(path)).toBe(false);
  });
});

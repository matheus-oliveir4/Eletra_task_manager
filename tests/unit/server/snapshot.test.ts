import { describe, expect, it } from "vitest";
import { userSnapshot } from "@/server/users/snapshot";

describe("userSnapshot", () => {
  it("não inclui e-mail interno nem username", () => {
    const snapshot = userSnapshot({
      name: "Ana",
      displayUsername: "AB123",
      role: "MEMBER",
      status: "ACTIVE",
      contactEmail: "ana@exemplo.com",
    });
    expect(Object.keys(snapshot)).not.toContain("email");
    expect(Object.keys(snapshot)).not.toContain("username");
    expect(snapshot).toEqual({
      name: "Ana",
      matricula: "AB123",
      role: "MEMBER",
      status: "ACTIVE",
      contactEmail: "ana@exemplo.com",
    });
  });
});

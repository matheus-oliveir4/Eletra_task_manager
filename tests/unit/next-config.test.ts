import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

describe("next.config headers", () => {
  it("usa Referrer-Policy strict-origin nas páginas de token", async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    for (const source of ["/convite/:path*", "/redefinir-senha/:path*"]) {
      const rule = rules.find((r) => r.source === source);
      expect(rule?.headers).toContainEqual({
        key: "Referrer-Policy",
        value: "strict-origin",
      });
    }
  });
});

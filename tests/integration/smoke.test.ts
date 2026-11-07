import { describe, expect, it } from "vitest";
import { db } from "@/server/db";

describe("banco de teste", () => {
  it("está migrado e vazio", async () => {
    const [{ current_database }] = await db.$queryRaw<
      { current_database: string }[]
    >`SELECT current_database()`;
    expect(current_database).toBe("eletra_test");
    expect(await db.user.count()).toBe(0);
  });
});

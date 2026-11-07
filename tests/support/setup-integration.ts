import { afterAll, afterEach, beforeAll } from "vitest";
import { db } from "@/server/db";
import { resetDatabase } from "../integration/helpers/db";

beforeAll(async () => {
  await resetDatabase();
});

afterEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await db.$disconnect();
});

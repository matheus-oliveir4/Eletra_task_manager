import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { TEST_ENV } from "./tests/support/test-env.mts";

const fromRoot = (path: string) =>
  fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fromRoot("./src"),
      "server-only": fromRoot("./tests/support/empty-module.ts"),
    },
  },
  test: {
    env: { ...TEST_ENV },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.{ts,tsx}"],
          environment: "jsdom",
          setupFiles: ["tests/support/setup-dom.ts"],
          // Formulários passam dos 5 s padrão com a máquina carregada, e o teste estourado segue clicando
          // dentro do teste seguinte, que falha junto.
          testTimeout: 20_000,
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          environment: "node",
          globalSetup: ["tests/support/global-setup-db.ts"],
          setupFiles: ["tests/support/setup-integration.ts"],
          fileParallelism: false, // Os testes de integração compartilham um único banco; não paralelizar.
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});

import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * O Início é onde o convite e o login sem JavaScript terminam. Dentro de um `loading.tsx`, o React separa a
 * página do HTML inicial quando a casca passa de ~12,8 KB (`progressiveChunkSize`), e sem JavaScript ela nunca
 * aparece. Por isso nenhum `loading.tsx` pode envolver o Início (ele só usa a sessão, já lida no layout).
 */
describe("Início fora de fronteira de carregamento", () => {
  it.each([
    "src/app/loading.tsx",
    "src/app/(app)/loading.tsx",
    "src/app/(app)/inicio/loading.tsx",
  ])("%s não existe", (file) => {
    expect(existsSync(join(process.cwd(), file))).toBe(false);
  });
});

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/** AGENTS.md, L1: telas de trabalho usam a largura total; leitura e formulário, `max-w-6xl` centralizado. */
const EXPECTED: Record<string, "trabalho" | "leitura"> = {
  "inicio/page.tsx": "trabalho",
  "projetos/page.tsx": "trabalho",
  "projetos/[id]/page.tsx": "trabalho",
  "projetos/[id]/tarefas/page.tsx": "trabalho",
  "projetos/[id]/tarefas/[numero]/page.tsx": "trabalho",
  "perfil/page.tsx": "leitura",
  "admin/usuarios/page.tsx": "leitura",
  "admin/equipes/page.tsx": "leitura",
  "admin/equipes/[id]/page.tsx": "leitura",
  "admin/espacos/page.tsx": "leitura",
  "admin/espacos/[id]/page.tsx": "leitura",
  "projetos/novo/page.tsx": "leitura",
  "projetos/[id]/configuracoes/page.tsx": "leitura",
  "projetos/[id]/tarefas/nova/page.tsx": "leitura",
};

const ROOT = join("src", "app", "(app)");

const pages = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? pages(join(dir, entry.name))
      : entry.name === "page.tsx"
        ? [relative(ROOT, join(dir, entry.name)).split(sep).join("/")]
        : [],
  );

const variantsIn = (file: string): string[] =>
  [
    ...readFileSync(file, "utf8").matchAll(
      /<PageContainer[^>]*variant="(\w+)"/g,
    ),
  ].map((match) => match[1]);

/** O esqueleto que o Next mostra para a página: o `loading.tsx` da pasta dela ou do ancestral mais próximo. */
function nearestLoading(page: string): string {
  let dir = dirname(join(ROOT, page));
  while (!existsSync(join(dir, "loading.tsx"))) {
    if (dir === ROOT) throw new Error(`sem loading.tsx acima de ${page}`);
    dir = dirname(dir);
  }
  return join(dir, "loading.tsx");
}

describe("largura das páginas de (app)", () => {
  it("toda página tem a largura definida nesta lista", () => {
    expect(pages(ROOT).sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  it.each(Object.entries(EXPECTED))(
    "%s usa PageContainer %s",
    (page, variant) => {
      const variants = variantsIn(join(ROOT, page));
      expect(variants).toContain(variant);
      expect(new Set(variants)).toEqual(new Set([variant]));
    },
  );

  it.each(Object.entries(EXPECTED))(
    "o loading.tsx mais próximo de %s tem a mesma largura (%s)",
    (page, variant) => {
      const variants = variantsIn(nearestLoading(page));
      if (variant === "leitura") {
        expect(variants).toContain("leitura");
        expect(new Set(variants)).toEqual(new Set(["leitura"]));
      } else {
        expect(variants).not.toContain("leitura");
      }
    },
  );
});

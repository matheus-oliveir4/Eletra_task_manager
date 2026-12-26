import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/** AGENTS.md, L1: telas de trabalho usam a largura total; leitura e formulário, `max-w-6xl` centralizado. */
const EXPECTED: Record<string, "trabalho" | "leitura"> = {
  "inicio/page.tsx": "trabalho",
  "projetos/page.tsx": "trabalho",
  "projetos/[id]/page.tsx": "trabalho",
  "projetos/[id]/tarefas/page.tsx": "trabalho",
  "projetos/[id]/backlog/page.tsx": "trabalho",
  "projetos/[id]/sprints/page.tsx": "trabalho",
  "projetos/[id]/sprints/[sprintId]/page.tsx": "trabalho",
  "projetos/[id]/sprints/[sprintId]/encerrar/page.tsx": "leitura",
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

/** Slots de rotas paralelas (`@painel`) renderizam um `Sheet` sobre a página, não uma tela com largura (L5). */
const pages = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? entry.name.startsWith("@")
        ? []
        : pages(join(dir, entry.name))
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

/**
 * O esqueleto que o Next mostra para a página: o `loading.tsx` da pasta dela ou do ancestral mais próximo, ou
 * `null` se não houver nenhum.
 */
function nearestLoading(page: string): string | null {
  let dir = dirname(join(ROOT, page));
  while (!existsSync(join(dir, "loading.tsx"))) {
    if (dir === ROOT) return null;
    dir = dirname(dir);
  }
  return join(dir, "loading.tsx");
}

/** Só o Início fica sem esqueleto (ver `home-loading-boundary.test.ts`). */
const WITHOUT_LOADING = ["inicio/page.tsx"];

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

  it("só o Início fica sem loading.tsx acima", () => {
    const without = Object.keys(EXPECTED).filter(
      (page) => nearestLoading(page) === null,
    );
    expect(without).toEqual(WITHOUT_LOADING);
  });

  it.each(
    Object.entries(EXPECTED).filter(
      ([page]) => !WITHOUT_LOADING.includes(page),
    ),
  )(
    "o loading.tsx mais próximo de %s tem a mesma largura (%s)",
    (page, variant) => {
      const loading = nearestLoading(page);
      expect(loading).not.toBeNull();
      const variants = variantsIn(loading as string);
      if (variant === "leitura") {
        expect(variants).toContain("leitura");
        expect(new Set(variants)).toEqual(new Set(["leitura"]));
      } else {
        expect(variants).not.toContain("leitura");
      }
    },
  );
});

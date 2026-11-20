import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/** Únicos arquivos que tocam o modelo project; neles, toda leitura passa pelo escopo (R5). */
const ALLOWED = new Set([
  "src/server/authz/project-access.ts",
  "src/server/projects/queries.ts",
  "src/server/projects/mutations.ts",
]);

/**
 * Arquivos de src/server que leem projetos por relação aninhada (ex.: `projects: { some: ... }`).
 * Cada entrada precisa ser revisada: o filtro aninhado tem de usar visibleProjectsWhere(actor).
 */
const NESTED_ALLOWED = new Set<string>([]);

const DELEGATE_METHODS =
  "findMany|findFirst|findFirstOrThrow|findUnique|findUniqueOrThrow|count|aggregate|groupBy|create|createMany|createManyAndReturn|update|updateMany|updateManyAndReturn|upsert|delete|deleteMany";

/** Acesso direto ao modelo, qualquer que seja o nome do cliente ou da transação. */
const DIRECT = [
  new RegExp(`\\.project\\s*\\.\\s*(${DELEGATE_METHODS})\\b`),
  /\[\s*["'`]project["'`]\s*\]/,
  /\b(FROM|JOIN|UPDATE|INTO)\s+"project"/i,
];

/** Leitura de projetos por relação a partir de outro modelo. */
const NESTED =
  /\b(projects|managedProjects|createdProjects|archivedProjects)\s*:/;

const toPosix = (path: string) =>
  relative(process.cwd(), path).split(sep).join("/");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "generated") return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

const touchesDirectly = (source: string) =>
  DIRECT.some((pattern) => pattern.test(source));

describe("escopo de leitura de projetos (R5)", () => {
  it("os padrões detectam o acesso ao modelo project e ignoram os vizinhos", () => {
    expect(touchesDirectly("await db.project.findMany()")).toBe(true);
    expect(touchesDirectly("await tx.project.updateMany({})")).toBe(true);
    expect(touchesDirectly("await t.project\n  .findFirst()")).toBe(true);
    expect(touchesDirectly("globalForPrisma.prisma.project.count()")).toBe(
      true,
    );
    expect(touchesDirectly('db["project"].findMany()')).toBe(true);
    expect(touchesDirectly('db.$queryRaw`SELECT * FROM "project"`')).toBe(true);
    expect(touchesDirectly("await db.projectShare.findMany()")).toBe(false);
    expect(touchesDirectly("await tx.projectFolder.create()")).toBe(false);
    expect(touchesDirectly("<p>{row.project.name}</p>")).toBe(false);
    expect(NESTED.test("include: { projects: true }")).toBe(true);
    expect(NESTED.test("select: { managedProjects: { take: 1 } }")).toBe(true);
    expect(NESTED.test("const projects = rows")).toBe(false);
  });

  it("só os arquivos autorizados acessam o modelo project diretamente", () => {
    const offenders = sourceFiles("src")
      .map(toPosix)
      .filter((path) => !ALLOWED.has(path))
      .filter((path) => touchesDirectly(readFileSync(path, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("leitura de projetos por relação em src/server só em arquivos revisados", () => {
    const offenders = sourceFiles("src/server")
      .map(toPosix)
      .filter((path) => !ALLOWED.has(path) && !NESTED_ALLOWED.has(path))
      .filter((path) => NESTED.test(readFileSync(path, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("o escopo existe e é varrido", () => {
    expect(sourceFiles("src").map(toPosix)).toContain(
      "src/server/authz/project-access.ts",
    );
  });
});

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/** Únicos arquivos que tocam o modelo project; neles, toda leitura passa pelo escopo (R5). */
const ALLOWED = new Set([
  "src/server/authz/project-access.ts",
  "src/server/projects/queries.ts",
  "src/server/projects/mutations.ts",
]);

const ACCESS = /\b(db|tx)\.project\b/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "generated") return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("escopo de leitura de projetos (R5)", () => {
  it("o padrão detecta o acesso ao modelo project e ignora os vizinhos", () => {
    expect(ACCESS.test("await db.project.findMany()")).toBe(true);
    expect(ACCESS.test("await tx.project.updateMany()")).toBe(true);
    expect(ACCESS.test("await db.projectShare.findMany()")).toBe(false);
    expect(ACCESS.test("await tx.projectFolder.create()")).toBe(false);
  });

  it("só os arquivos autorizados acessam o modelo project diretamente", () => {
    const offenders = sourceFiles("src")
      .map((path) => relative(process.cwd(), path).split(sep).join("/"))
      .filter((path) => !ALLOWED.has(path))
      .filter((path) => ACCESS.test(readFileSync(path, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("o escopo existe e é varrido", () => {
    const files = sourceFiles("src").map((path) =>
      relative(process.cwd(), path).split(sep).join("/"),
    );
    expect(files).toContain("src/server/authz/project-access.ts");
  });
});

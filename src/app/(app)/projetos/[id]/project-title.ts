import "server-only";
import type { Metadata } from "next";
import { idSchema } from "@/lib/validation/common";
import { requireUser } from "@/server/auth/session";
import { DomainError } from "@/server/errors";
import { getProjectOverview } from "@/server/projects/queries";

const NOT_FOUND_TITLE = "Projeto não encontrado";

/**
 * Título das páginas do projeto. O nome só aparece depois da checagem de acesso; sem acesso, o título
 * é genérico e não revela que o projeto existe (AC-02).
 */
export async function projectTitle(
  id: string,
  format: (name: string) => string = (name) => name,
): Promise<Metadata> {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { title: NOT_FOUND_TITLE };
  try {
    const project = await getProjectOverview(await requireUser(), parsed.data);
    return { title: format(project.name) };
  } catch (error) {
    if (error instanceof DomainError && error.code === "NOT_FOUND")
      return { title: NOT_FOUND_TITLE };
    throw error;
  }
}

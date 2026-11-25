import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";

export const PROJECT_ARCHIVED_MESSAGE =
  "Este projeto está arquivado. Restaure-o para editar.";

export const notFound = () => new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE);

export const invalidState = (message: string) =>
  new DomainError("INVALID_STATE", message);

export const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002";

export const TASK_ARCHIVED_MESSAGE =
  "Esta tarefa está arquivada. Restaure-a para editar.";

export const NO_PROJECT_ACCESS_MESSAGE =
  "Esta pessoa não tem acesso ao projeto.";

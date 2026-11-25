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

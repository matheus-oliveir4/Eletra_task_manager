import { notFound } from "next/navigation";
import { parseTaskNumber } from "@/lib/tasks";

/** Só dígitos na URL (o link usa o número puro); qualquer outra coisa é 404 sem consultar o banco. */
export function numberOrNotFound(segment: string): number {
  const number = /^\d+$/.test(segment) ? parseTaskNumber(segment) : null;
  if (number === null) notFound();
  return number;
}

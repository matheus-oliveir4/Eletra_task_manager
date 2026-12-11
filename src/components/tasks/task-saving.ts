"use client";

import { useEffect, useId, useSyncExternalStore } from "react";

/*
 * Gravações em curso por tarefa, vistas pela lista e pelo painel. A versão nova só chega à tela quando a
 * gravação termina: outro campo da mesma tarefa enviado antes iria com a antiga e voltaria como conflito.
 */
const saving = new Map<string, Set<string>>();
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

function register(taskId: string, field: string) {
  const fields = saving.get(taskId) ?? new Set<string>();
  saving.set(taskId, fields.add(field));
  notify();
  return () => {
    fields.delete(field);
    if (fields.size === 0) saving.delete(taskId);
    notify();
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/**
 * Registra a gravação deste campo (`pending`) e devolve `true` quando ele deve esperar: outro campo da
 * tarefa está gravando. O próprio nunca conta, nem no instante entre terminar e sair do registro (desabilitar
 * o campo ali tiraria o foco dele). Sem `taskId`, não participa.
 */
export function useTaskSaving(
  taskId: string | undefined,
  pending: boolean,
): boolean {
  const field = useId();
  useEffect(() => {
    if (taskId && pending) return register(taskId, field);
  }, [taskId, pending, field]);
  const others = useSyncExternalStore(
    subscribe,
    () => [...(saving.get(taskId ?? "") ?? [])].some((id) => id !== field),
    () => false,
  );
  return others && !pending;
}

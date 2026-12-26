"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FormMessage } from "@/components/forms/form-message";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextareaField } from "@/components/forms/textarea-field";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { Button } from "@/components/ui/button";
import { formatTaskNumber } from "@/lib/tasks";
import {
  cancelSprintAction,
  closeSprintAction,
} from "@/server/sprints/actions";
import type { CloseSprintPage } from "@/server/sprints/queries";

const RETURN = "RETURN";
const TRANSFER = "TRANSFER:";

/**
 * Encerrar (ou cancelar) a sprint: resumo do ciclo no alto e uma decisão por pendência, "Voltar ao backlog" ou
 * "Transferir para…". O botão só habilita com todas decididas e o resumo preenchido (no cancelamento o resumo é
 * opcional). O envio é manual (sem `<form action>`), para o React não limpar o resumo e as escolhas numa recusa;
 * `decisions` sai como `taskId:RETURN` / `taskId:TRANSFER:sprintId`, separados por vírgula. Recusa do servidor
 * (pendência sem decisão, sprint já mudou) aparece na tela e recarrega as pendências.
 */
export function CloseSprintForm({
  projectId,
  sprint,
  mode,
  counts,
  pending,
  targets,
}: {
  projectId: string;
  sprint: { id: string; name: string; version: number };
  mode: "close" | "cancel";
  counts: CloseSprintPage["counts"];
  pending: CloseSprintPage["pending"];
  targets: CloseSprintPage["targets"];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [summary, setSummary] = useState("");
  const [choices, setChoices] = useState<Record<string, string>>({});
  const closing = mode === "close";
  const [state, formAction, submitting] = useSafeAction(
    closing ? closeSprintAction : cancelSprintAction,
  );
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  const sprintHref = `/projetos/${projectId}/sprints/${sprint.id}`;
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      router.push(sprintHref);
    } else if (state.status === "error") router.refresh();
  }, [state, router, sprintHref]);

  const options = [
    { value: "", label: "Decidir…" },
    { value: RETURN, label: "Voltar ao backlog" },
    ...targets.map((target) => ({
      value: `${TRANSFER}${target.id}`,
      label: `Transferir para ${target.name}`,
    })),
  ];
  const allDecided = pending.every((task) => Boolean(choices[task.id]));
  const ready = allDecided && (!closing || summary.trim() !== "");

  function submit() {
    const data = new FormData();
    data.set("sprintId", sprint.id);
    data.set("version", String(sprint.version));
    data.set("summary", summary);
    data.set(
      "decisions",
      pending.map((task) => `${task.id}:${choices[task.id]}`).join(","),
    );
    startTransition(() => formAction(data));
  }

  const summaryStats: Array<[string, number]> = [
    ["Concluídas", counts.completed],
    ["Canceladas", counts.canceled],
    ["Bloqueadas", counts.blocked],
    ["Faltam", counts.pending],
  ];
  return (
    <form
      ref={formRef}
      noValidate
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !submitting) submit();
      }}
    >
      {failure && !failure.fieldErrors ? <FormMessage state={failure} /> : null}
      <div role="group" aria-label="Resumo da sprint">
        <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          {summaryStats.map(([label, value]) => (
            <div key={label} className="grid gap-0.5">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-lg font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <section aria-labelledby="pendencias-titulo" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="pendencias-titulo"
            className="font-display text-base font-semibold"
          >
            Pendências
          </h2>
          {pending.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setChoices(
                  Object.fromEntries(pending.map((task) => [task.id, RETURN])),
                )
              }
            >
              Voltar todas ao backlog
            </Button>
          ) : null}
        </div>
        {pending.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Nenhuma pendência: todas as tarefas já terminaram.
          </p>
        ) : (
          <>
            <p className="text-muted-foreground text-sm">
              Estas tarefas não terminaram. Decida o destino de cada uma: elas
              voltam ao backlog ou seguem para outra sprint planejada.
            </p>
            <ul aria-label="Pendências" className="grid gap-2">
              {pending.map((task) => {
                const number = formatTaskNumber(task.number);
                return (
                  <li
                    key={task.id}
                    className="bg-card grid gap-2 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-center"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <p className="break-words">
                        <span className="text-muted-foreground font-mono text-xs">
                          {number}
                        </span>{" "}
                        <span className="font-medium">{task.title}</span>
                      </p>
                      <p className="text-muted-foreground text-sm">
                        {task.status} · {task.assignee ?? "Sem responsável"}
                        {task.blocked ? (
                          <>
                            {" · "}
                            <span className="text-foreground font-medium">
                              Bloqueada
                            </span>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <SelectField
                      id={`decisao-${task.id}`}
                      label={`Decisão para ${number}`}
                      value={choices[task.id] ?? ""}
                      options={options}
                      onChange={(event) =>
                        setChoices((current) => ({
                          ...current,
                          [task.id]: event.target.value,
                        }))
                      }
                    />
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
      <TextareaField
        id="encerrar-resumo"
        name="summary"
        label={closing ? "Resumo do ciclo" : "Motivo ou resumo (opcional)"}
        hint={
          closing
            ? "Obrigatório. O que foi entregue e o que ficou para depois."
            : undefined
        }
        rows={4}
        maxLength={2000}
        required={closing}
        value={summary}
        onChange={(event) => setSummary(event.target.value)}
        errors={failure?.fieldErrors?.summary}
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button asChild variant="outline">
          <Link href={sprintHref}>Voltar à sprint</Link>
        </Button>
        <SubmitButton
          pending={submitting}
          disabled={!ready}
          pendingLabel={closing ? "Encerrando…" : "Cancelando…"}
          variant={closing ? "default" : "destructive"}
        >
          {closing ? "Encerrar sprint" : "Cancelar sprint"}
        </SubmitButton>
      </div>
    </form>
  );
}

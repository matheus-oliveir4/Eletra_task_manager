"use client";

import { RefreshCw, UserRoundCog } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FormMessage } from "@/components/forms/form-message";
import { PersonField } from "@/components/forms/person-field";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/dates";
import { IDLE_STATE, type FormState } from "@/lib/form-state";
import { changeProjectManagerAction } from "@/server/projects/actions";
import type { ManagerCandidate } from "@/server/projects/queries";

const withMatricula = (name: string, matricula: string | null) =>
  matricula ? `${name} · ${matricula}` : name;

/** Troca de gestor com confirmação explicando o que acontece com o acesso do anterior (D3). */
export function ManagerForm({
  projectId,
  version,
  currentManager,
  candidates,
  timeZone,
}: {
  projectId: string;
  version: number;
  currentManager: string;
  candidates: ManagerCandidate[];
  timeZone: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    async (previous: FormState, data: FormData): Promise<FormState> => {
      try {
        return await changeProjectManagerAction(previous, data);
      } catch {
        return {
          status: "error",
          message: "Não foi possível trocar o gestor. Tente novamente.",
        };
      }
    },
    IDLE_STATE,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
  }, [state]);

  if (candidates.length === 0)
    return (
      <div className="grid gap-2">
        <CurrentManager name={currentManager} />
        <p className="text-muted-foreground text-sm" role="note">
          Não há outra pessoa ativa e não convidada para assumir o projeto.
        </p>
      </div>
    );

  const selected = failure?.values?.managerId ?? candidates[0].id;
  const nameOf = (id: string) =>
    candidates.find((candidate) => candidate.id === id)?.name ?? "";

  return (
    <form
      ref={formRef}
      action={formAction}
      className="bg-muted/40 grid gap-4 rounded-lg border p-4"
      noValidate
    >
      <CurrentManager name={currentManager} />
      {failure?.conflict ? (
        <div className="grid gap-2">
          <FormMessage
            state={{
              ...failure,
              message: `O projeto foi alterado por ${failure.conflict.by ?? "outra pessoa"}${
                failure.conflict.at
                  ? ` em ${formatDateTime(failure.conflict.at, timeZone)}`
                  : ""
              }. Carregue a versão atual e tente de novo.`,
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() => router.refresh()}
          >
            <RefreshCw className="size-4" aria-hidden />
            Carregar a versão atual
          </Button>
        </div>
      ) : (
        <FormMessage state={state.status === "error" ? state : IDLE_STATE} />
      )}
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="version" value={version} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <PersonField
            key={`${version}:${selected}`}
            id="config-gestor"
            label="Novo gestor"
            name="managerId"
            defaultValue={selected}
            errors={failure?.fieldErrors?.managerId}
            options={candidates.map((candidate) => ({
              value: candidate.id,
              label: withMatricula(candidate.name, candidate.matricula),
            }))}
            hint="Só pessoas ativas e não convidadas podem ser gestoras."
          />
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => {
            const chosen = formRef.current
              ? new FormData(formRef.current).get("managerId")
              : null;
            setConfirming(typeof chosen === "string" ? chosen : selected);
          }}
        >
          <UserRoundCog className="size-4" aria-hidden />
          {pending ? "Trocando…" : "Trocar gestor"}
        </Button>
      </div>

      <AlertDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
      >
        {confirming !== null ? (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Passar o projeto para {nameOf(confirming)}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                {nameOf(confirming)} passa a ter acesso total, com Financeiro.{" "}
                {currentManager} mantém o acesso por um compartilhamento
                individual (Administrar com Financeiro, ou Comentar se for
                convidado), que pode ser revogado depois na lista de
                compartilhamento.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  setConfirming(null);
                  formRef.current?.requestSubmit();
                }}
              >
                Trocar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        ) : null}
      </AlertDialog>
    </form>
  );
}

function CurrentManager({ name }: { name: string }) {
  return (
    <p className="text-sm">
      <span className="text-muted-foreground">Gestor atual: </span>
      <span className="font-medium">{name}</span>
    </p>
  );
}

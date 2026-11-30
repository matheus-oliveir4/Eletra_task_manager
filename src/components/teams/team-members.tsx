"use client";

import { UserMinus, UserPlus, UsersRound } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/feedback/empty-state";
import { PersonField } from "@/components/forms/person-field";
import { SubmitButton } from "@/components/forms/submit-button";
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
import { UserStatusBadge } from "@/components/users/status-badges";
import type { FormState } from "@/lib/form-state";
import { ROLE_LABELS } from "@/lib/roles";
import {
  addTeamMemberAction,
  removeTeamMemberAction,
} from "@/server/teams/actions";
import type { TeamCandidate, TeamMemberRow } from "@/server/teams/queries";

function notify(result: FormState) {
  if (result.status === "success") toast.success(result.message);
  else if (result.status === "error") toast.error(result.message);
}

const withMatricula = (name: string, matricula: string | null) =>
  matricula ? `${name} · ${matricula}` : name;

export function TeamMembers({
  teamId,
  disabled,
  members,
  candidates,
}: {
  teamId: string;
  disabled: boolean;
  members: TeamMemberRow[];
  candidates: TeamCandidate[];
}) {
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState("");
  const [removing, setRemoving] = useState<TeamMemberRow | null>(null);
  // Depois de adicionar, a lista de candidatos muda; a escolha volta ao primeiro disponível.
  const userId = candidates.some((c) => c.id === selected)
    ? selected
    : (candidates[0]?.id ?? "");

  function run(action: () => Promise<FormState>, after?: () => void) {
    startTransition(async () => {
      try {
        const result = await action();
        notify(result);
        if (result.status === "success") after?.();
      } catch {
        toast.error("Não foi possível concluir a ação. Tente novamente.");
      }
    });
  }

  return (
    <div className="grid gap-4">
      {disabled ? (
        <p className="text-muted-foreground text-sm" role="note">
          Equipe desativada. Reative a equipe para adicionar ou remover
          integrantes.
        </p>
      ) : candidates.length === 0 ? (
        <p className="text-muted-foreground text-sm" role="note">
          Todas as pessoas elegíveis já estão na equipe. Convidados e pessoas
          desativadas não entram em equipes.
        </p>
      ) : (
        <form
          className="bg-muted/40 flex flex-wrap items-end gap-3 rounded-lg border p-4"
          onSubmit={(event) => {
            event.preventDefault();
            run(
              () => addTeamMemberAction({ teamId, userId }),
              () => setSelected(""),
            );
          }}
        >
          <div className="min-w-56 flex-1">
            <PersonField
              label="Pessoa"
              name="userId"
              value={userId}
              onChange={(event) => setSelected(event.target.value)}
              options={candidates.map((candidate) => ({
                value: candidate.id,
                label: withMatricula(candidate.name, candidate.matricula),
              }))}
              hint="Pessoas ativas ou com convite pendente. Convidados não entram em equipes."
            />
          </div>
          <SubmitButton pending={pending} pendingLabel="Adicionando…">
            <UserPlus className="size-4" aria-hidden />
            Adicionar
          </SubmitButton>
        </form>
      )}

      {members.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title="Nenhum integrante ainda"
          description="Adicione pessoas para que os projetos compartilhados com esta equipe cheguem a elas."
        />
      ) : (
        <ul className="divide-y rounded-lg border" aria-label="Integrantes">
          {members.map((member) => (
            <li
              key={member.userId}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="grid min-w-0 gap-1">
                <p className="truncate font-medium">{member.name}</p>
                <p className="text-muted-foreground text-sm">
                  {member.matricula ? (
                    <span className="tabular-nums">{member.matricula} · </span>
                  ) : null}
                  {ROLE_LABELS[member.role]}
                </p>
                <UserStatusBadge status={member.status} />
              </div>
              {disabled ? null : (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remover ${member.name}`}
                  disabled={pending}
                  onClick={() => setRemoving(member)}
                >
                  <UserMinus className="size-4" aria-hidden />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <AlertDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
      >
        {removing ? (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Remover {removing.name} da equipe?
              </AlertDialogTitle>
              <AlertDialogDescription>
                A pessoa perde o acesso aos projetos compartilhados com esta
                equipe; o que ela recebeu de outra forma continua. A autoria e o
                histórico são mantidos.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                disabled={pending}
                onClick={(event) => {
                  event.preventDefault();
                  const target = removing;
                  run(
                    () =>
                      removeTeamMemberAction({
                        teamId,
                        userId: target.userId,
                      }),
                    () => setRemoving(null),
                  );
                }}
              >
                {pending ? "Aguarde…" : "Remover"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        ) : null}
      </AlertDialog>
    </div>
  );
}

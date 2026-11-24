"use client";

import { cn } from "cn";
import { Share2, UserRound, UsersRound, X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/feedback/empty-state";
import { FormMessage } from "@/components/forms/form-message";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { controlClassName } from "@/components/ui/control-styles";
import { UserStatusBadge } from "@/components/users/status-badges";
import { formatDateTime } from "@/lib/dates";
import { IDLE_STATE, type FormState } from "@/lib/form-state";
import {
  hasLevel,
  PERMISSION_LEVEL_LABELS,
  PERMISSION_LEVELS,
  type PermissionLevel,
} from "@/lib/permission-levels";
import { ROLE_LABELS } from "@/lib/roles";
import type { ShareTargetType } from "@/lib/validation/shares";
import {
  revokeShareAction,
  shareProjectAction,
  updateShareAction,
} from "@/server/projects/share-actions";
import type {
  ProjectSharing,
  ShareRow,
  ShareTarget,
} from "@/server/projects/shares";

const GUEST_NOTE = "Convidados recebem no máximo Comentar e nunca Financeiro.";
const FINANCE_HINT = "Permite ver valores financeiros do projeto.";

const withMatricula = (name: string, matricula: string | null) =>
  matricula ? `${name} · ${matricula}` : name;

const levelOptions = (guest: boolean) =>
  PERMISSION_LEVELS.map((level) => ({
    value: level,
    label: PERMISSION_LEVEL_LABELS[level],
    disabled: guest && hasLevel(level, "EDIT"),
  }));

/** Seção "Compartilhamento" das configurações do projeto (R4, D11, D12, D14). */
export function SharePanel({
  projectId,
  sharing,
  timeZone,
}: {
  projectId: string;
  sharing: ProjectSharing;
  timeZone: string;
}) {
  const { users, teams } = sharing.candidates;
  return (
    <div className="grid gap-6">
      {!sharing.canShare ? null : users.length + teams.length === 0 ? (
        <p className="text-muted-foreground text-sm" role="note">
          Todas as pessoas e equipes ativas já têm acesso a este projeto. Mude o
          nível na lista abaixo.
        </p>
      ) : (
        <ShareForm projectId={projectId} sharing={sharing} />
      )}
      <ActiveShares sharing={sharing} />
      {sharing.revoked.length > 0 ? (
        <RevokedShares rows={sharing.revoked} timeZone={timeZone} />
      ) : null}
    </div>
  );
}

function ShareForm({
  projectId,
  sharing,
}: {
  projectId: string;
  sharing: ProjectSharing;
}) {
  const { users, teams } = sharing.candidates;
  // Cada resposta remonta os campos (com os valores devolvidos no erro e os candidatos atuais): o
  // React 19 chama form.reset() depois da action e os selects não controlados voltariam ao padrão.
  // O formulário em si não leva key: a página revalidada chega junto com o resultado, e remontá-lo
  // descartaria o estado de sucesso antes do aviso.
  const [round, setRound] = useState(0);
  const [state, formAction] = useActionState(
    async (previous: FormState, data: FormData): Promise<FormState> => {
      let result: FormState;
      try {
        result = await shareProjectAction(previous, data);
      } catch {
        result = {
          status: "error",
          message: "Não foi possível compartilhar. Tente novamente.",
        };
      }
      setRound((value) => value + 1);
      return result;
    },
    IDLE_STATE,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
  }, [state]);

  const values = failure?.values;
  const initialType: ShareTargetType =
    values?.targetType === "team" || (users.length === 0 && teams.length > 0)
      ? "team"
      : "user";

  return (
    <form
      ref={formRef}
      action={formAction}
      className="bg-muted/40 grid gap-4 rounded-lg border p-4"
      noValidate
    >
      <h3 className="font-medium">Compartilhar com</h3>
      <FormMessage state={failure ?? IDLE_STATE} />
      <input type="hidden" name="projectId" value={projectId} />
      <ShareFields
        key={round}
        sharing={sharing}
        initialType={initialType}
        values={values}
        errors={failure?.fieldErrors}
      />
    </form>
  );
}

function ShareFields({
  sharing,
  initialType,
  values,
  errors,
}: {
  sharing: ProjectSharing;
  initialType: ShareTargetType;
  values?: Record<string, string>;
  errors?: Record<string, string[] | undefined>;
}) {
  const { users, teams } = sharing.candidates;
  const [type, setType] = useState<ShareTargetType>(initialType);
  const options =
    type === "user"
      ? users.map((user) => ({
          value: user.id,
          label: `${withMatricula(user.name, user.matricula)}${
            user.role === "GUEST" ? " (convidado)" : ""
          }${user.status === "PENDING" ? " (convite pendente)" : ""}`,
        }))
      : teams.map((team) => ({
          value: team.id,
          label: `${team.name} · ${team.memberCount} ${
            team.memberCount === 1 ? "integrante" : "integrantes"
          }`,
        }));
  const startTarget =
    values?.targetType === type && values.targetId
      ? values.targetId
      : (options[0]?.value ?? "");
  const [targetId, setTargetId] = useState(startTarget);
  const guest =
    type === "user" &&
    users.some((user) => user.id === targetId && user.role === "GUEST");
  const startLevel = (values?.level ?? "VIEW") as PermissionLevel;

  return (
    <>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Tipo</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["user", "Pessoa", UserRound, users.length],
              ["team", "Equipe", UsersRound, teams.length],
            ] as const
          ).map(([value, label, Icon, count]) => (
            <label
              key={value}
              className="has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-ring/50 flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm has-focus-visible:ring-3 has-disabled:cursor-not-allowed has-disabled:opacity-50"
            >
              <input
                type="radio"
                name="targetType"
                value={value}
                className="sr-only"
                defaultChecked={type === value}
                disabled={count === 0}
                onChange={() => {
                  setType(value);
                  const first = value === "user" ? users[0]?.id : teams[0]?.id;
                  setTargetId(first ?? "");
                }}
              />
              <Icon className="size-4" aria-hidden />
              {label}
            </label>
          ))}
        </div>
        {errors?.targetType ? (
          <p className="text-destructive text-sm">
            {errors.targetType.join(" ")}
          </p>
        ) : null}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <SelectField
          key={type}
          id="compartilhar-alvo"
          label={type === "user" ? "Pessoa" : "Equipe"}
          name="targetId"
          defaultValue={startTarget}
          onChange={(event) => setTargetId(event.target.value)}
          options={options}
          errors={errors?.targetId}
          hint={
            type === "user"
              ? "Pessoas ativas ou com convite pendente (ganham acesso ao ativar)."
              : "O acesso vale para quem está na equipe; convidados da equipe não recebem."
          }
        />
        <div className="grid content-start gap-1.5">
          <label htmlFor="compartilhar-nivel" className="text-sm font-medium">
            Nível
          </label>
          <select
            key={`${type}:${guest}`}
            id="compartilhar-nivel"
            name="level"
            defaultValue={
              guest && hasLevel(startLevel, "EDIT") ? "COMMENT" : startLevel
            }
            aria-invalid={errors?.level ? true : undefined}
            aria-describedby={
              [
                guest ? "compartilhar-nivel-dica" : null,
                errors?.level ? "compartilhar-nivel-erro" : null,
              ]
                .filter(Boolean)
                .join(" ") || undefined
            }
            className={controlClassName}
          >
            {levelOptions(guest).map((option) => (
              <option
                key={option.value}
                value={option.value}
                disabled={option.disabled}
              >
                {option.label}
              </option>
            ))}
          </select>
          {guest ? (
            <p
              id="compartilhar-nivel-dica"
              className="text-muted-foreground text-sm"
            >
              {GUEST_NOTE}
            </p>
          ) : null}
          {errors?.level ? (
            <p
              id="compartilhar-nivel-erro"
              className="text-destructive text-sm"
            >
              {errors.level.join(" ")}
            </p>
          ) : null}
        </div>
      </div>
      {sharing.canGrantFinance ? (
        <div className="grid gap-1">
          <label className="flex w-fit items-center gap-2 text-sm font-medium">
            <input
              key={String(guest)}
              type="checkbox"
              name="finance"
              className="accent-primary size-4"
              disabled={guest}
              defaultChecked={!guest && values?.finance === "on"}
              aria-invalid={errors?.finance ? true : undefined}
              aria-describedby="compartilhar-financeiro-dica"
            />
            Financeiro
          </label>
          <p
            id="compartilhar-financeiro-dica"
            className="text-muted-foreground text-sm"
          >
            {errors?.finance ? (
              <span className="text-destructive">
                {errors.finance.join(" ")}{" "}
              </span>
            ) : null}
            {FINANCE_HINT}
          </p>
        </div>
      ) : null}
      <SubmitButton
        className="justify-self-start"
        pendingLabel="Compartilhando…"
      >
        <Share2 className="size-4" aria-hidden />
        Compartilhar
      </SubmitButton>
    </>
  );
}

function TargetLine({ target }: { target: ShareTarget }) {
  if (target.type === "team")
    return (
      <div className="grid min-w-0 gap-1">
        <p className="flex items-center gap-2 font-medium">
          <UsersRound className="text-muted-foreground size-4" aria-hidden />
          <span className="truncate">{target.name}</span>
        </p>
        {target.disabled ? (
          <Badge variant="outline" className="bg-muted text-muted-foreground">
            Equipe desativada
          </Badge>
        ) : (
          <p className="text-muted-foreground text-sm">Equipe</p>
        )}
      </div>
    );
  return (
    <div className="grid min-w-0 gap-1">
      <p className="flex items-center gap-2 font-medium">
        <UserRound className="text-muted-foreground size-4" aria-hidden />
        <span className="truncate">{target.name}</span>
      </p>
      <p className="text-muted-foreground text-sm">
        {target.matricula ? (
          <span className="tabular-nums">{target.matricula} · </span>
        ) : null}
        {ROLE_LABELS[target.role]}
      </p>
      {target.status === "ACTIVE" ? null : (
        <UserStatusBadge status={target.status} />
      )}
    </div>
  );
}

function ActiveShares({ sharing }: { sharing: ProjectSharing }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [revoking, setRevoking] = useState<ShareRow | null>(null);

  function run(action: () => Promise<FormState>, after?: () => void) {
    startTransition(async () => {
      try {
        const result = await action();
        if (result.status === "success") {
          toast.success(result.message);
          after?.();
        } else if (result.status === "error") {
          toast.error(result.message);
          // Versão antiga na tela: recarrega os dados do servidor.
          if (result.conflict) router.refresh();
        }
      } catch {
        toast.error("Não foi possível concluir a ação. Tente novamente.");
      }
    });
  }

  const update = (
    row: ShareRow,
    change: Partial<Pick<ShareRow, "level" | "finance">>,
  ) =>
    run(() =>
      updateShareAction({
        shareId: row.id,
        version: row.version,
        level: change.level ?? row.level,
        finance: change.finance ?? row.finance,
      }),
    );

  if (sharing.active.length === 0)
    return (
      <EmptyState
        icon={Share2}
        title="Ainda não compartilhado"
        description={
          sharing.canShare
            ? "Só o gestor e a administração veem este projeto. Compartilhe com pessoas ou equipes para trabalharem nele."
            : "Só o gestor e a administração veem este projeto."
        }
      />
    );

  return (
    <>
      <ul className="divide-y rounded-lg border" aria-label="Com acesso">
        {sharing.active.map((row) => {
          const guest =
            row.target.type === "user" && row.target.role === "GUEST";
          const levelId = `nivel-${row.id}`;
          return (
            <li
              key={row.id}
              className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <TargetLine target={row.target} />
              <div className="flex flex-wrap items-center gap-3">
                {sharing.canShare ? (
                  <>
                    <label htmlFor={levelId} className="sr-only">
                      Nível de {row.target.name}
                    </label>
                    <select
                      id={levelId}
                      value={row.level}
                      disabled={pending}
                      onChange={(event) =>
                        update(row, {
                          level: event.target.value as PermissionLevel,
                        })
                      }
                      className={cn(controlClassName, "w-auto")}
                    >
                      {levelOptions(guest).map((option) => (
                        <option
                          key={option.value}
                          value={option.value}
                          disabled={option.disabled}
                        >
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <Badge variant="secondary">
                    {PERMISSION_LEVEL_LABELS[row.level]}
                  </Badge>
                )}
                {sharing.canGrantFinance && !guest ? (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="accent-primary size-4"
                      checked={row.finance}
                      disabled={pending}
                      aria-label={`Financeiro de ${row.target.name}`}
                      onChange={(event) =>
                        update(row, { finance: event.target.checked })
                      }
                    />
                    <span aria-hidden>Financeiro</span>
                  </label>
                ) : row.finance ? (
                  <Badge variant="outline">Financeiro</Badge>
                ) : null}
                {sharing.canRevoke ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Revogar acesso de ${row.target.name}`}
                    disabled={pending}
                    onClick={() => setRevoking(row)}
                  >
                    <X className="size-4" aria-hidden />
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      <AlertDialog
        open={revoking !== null}
        onOpenChange={(open) => {
          if (!open) setRevoking(null);
        }}
      >
        {revoking ? (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Revogar o acesso de {revoking.target.name}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                {revoking.target.type === "team"
                  ? "Quem recebeu o acesso por esta equipe perde o acesso na hora, inclusive por link direto"
                  : "A pessoa perde o acesso na hora, inclusive por link direto"}
                , salvo se tiver acesso de outra forma. O compartilhamento fica
                no histórico de revogados.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                disabled={pending}
                onClick={(event) => {
                  event.preventDefault();
                  const target = revoking;
                  run(
                    () =>
                      revokeShareAction({
                        shareId: target.id,
                        version: target.version,
                      }),
                    () => setRevoking(null),
                  );
                }}
              >
                {pending ? "Aguarde…" : "Revogar"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        ) : null}
      </AlertDialog>
    </>
  );
}

function RevokedShares({
  rows,
  timeZone,
}: {
  rows: ShareRow[];
  timeZone: string;
}) {
  return (
    <details className="group rounded-lg border">
      <summary className="hover:bg-muted/40 focus-visible:ring-ring/50 cursor-pointer rounded-lg px-4 py-3 text-sm font-medium outline-none focus-visible:ring-3">
        Revogados ({rows.length})
      </summary>
      <ul className="divide-y border-t" aria-label="Revogados">
        {rows.map((row) => (
          <li key={row.id} className="grid gap-1 px-4 py-3">
            <TargetLine target={row.target} />
            <p className="text-muted-foreground text-sm">
              Tinha {PERMISSION_LEVEL_LABELS[row.level]}
              {row.finance ? " com Financeiro" : ""}. Revogado
              {row.revokedBy ? ` por ${row.revokedBy}` : ""}
              {row.revokedAt
                ? ` em ${formatDateTime(row.revokedAt, timeZone)}`
                : ""}
              .
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}

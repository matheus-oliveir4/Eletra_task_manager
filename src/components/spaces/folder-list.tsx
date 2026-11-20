"use client";

import {
  CircleAlert,
  FolderOpen,
  FolderPlus,
  Pencil,
  RefreshCw,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/feedback/empty-state";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateTime } from "@/lib/dates";
import { IDLE_STATE, type FormState } from "@/lib/form-state";
import {
  createFolderAction,
  renameFolderAction,
} from "@/server/spaces/actions";
import type { FolderRow } from "@/server/spaces/queries";

const FAILED: FormState = {
  status: "error",
  message: "Não foi possível salvar. Tente novamente.",
};

/** useActionState com a mesma proteção dos demais formulários: falha de rede vira mensagem. */
function useSafeAction(
  action: (state: FormState, data: FormData) => Promise<FormState>,
) {
  return useActionState(async (previous: FormState, data: FormData) => {
    try {
      return await action(previous, data);
    } catch {
      return FAILED;
    }
  }, IDLE_STATE);
}

function CreateFolderForm({ spaceId }: { spaceId: string }) {
  const [state, formAction] = useSafeAction(createFolderAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
  }, [state]);
  const name = failure?.values?.name ?? "";
  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="bg-muted/40 grid gap-3 rounded-lg border p-4"
    >
      {failure && !failure.fieldErrors ? <FormMessage state={failure} /> : null}
      <input type="hidden" name="spaceId" value={spaceId} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <Field
            key={`name:${name}`}
            id="pasta-nova"
            label="Nova pasta"
            name="name"
            autoComplete="off"
            required
            maxLength={80}
            defaultValue={name}
            errors={failure?.fieldErrors?.name}
          />
        </div>
        <SubmitButton pendingLabel="Criando…">
          <FolderPlus className="size-4" aria-hidden />
          Criar pasta
        </SubmitButton>
      </div>
    </form>
  );
}

function RenameFolderForm({
  folder,
  timeZone,
  onDone,
}: {
  folder: FolderRow;
  timeZone: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const [state, formAction] = useSafeAction(renameFolderAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  const conflict = failure?.conflict;
  const name = failure?.values?.name ?? folder.name;
  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      {conflict ? (
        <Alert
          variant="destructive"
          role="alert"
          tabIndex={-1}
          data-form-message
          className="focus-visible:ring-destructive/30 outline-none focus-visible:ring-3"
        >
          <CircleAlert aria-hidden />
          <AlertDescription className="grid gap-2">
            <span>
              Esta pasta foi alterada por {conflict.by ?? "outra pessoa"}
              {conflict.at
                ? ` em ${formatDateTime(conflict.at, timeZone)}`
                : ""}
              . O que você digitou foi mantido.
            </span>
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
          </AlertDescription>
        </Alert>
      ) : failure && !failure.fieldErrors ? (
        <FormMessage state={failure} />
      ) : null}
      <input type="hidden" name="folderId" value={folder.id} />
      <input type="hidden" name="version" value={folder.version} />
      <Field
        key={`name:${name}`}
        id="pasta-nome"
        label="Nome"
        name="name"
        autoComplete="off"
        required
        maxLength={80}
        defaultValue={name}
        errors={failure?.fieldErrors?.name}
      />
      <SubmitButton className="justify-self-start" pendingLabel="Salvando…">
        Salvar
      </SubmitButton>
    </form>
  );
}

export function FolderList({
  spaceId,
  archived,
  folders,
  timeZone,
}: {
  spaceId: string;
  archived: boolean;
  folders: FolderRow[];
  timeZone: string;
}) {
  const [renaming, setRenaming] = useState<FolderRow | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const close = useCallback(() => setRenaming(null), []);

  return (
    <div className="grid gap-4">
      {archived ? (
        <p className="text-muted-foreground text-sm" role="note">
          Espaço arquivado. Restaure o espaço para criar pastas novas.
        </p>
      ) : (
        <CreateFolderForm spaceId={spaceId} />
      )}

      {folders.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="Nenhuma pasta ainda"
          description="Pastas são opcionais e agrupam os projetos dentro do espaço."
        />
      ) : (
        <ul className="divide-y rounded-lg border" aria-label="Pastas">
          {folders.map((folder) => (
            <li
              key={folder.id}
              className="flex items-center justify-between gap-3 px-4 py-2.5"
            >
              <span className="flex min-w-0 items-center gap-2">
                <FolderOpen
                  className="text-muted-foreground size-4 shrink-0"
                  aria-hidden
                />
                <span className="truncate">{folder.name}</span>
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Renomear ${folder.name}`}
                onClick={(event) => {
                  triggerRef.current = event.currentTarget;
                  setRenaming(folder);
                }}
              >
                <Pencil className="size-4" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={renaming !== null}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        {renaming ? (
          <DialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              triggerRef.current?.focus();
            }}
          >
            <DialogHeader>
              <DialogTitle>Renomear {renaming.name}</DialogTitle>
              <DialogDescription>
                Os projetos da pasta continuam nela.
              </DialogDescription>
            </DialogHeader>
            <RenameFolderForm
              key={`${renaming.id}:${renaming.version}`}
              folder={renaming}
              timeZone={timeZone}
              onDone={close}
            />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

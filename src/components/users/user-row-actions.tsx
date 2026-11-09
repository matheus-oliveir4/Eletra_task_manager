"use client";

import {
  Ban,
  KeyRound,
  Link2Off,
  MoreHorizontal,
  Pencil,
  RotateCcw,
} from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { FormState } from "@/lib/form-state";
import type { AssignableRole } from "@/lib/roles";
import {
  disableUserAction,
  enableUserAction,
  issueAccessLinkAction,
  revokeAccessLinkAction,
  type LinkResult,
} from "@/server/users/actions";
import type { UserRow } from "@/server/users/queries";
import { LinkDialog } from "./link-dialog";
import { EditUserDialog } from "./user-form-dialog";

type Confirm = "disable" | "enable" | "revoke" | null;

export function UserRowActions({
  user,
  assignableRoles,
  timeZone,
}: {
  user: UserRow;
  assignableRoles: AssignableRole[];
  timeZone: string;
}) {
  const [pending, startTransition] = useTransition();
  const [editOpen, setEditOpen] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [link, setLink] = useState<LinkResult | null>(null);
  const actionsButtonRef = useRef<HTMLButtonElement>(null);

  function restoreActionsFocus(event: Event) {
    event.preventDefault();
    actionsButtonRef.current?.focus();
  }

  function notify(result: FormState<unknown>) {
    if (result.status === "success") toast.success(result.message);
    else if (result.status === "error") toast.error(result.message);
  }

  function run(kind: Exclude<Confirm, null>) {
    startTransition(async () => {
      try {
        const result =
          kind === "disable"
            ? await disableUserAction({
                userId: user.id,
                version: user.version,
              })
            : kind === "enable"
              ? await enableUserAction({
                  userId: user.id,
                  version: user.version,
                })
              : await revokeAccessLinkAction({ linkId: user.latestLink?.id });
        notify(result);
      } catch {
        toast.error("Não foi possível concluir a ação. Tente novamente.");
      } finally {
        setConfirm(null);
      }
    });
  }

  function issueLink() {
    startTransition(async () => {
      try {
        const result = await issueAccessLinkAction({ userId: user.id });
        if (result.status === "success" && result.data) setLink(result.data);
        else notify(result);
      } catch {
        toast.error("Não foi possível gerar o link. Tente novamente.");
      }
    });
  }

  const canRevoke = user.latestLink?.status === "PENDING";
  const linkLabel =
    user.status === "PENDING"
      ? "Gerar link de convite"
      : "Gerar link de redefinição de senha";
  const copy = {
    disable: {
      title: `Desativar ${user.name}?`,
      description:
        "A pessoa sai de todas as sessões e não consegue entrar. O histórico e a autoria continuam visíveis. Você pode reativar depois.",
      action: "Desativar",
    },
    enable: {
      title: `Reativar ${user.name}?`,
      description: "A pessoa volta a poder entrar com a senha que já tinha.",
      action: "Reativar",
    },
    revoke: {
      title: "Revogar o link pendente?",
      description:
        "O link deixa de funcionar imediatamente. Você pode gerar outro.",
      action: "Revogar link",
    },
  } as const;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={actionsButtonRef}
            variant="ghost"
            size="icon"
            aria-label={`Ações para ${user.name}`}
            disabled={pending}
          >
            <MoreHorizontal className="size-4" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil className="size-4" aria-hidden />
            Editar
          </DropdownMenuItem>
          {user.status !== "DISABLED" ? (
            <DropdownMenuItem onSelect={issueLink}>
              <KeyRound className="size-4" aria-hidden />
              {linkLabel}
            </DropdownMenuItem>
          ) : null}
          {canRevoke ? (
            <DropdownMenuItem onSelect={() => setConfirm("revoke")}>
              <Link2Off className="size-4" aria-hidden />
              Revogar link pendente
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          {user.status === "DISABLED" ? (
            <DropdownMenuItem onSelect={() => setConfirm("enable")}>
              <RotateCcw className="size-4" aria-hidden />
              Reativar
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => setConfirm("disable")}
            >
              <Ban className="size-4" aria-hidden />
              Desativar
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <EditUserDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        assignableRoles={assignableRoles}
        timeZone={timeZone}
        returnFocusRef={actionsButtonRef}
        initial={{
          userId: user.id,
          version: user.version,
          name: user.name,
          role: user.role as AssignableRole,
          contactEmail: user.contactEmail ?? "",
          matricula: user.matricula ?? "",
        }}
      />
      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
      >
        {confirm ? (
          <AlertDialogContent onCloseAutoFocus={restoreActionsFocus}>
            <AlertDialogHeader>
              <AlertDialogTitle>{copy[confirm].title}</AlertDialogTitle>
              <AlertDialogDescription>
                {copy[confirm].description}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                disabled={pending}
                onClick={(event) => {
                  event.preventDefault();
                  run(confirm);
                }}
              >
                {pending ? "Aguarde…" : copy[confirm].action}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        ) : null}
      </AlertDialog>
      <LinkDialog
        link={link}
        userName={user.name}
        timeZone={timeZone}
        onClose={() => setLink(null)}
        returnFocusRef={actionsButtonRef}
      />
    </>
  );
}

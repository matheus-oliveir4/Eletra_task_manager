"use client";

import { Archive, Ban, MoreHorizontal, Pencil, RotateCcw } from "lucide-react";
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
import {
  archiveSpaceAction,
  restoreSpaceAction,
} from "@/server/spaces/actions";
import { disableTeamAction, enableTeamAction } from "@/server/teams/actions";
import { EditEntityDialog } from "./entity-dialogs";
import { ORG_KINDS, type OrgEntity, type OrgKind } from "./org-kinds";

function toggle(kind: OrgKind, entity: OrgEntity): Promise<FormState> {
  const version = entity.version;
  if (kind === "team") {
    const input = { teamId: entity.id, version };
    return entity.inactive ? enableTeamAction(input) : disableTeamAction(input);
  }
  const input = { spaceId: entity.id, version };
  return entity.inactive
    ? restoreSpaceAction(input)
    : archiveSpaceAction(input);
}

/** Menu de linha de equipes e espaços: editar e desativar/reativar (ou arquivar/restaurar). */
export function EntityRowActions({
  kind,
  entity,
  timeZone,
}: {
  kind: OrgKind;
  entity: OrgEntity;
  timeZone: string;
}) {
  const [pending, startTransition] = useTransition();
  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const config = ORG_KINDS[kind];
  const copy = entity.inactive ? config.reactivate : config.deactivate;
  const ToggleIcon = entity.inactive
    ? RotateCcw
    : kind === "team"
      ? Ban
      : Archive;

  function run() {
    startTransition(async () => {
      try {
        const result = await toggle(kind, entity);
        if (result.status === "success") toast.success(result.message);
        else if (result.status === "error") toast.error(result.message);
      } catch {
        toast.error("Não foi possível concluir a ação. Tente novamente.");
      } finally {
        setConfirmOpen(false);
      }
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={buttonRef}
            variant="ghost"
            size="icon"
            aria-label={`Ações para ${entity.name}`}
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
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant={entity.inactive ? "default" : "destructive"}
            onSelect={() => setConfirmOpen(true)}
          >
            <ToggleIcon className="size-4" aria-hidden />
            {copy.menu}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <EditEntityDialog
        kind={kind}
        open={editOpen}
        onOpenChange={setEditOpen}
        timeZone={timeZone}
        returnFocusRef={buttonRef}
        initial={{
          id: entity.id,
          version: entity.version,
          name: entity.name,
          description: entity.description,
        }}
      />
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            buttonRef.current?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              {copy.title.replace("{name}", entity.name)}
            </AlertDialogTitle>
            <AlertDialogDescription>{copy.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                run();
              }}
            >
              {pending ? "Aguarde…" : copy.menu}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

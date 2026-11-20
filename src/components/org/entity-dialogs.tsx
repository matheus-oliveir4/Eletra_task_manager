"use client";

import { Plus } from "lucide-react";
import { useCallback, useState, type RefObject } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { FormState } from "@/lib/form-state";
import { createSpaceAction, updateSpaceAction } from "@/server/spaces/actions";
import { createTeamAction, updateTeamAction } from "@/server/teams/actions";
import { EntityForm, type EntityFormInitial } from "./entity-form";
import { ORG_KINDS, type OrgKind } from "./org-kinds";

const ACTIONS = {
  team: { create: createTeamAction, edit: updateTeamAction },
  space: { create: createSpaceAction, edit: updateSpaceAction },
} as const;

export function CreateEntityDialog({
  kind,
  timeZone,
}: {
  kind: OrgKind;
  timeZone: string;
}) {
  const [open, setOpen] = useState(false);
  const config = ORG_KINDS[kind];
  const handleSuccess = useCallback(
    (state: Extract<FormState, { status: "success" }>) => {
      toast.success(state.message);
      setOpen(false);
    },
    [],
  );
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" aria-hidden />
          {config.createLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{config.createLabel}</DialogTitle>
          <DialogDescription>{config.createDescription}</DialogDescription>
        </DialogHeader>
        <EntityForm
          kind={kind}
          mode="create"
          action={ACTIONS[kind].create}
          timeZone={timeZone}
          onSuccess={handleSuccess}
        />
      </DialogContent>
    </Dialog>
  );
}

export function EditEntityDialog({
  kind,
  initial,
  timeZone,
  open,
  onOpenChange,
  returnFocusRef,
}: {
  kind: OrgKind;
  initial: EntityFormInitial;
  timeZone: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
}) {
  const handleSuccess = useCallback(
    (state: Extract<FormState, { status: "success" }>) => {
      toast.success(state.message);
      onOpenChange(false);
    },
    [onOpenChange],
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Editar {initial.name}</DialogTitle>
          <DialogDescription>
            Alterações ficam registradas no histórico.
          </DialogDescription>
        </DialogHeader>
        <EntityForm
          key={`${initial.id}:${initial.version}`}
          kind={kind}
          mode="edit"
          action={ACTIONS[kind].edit}
          timeZone={timeZone}
          initial={initial}
          onSuccess={handleSuccess}
        />
      </DialogContent>
    </Dialog>
  );
}

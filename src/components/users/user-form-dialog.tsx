"use client";

import { Pencil, UserPlus } from "lucide-react";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { AssignableRole } from "@/lib/roles";
import {
  createUserAction,
  updateUserAction,
  type LinkResult,
} from "@/server/users/actions";
import { CopyLinkField } from "./copy-link-field";
import { UserForm, type UserFormInitial } from "./user-form";

export function CreateUserDialog({
  assignableRoles,
  timeZone,
}: {
  assignableRoles: AssignableRole[];
  timeZone: string;
}) {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<{
    message: string;
    link: LinkResult;
  } | null>(null);
  const handleSuccess = useCallback(
    (state: { message: string; data?: LinkResult }) => {
      if (state.data) setCreated({ message: state.message, link: state.data });
    },
    [],
  );
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setCreated(null);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <UserPlus className="size-4" aria-hidden />
          Novo usuário
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {created ? "Usuário cadastrado" : "Novo usuário"}
          </DialogTitle>
          <DialogDescription>
            {created
              ? created.message
              : "O usuário define a própria senha pelo link de convite."}
          </DialogDescription>
        </DialogHeader>
        {created ? (
          <CopyLinkField
            url={created.link.url}
            expiresAt={created.link.expiresAt}
            timeZone={timeZone}
          />
        ) : (
          <UserForm
            mode="create"
            action={createUserAction}
            assignableRoles={assignableRoles}
            timeZone={timeZone}
            onSuccess={handleSuccess}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export function EditUserDialog({
  initial,
  assignableRoles,
  timeZone,
  open,
  onOpenChange,
}: {
  initial: UserFormInitial;
  assignableRoles: AssignableRole[];
  timeZone: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <Pencil className="mr-2 inline size-4" aria-hidden />
            Editar {initial.name}
          </DialogTitle>
          <DialogDescription>
            Alterações ficam registradas no histórico.
          </DialogDescription>
        </DialogHeader>
        <UserForm
          mode="edit"
          action={updateUserAction}
          assignableRoles={assignableRoles}
          timeZone={timeZone}
          initial={initial}
          onSuccess={close}
        />
      </DialogContent>
    </Dialog>
  );
}

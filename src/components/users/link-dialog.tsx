"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LINK_PURPOSE_LABELS } from "@/lib/access-links";
import type { LinkResult } from "@/server/users/actions";
import { CopyLinkField } from "./copy-link-field";

export function LinkDialog({
  link,
  userName,
  timeZone,
  onClose,
}: {
  link: LinkResult | null;
  userName: string;
  timeZone: string;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={link !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {link ? LINK_PURPOSE_LABELS[link.purpose] : "Link de acesso"}
          </DialogTitle>
          <DialogDescription>
            Link gerado para {userName}. Links pendentes anteriores foram
            revogados.
          </DialogDescription>
        </DialogHeader>
        {link ? (
          <CopyLinkField
            url={link.url}
            expiresAt={link.expiresAt}
            timeZone={timeZone}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

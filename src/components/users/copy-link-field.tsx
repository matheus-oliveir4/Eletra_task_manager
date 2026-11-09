"use client";

import { Copy } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateTime } from "@/lib/dates";

export function CopyLinkField({
  url,
  expiresAt,
  timeZone,
}: {
  url: string;
  expiresAt: string;
  timeZone: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado.");
    } catch {
      inputRef.current?.select();
      toast.info("Selecionamos o link. Use Ctrl+C para copiar.");
    }
  }
  return (
    <div className="grid gap-2">
      <Label htmlFor="link-gerado">Link de acesso</Label>
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
        <Input
          id="link-gerado"
          ref={inputRef}
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
        />
        <Button type="button" onClick={copy}>
          <Copy className="size-4" aria-hidden />
          Copiar
        </Button>
      </div>
      <p className="text-muted-foreground text-sm">
        Válido até{" "}
        <span className="tabular-nums">
          {formatDateTime(expiresAt, timeZone)}
        </span>
        , uso único. Este link aparece só agora: envie por um canal seguro.
      </p>
    </div>
  );
}

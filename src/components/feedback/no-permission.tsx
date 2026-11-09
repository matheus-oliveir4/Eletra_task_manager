import { ShieldX } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function NoPermission() {
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-3 py-16 text-center">
      <ShieldX className="text-muted-foreground size-10" aria-hidden />
      <h1 className="font-display text-xl font-semibold">
        Você não tem permissão para acessar esta página
      </h1>
      <p className="text-muted-foreground">
        Se precisar de acesso, fale com um administrador.
      </p>
      <Button asChild variant="secondary">
        <Link href="/inicio">Voltar ao início</Link>
      </Button>
    </div>
  );
}

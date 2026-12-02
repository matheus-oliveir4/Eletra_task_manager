import { cn } from "@/lib/utils";

/**
 * Largura do conteúdo da página (AGENTS.md, L1): `trabalho` usa a largura total; `leitura` (formulários,
 * administração, perfil) limita a `max-w-6xl` e centraliza. O padding horizontal vem do `main` do AppShell.
 */
export function PageContainer({
  variant,
  className,
  children,
}: {
  variant: "trabalho" | "leitura";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "w-full",
        variant === "leitura" && "mx-auto max-w-6xl",
        className,
      )}
    >
      {children}
    </div>
  );
}

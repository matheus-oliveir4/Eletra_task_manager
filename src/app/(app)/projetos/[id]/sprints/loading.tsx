import { Skeleton } from "@/components/ui/skeleton";

/** Mesma estrutura do backlog: cabeçalho de uma linha, barra de ferramentas e linhas da tabela. */
export default function Loading() {
  return (
    <div className="grid gap-3" role="status">
      <span className="sr-only">Carregando…</span>
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-8 w-28" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-24" />
      </div>
      <div className="grid gap-2">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    </div>
  );
}

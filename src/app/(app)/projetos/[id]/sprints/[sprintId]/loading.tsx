import { Skeleton } from "@/components/ui/skeleton";

/** Mesma estrutura da página: cabeçalho de uma linha, indicadores, barra de ferramentas e linhas da lista. */
export default function Loading() {
  return (
    <div className="grid gap-3" role="status">
      <span className="sr-only">Carregando…</span>
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-7 w-72" />
        <Skeleton className="h-8 w-36" />
      </div>
      <Skeleton className="h-9 w-full" />
      <div className="flex items-center gap-8">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-9 w-24" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-64" />
      </div>
      <div className="grid gap-2">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    </div>
  );
}

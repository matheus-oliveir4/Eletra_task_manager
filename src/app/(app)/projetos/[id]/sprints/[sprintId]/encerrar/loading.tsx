import { PageContainer } from "@/components/app-shell/page-container";
import { Skeleton } from "@/components/ui/skeleton";

/** Mesma estrutura da tela: título, resumo, pendências e campo de resumo. */
export default function Loading() {
  return (
    <PageContainer variant="leitura">
      <div className="grid gap-4" role="status">
        <span className="sr-only">Carregando…</span>
        <Skeleton className="h-7 w-64" />
        <div className="flex gap-8">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-10 w-20" />
          ))}
        </div>
        <div className="grid gap-2">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-16 w-full" />
          ))}
        </div>
        <Skeleton className="h-28 w-full" />
      </div>
    </PageContainer>
  );
}

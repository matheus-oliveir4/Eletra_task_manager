import { PageContainer } from "@/components/app-shell/page-container";
import { Skeleton } from "@/components/ui/skeleton";

/** Mesma largura da página (leitura) e da coluna do formulário, para o conteúdo não pular ao carregar. */
export default function Loading() {
  return (
    <PageContainer variant="leitura">
      <div className="grid max-w-3xl gap-6" role="status">
        <span className="sr-only">Carregando formulário de novo projeto…</span>
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-9 w-56" />
        <div className="grid gap-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-14 w-full" />
          ))}
        </div>
      </div>
    </PageContainer>
  );
}

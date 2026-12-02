import { PageContainer } from "@/components/app-shell/page-container";
import { Skeleton } from "@/components/ui/skeleton";

/** Mesma largura da página de perfil (leitura), para o conteúdo não pular ao carregar. */
export default function Loading() {
  return (
    <PageContainer variant="leitura">
      <div className="grid gap-6" role="status">
        <span className="sr-only">Carregando perfil…</span>
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-4 w-64" />
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    </PageContainer>
  );
}

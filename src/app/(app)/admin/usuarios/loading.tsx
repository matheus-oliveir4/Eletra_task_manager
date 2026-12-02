import { PageContainer } from "@/components/app-shell/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageContainer variant="leitura">
      <div
        className="grid gap-6"
        aria-busy="true"
        aria-label="Carregando usuários"
      >
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-9 w-full" />
        <div className="grid gap-2">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </div>
      </div>
    </PageContainer>
  );
}

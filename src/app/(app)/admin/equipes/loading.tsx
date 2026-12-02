import { PageContainer } from "@/components/app-shell/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageContainer variant="leitura">
      <div
        className="grid gap-6"
        aria-busy="true"
        aria-label="Carregando equipes"
      >
        <Skeleton className="h-9 w-48" />
        <div className="grid gap-2">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-14 w-full" />
          ))}
        </div>
      </div>
    </PageContainer>
  );
}

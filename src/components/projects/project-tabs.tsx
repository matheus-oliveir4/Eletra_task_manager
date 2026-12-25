import Link from "next/link";
import { cn } from "cn";

const TABS = [
  { key: "tarefas", label: "Tarefas" },
  { key: "backlog", label: "Backlog" },
  { key: "sprints", label: "Sprints" },
] as const;

export type ProjectSection = (typeof TABS)[number]["key"];

/**
 * Seções de trabalho do projeto, numa linha curta (L2/L3): ficam no cabeçalho, ao lado do título, e não numa
 * faixa à parte, para não empurrar as tarefas para baixo. Configurações continua no resumo do projeto.
 */
export function ProjectTabs({
  projectId,
  current,
}: {
  projectId: string;
  current: ProjectSection;
}) {
  return (
    <nav aria-label="Seções do projeto" className="flex items-center gap-1">
      {TABS.map((tab) => (
        <Link
          key={tab.key}
          href={`/projetos/${projectId}/${tab.key}`}
          aria-current={tab.key === current ? "page" : undefined}
          className={cn(
            "focus-visible:ring-ring/50 inline-flex h-8 items-center rounded-lg px-3 text-sm font-medium outline-none focus-visible:ring-3",
            tab.key === current
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

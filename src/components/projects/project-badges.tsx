import {
  CircleCheck,
  CircleDashed,
  CirclePause,
  CirclePlay,
  Flag,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  PROJECT_PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  type ProjectPriority,
  type ProjectStatus,
} from "@/lib/projects";

const STATUS_STYLES: Record<
  ProjectStatus,
  { icon: LucideIcon; className: string }
> = {
  PLANNED: { icon: CircleDashed, className: "bg-muted text-foreground" },
  IN_PROGRESS: {
    icon: CirclePlay,
    className: "bg-info/15 text-foreground border-info/40",
  },
  PAUSED: {
    icon: CirclePause,
    className: "bg-warning/20 text-foreground border-warning/50",
  },
  DONE: {
    icon: CircleCheck,
    className: "bg-success/15 text-foreground border-success/40",
  },
};

/** O ícone e o texto carregam o significado; a cor só reforça (WCAG 1.4.1). */
export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const { icon: Icon, className } = STATUS_STYLES[status];
  return (
    <Badge variant="outline" className={className}>
      <Icon className="size-3.5" aria-hidden />
      {PROJECT_STATUS_LABELS[status]}
    </Badge>
  );
}

const PRIORITY_STYLES: Record<ProjectPriority, string> = {
  LOW: "text-muted-foreground",
  MEDIUM: "text-foreground",
  HIGH: "bg-warning/20 text-foreground border-warning/50",
  CRITICAL: "bg-destructive/10 text-destructive border-destructive/40",
};

export function ProjectPriorityBadge({
  priority,
}: {
  priority: ProjectPriority;
}) {
  return (
    <Badge variant="outline" className={PRIORITY_STYLES[priority]}>
      <Flag className="size-3.5" aria-hidden />
      <span className="sr-only">Prioridade </span>
      {PROJECT_PRIORITY_LABELS[priority]}
    </Badge>
  );
}

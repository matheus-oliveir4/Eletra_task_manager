import { cn } from "cn";
import type { StatusColor } from "@/lib/tasks";

/** D8: cada cor da paleta usa um token do design system; o nome do status aparece sempre. */
export const STATUS_COLOR_CLASSES: Record<StatusColor, string> = {
  NEUTRAL: "bg-muted text-foreground border-border",
  PRIMARY: "bg-primary/10 text-foreground border-primary/30",
  INFO: "bg-info/10 text-info border-info/30",
  SUCCESS: "bg-success/10 text-success border-success/30",
  WARNING: "bg-warning/15 text-foreground border-warning/40",
  DANGER: "bg-destructive/10 text-destructive border-destructive/30",
  LIME: "bg-brand-lime/25 text-foreground border-brand-lime/50",
};

export function StatusBadge({
  name,
  color,
  className,
}: {
  name: string;
  color: StatusColor;
  className?: string;
}) {
  return (
    <span
      data-color={color}
      className={cn(
        "inline-flex h-6 max-w-full items-center rounded-full border px-2.5 text-xs font-medium",
        STATUS_COLOR_CLASSES[color],
        className,
      )}
    >
      <span className="truncate">{name}</span>
    </span>
  );
}

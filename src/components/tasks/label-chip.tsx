import { Tag } from "lucide-react";
import { cn } from "cn";
import { STATUS_COLOR_CLASSES } from "@/components/tasks/status-badge";
import type { StatusColor } from "@/lib/tasks";

/**
 * Etiqueta (D25): mesma paleta dos status, em forma de etiqueta (canto reto e ícone) para não ser
 * confundida com o selo de status. O nome aparece sempre; a arquivada leva borda tracejada e o aviso.
 */
export function LabelChip({
  name,
  color,
  archived = false,
  className,
}: {
  name: string;
  color: StatusColor;
  archived?: boolean;
  className?: string;
}) {
  return (
    <span
      data-color={color}
      className={cn(
        "inline-flex h-6 max-w-full items-center gap-1 rounded-md border px-2 text-xs font-medium",
        STATUS_COLOR_CLASSES[color],
        archived && "border-dashed",
        className,
      )}
    >
      <Tag className="size-3 shrink-0 opacity-70" aria-hidden />
      <span className="truncate">{name}</span>
      {archived ? (
        <span className="text-muted-foreground font-normal">(arquivada)</span>
      ) : null}
    </span>
  );
}

/**
 * Etiquetas de uma linha da lista (R2): as primeiras `max` e o resto como "+N", com os nomes no título.
 * `inline` usa só `span`, para caber dentro do botão da edição na linha (que já tem o nome acessível).
 */
export function LabelChips({
  labels,
  label,
  max = 3,
  className,
  inline = false,
}: {
  labels: Array<{ id: string; name: string; color: StatusColor }>;
  /** Nome acessível da lista ("Etiquetas de T-12"); sem uso com `inline`. */
  label?: string;
  max?: number;
  className?: string;
  inline?: boolean;
}) {
  if (labels.length === 0) return null;
  const shown = labels.slice(0, max);
  const rest = labels.slice(max);
  const restNames = rest.map((item) => item.name).join(", ");
  const List = inline ? "span" : "ul";
  const Item = inline ? "span" : "li";
  return (
    <List
      className={cn(inline ? "flex gap-1" : "flex flex-wrap gap-1", className)}
      aria-label={inline ? undefined : label}
      title={labels.map((item) => item.name).join(", ")}
    >
      {shown.map((item) => (
        <Item key={item.id} className="max-w-48">
          <LabelChip name={item.name} color={item.color} />
        </Item>
      ))}
      {rest.length > 0 ? (
        <Item>
          <span
            aria-hidden
            title={restNames}
            className="text-muted-foreground inline-flex h-6 items-center rounded-md border px-1.5 text-xs font-medium tabular-nums"
          >
            +{rest.length}
          </span>
          <span className="sr-only">
            Mais {rest.length} etiquetas: {restNames}
          </span>
        </Item>
      ) : null}
    </List>
  );
}

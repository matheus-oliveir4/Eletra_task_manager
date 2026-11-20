import { Archive, CircleCheck, CircleOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ORG_KINDS, type OrgKind } from "./org-kinds";

const STYLES = {
  active: "bg-success/15 text-foreground border-success/40",
  inactive: "bg-muted text-muted-foreground",
} as const;

export function EntityStateBadge({
  kind,
  inactive,
}: {
  kind: OrgKind;
  inactive: boolean;
}) {
  const state = inactive ? "inactive" : "active";
  const Icon = !inactive ? CircleCheck : kind === "space" ? Archive : CircleOff;
  return (
    <Badge variant="outline" className={STYLES[state]}>
      <Icon className="size-3.5" aria-hidden />
      {ORG_KINDS[kind].stateLabels[state]}
    </Badge>
  );
}

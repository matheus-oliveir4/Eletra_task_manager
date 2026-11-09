import {
  CircleCheck,
  CircleDashed,
  CircleOff,
  Clock,
  Link2Off,
  MailCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  LINK_PURPOSE_LABELS,
  LINK_STATUS_LABELS,
  type AccessLinkPurpose,
  type AccessLinkStatus,
} from "@/lib/access-links";
import { STATUS_LABELS, type UserStatus } from "@/lib/roles";

const USER_ICONS = {
  ACTIVE: CircleCheck,
  PENDING: CircleDashed,
  DISABLED: CircleOff,
} as const;
const USER_STYLES = {
  ACTIVE: "bg-success/15 text-foreground border-success/40",
  PENDING: "bg-warning/20 text-foreground border-warning/50",
  DISABLED: "bg-muted text-muted-foreground",
} as const;

export function UserStatusBadge({ status }: { status: UserStatus }) {
  const Icon = USER_ICONS[status];
  return (
    <Badge variant="outline" className={USER_STYLES[status]}>
      <Icon className="size-3.5" aria-hidden />
      {STATUS_LABELS[status]}
    </Badge>
  );
}

const LINK_ICONS = {
  PENDING: Clock,
  ACCEPTED: MailCheck,
  REVOKED: Link2Off,
  EXPIRED: Link2Off,
} as const;

export function LinkStatusBadge({
  purpose,
  status,
}: {
  purpose: AccessLinkPurpose;
  status: AccessLinkStatus;
}) {
  const Icon = LINK_ICONS[status];
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
      <Icon className="size-3.5" aria-hidden />
      {LINK_PURPOSE_LABELS[purpose]}: {LINK_STATUS_LABELS[status].toLowerCase()}
    </span>
  );
}

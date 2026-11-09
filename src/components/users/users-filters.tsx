import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { controlClassName } from "@/components/ui/control-styles";
import { ROLE_LABELS, ROLES, STATUS_LABELS, USER_STATUSES } from "@/lib/roles";

export function UsersFilters({
  q,
  role,
  status,
}: {
  q?: string;
  role?: string;
  status?: string;
}) {
  return (
    <form
      method="get"
      role="search"
      aria-label="Filtrar usuários"
      className="grid gap-3 sm:grid-cols-2 lg:flex lg:items-end"
    >
      <div className="grid min-w-0 gap-1.5 lg:min-w-56 lg:flex-1">
        <Label htmlFor="filtro-q">Buscar por nome ou matrícula</Label>
        <Input
          id="filtro-q"
          name="q"
          defaultValue={q}
          type="search"
          maxLength={120}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="filtro-papel">Papel</Label>
        <select
          id="filtro-papel"
          name="role"
          defaultValue={role ?? ""}
          className={controlClassName}
        >
          <option value="">Todos</option>
          {ROLES.map((value) => (
            <option key={value} value={value}>
              {ROLE_LABELS[value]}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="filtro-status">Situação</Label>
        <select
          id="filtro-status"
          name="status"
          defaultValue={status ?? ""}
          className={controlClassName}
        >
          <option value="">Todas</option>
          {USER_STATUSES.map((value) => (
            <option key={value} value={value}>
              {STATUS_LABELS[value]}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" variant="secondary">
        <Search className="size-4" aria-hidden />
        Filtrar
      </Button>
    </form>
  );
}

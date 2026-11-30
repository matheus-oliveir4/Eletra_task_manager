import { Search } from "lucide-react";
import { SelectField } from "@/components/forms/select-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
      <SelectField
        id="filtro-papel"
        label="Papel"
        name="role"
        defaultValue={role ?? ""}
        options={[
          { value: "", label: "Todos" },
          ...ROLES.map((value) => ({
            value: value,
            label: ROLE_LABELS[value],
          })),
        ]}
      />
      <SelectField
        id="filtro-status"
        label="Situação"
        name="status"
        defaultValue={status ?? ""}
        options={[
          { value: "", label: "Todas" },
          ...USER_STATUSES.map((value) => ({
            value: value,
            label: STATUS_LABELS[value],
          })),
        ]}
      />
      <Button type="submit" variant="secondary">
        <Search className="size-4" aria-hidden />
        Filtrar
      </Button>
    </form>
  );
}

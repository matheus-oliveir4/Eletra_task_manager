"use client";

import { useRouter } from "next/navigation";
import { SelectField } from "@/components/forms/select-field";
import type { TaskGroupBy } from "@/lib/validation/tasks";

/** Valor do seletor (português) de cada agrupamento. */
const VALUES: Record<TaskGroupBy, string> = {
  list: "lista",
  status: "status",
  sprint: "sprint",
};

/**
 * Agrupar por Lista ou Status. Trocar navega para o endereço pronto (`hrefs`), que já mantém busca,
 * filtros e visão; o valor não vai em nenhum formulário.
 */
export function GroupBySelect({
  value,
  hrefs,
}: {
  value: TaskGroupBy;
  hrefs: Record<TaskGroupBy, string>;
}) {
  const router = useRouter();
  return (
    <SelectField
      id="barra-tarefas-agrupar"
      label="Agrupar por"
      value={VALUES[value]}
      options={[
        { value: "lista", label: "Lista" },
        { value: "status", label: "Status" },
        { value: "sprint", label: "Sprint" },
      ]}
      onChange={(event) =>
        router.push(
          event.target.value === "status"
            ? hrefs.status
            : event.target.value === "sprint"
              ? hrefs.sprint
              : hrefs.list,
        )
      }
      className="w-28"
      frameClassName="flex items-center gap-2"
      // Rótulo e seletor na mesma linha.
      labelClassName="text-muted-foreground font-normal whitespace-nowrap"
    />
  );
}

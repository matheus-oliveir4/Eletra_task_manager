"use client";

import { useRouter } from "next/navigation";
import { SelectField } from "@/components/forms/select-field";

/**
 * Agrupar por Lista ou Status. Trocar navega para o endereço pronto (`hrefs`), que já mantém busca,
 * filtros e visão; o valor não vai em nenhum formulário.
 */
export function GroupBySelect({
  value,
  hrefs,
}: {
  value: "list" | "status";
  hrefs: { list: string; status: string };
}) {
  const router = useRouter();
  return (
    <div className="[&>div]:flex [&>div]:items-center [&>div]:gap-2">
      <SelectField
        id="barra-tarefas-agrupar"
        label="Agrupar por"
        value={value === "status" ? "status" : "lista"}
        options={[
          { value: "lista", label: "Lista" },
          { value: "status", label: "Status" },
        ]}
        onChange={(event) =>
          router.push(
            event.target.value === "status" ? hrefs.status : hrefs.list,
          )
        }
        className="w-28"
        // Rótulo e seletor na mesma linha.
        labelClassName="text-muted-foreground font-normal whitespace-nowrap"
      />
    </div>
  );
}

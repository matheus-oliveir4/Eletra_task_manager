# Seletores e caixas de seleção custom — plano de implementação

> **Execução:** inline pela sessão principal (regra da Tarefa 03: sem subagente implementador), com
> `superpowers:test-driven-development`; uma revisão única por subagente no fim (aprovada pela pessoa).
> Passos em checkbox (`- [ ]`).

**Objetivo:** trocar todo `<select>`, checkbox e radio nativo por componentes do design system (shadcn/Radix),
com a lista aberta nos tokens e nos dois temas, e busca nos seletores de pessoas.

**Arquitetura:** base shadcn em `src/components/ui/` (`select`, `checkbox`, `radio-group`, `popover` pelo
CLI, sem sobrescrever nada; `command` escrito à mão sem `input-group`). Dois campos de formulário com a API
atual do `SelectField`: `SelectField` (Radix Select) e `PersonField` (Popover + cmdk). Ambos levam o valor no
envio por um `<input type="hidden">` controlado, o que permite valor vazio e mantém os nomes e valores
enviados de hoje. Nenhuma mudança no servidor.

**Especificação:** `docs/superpowers/specs/2026-11-30-seletores-custom-design.md`.

**Stack:** Next.js 16.4, React 19.3, `radix-ui` 1.8, shadcn 4.23 (estilo `radix-nova`), `cmdk` 1.1.1,
Vitest + Testing Library (jsdom com polyfills do Radix em `tests/support/setup-dom.ts`), Playwright.

Ambiente: rode o Vitest a partir de `cd "C:/eletra/Task_maganer"`; saída longa em arquivo.

---

## Mapa de arquivos

| Arquivo | Papel |
|---|---|
| `src/components/ui/{select,checkbox,radio-group,popover}.tsx` | novos, pelo CLI do shadcn |
| `src/components/ui/command.tsx` | novo, à mão (cmdk), com ícone de busca sem `input-group` |
| `src/components/forms/select-field.tsx` | reescrito: Radix Select, mesma API, `"use client"` |
| `src/components/forms/person-field.tsx` | novo: combobox com busca (nome ou matrícula) |
| `src/components/forms/field-value.ts` | novo, puro: sentinela do vazio, normalização da busca, estado inicial |
| `src/components/forms/use-field-value.ts` | novo: estado do valor (controlado ou não, reset do formulário, `defaultValue` novo) |
| `src/components/forms/field-frame.tsx` | novo: rótulo, dica e erro comuns aos dois campos |
| telas | trocas listadas nas Tarefas 4 a 6 |
| `tests/support/choose.ts` | helper `chooseOption` (Testing Library) |
| `e2e/helpers.ts` | helper `chooseOption` (Playwright) e helpers existentes migrados |
| `tests/unit/components/select-field.test.tsx`, `person-field.test.tsx`, `tests/unit/lib/field-value.test.ts`, `tests/unit/native-controls-scan.test.ts` | novos |

---

### Tarefa 1: base shadcn e `cmdk`

- [ ] `npx shadcn add select checkbox radio-group popover` (confirmado por `--dry-run`: só cria os quatro
  arquivos; não sobrescreve nada). Conferir que os imports usam `cn` de `"cn"` e `radix-ui`.
- [ ] `npm install cmdk@1.1.1` (pacote confirmado: `pacocoursey/cmdk`, peer React 19).
- [ ] Escrever `src/components/ui/command.tsx` com `Command`, `CommandInput` (ícone `SearchIcon` em um
  `div` com borda inferior, sem `input-group`), `CommandList`, `CommandEmpty`, `CommandGroup`, `CommandItem`
  (marca `CheckIcon` quando `data-checked=true`), nas classes do registro do shadcn.
- [ ] Ajustes de acessibilidade nos gerados: `SelectItem` e `CommandItem` com `min-h-8` (alvo ≥ 24 px);
  `SelectContent` com `position="popper"` por padrão (lista abaixo do campo, largura do gatilho); o
  `CheckboxPrimitive.Root` com `size-4` e área clicável pelo `<label>`.
- [ ] `npm run lint && npm run typecheck`; commit `chore: componentes base de seleção do shadcn e cmdk`.

### Tarefa 2: utilitários puros (`field-value.ts`)

Testes primeiro em `tests/unit/lib/field-value.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  EMPTY_VALUE,
  fromRadix,
  initialValue,
  matchesSearch,
  toRadix,
} from "@/components/forms/field-value";

describe("valor dos campos de seleção", () => {
  it("traduz o vazio para a sentinela do Radix e de volta", () => {
    expect(toRadix("")).toBe(EMPTY_VALUE);
    expect(fromRadix(EMPTY_VALUE)).toBe("");
    expect(toRadix("abc")).toBe("abc");
    expect(fromRadix("abc")).toBe("abc");
  });

  it("começa no defaultValue ou, como o nativo, na primeira opção habilitada", () => {
    const options = [
      { value: "a", label: "A", disabled: true },
      { value: "b", label: "B" },
    ];
    expect(initialValue("x", options)).toBe("x");
    expect(initialValue(undefined, options)).toBe("b");
    expect(initialValue(undefined, [])).toBe("");
  });

  it("busca sem diferenciar acento nem maiúsculas, em qualquer palavra", () => {
    expect(matchesSearch("João Câmara · E2E0007", "joao")).toBe(true);
    expect(matchesSearch("João Câmara · E2E0007", "CAMARA")).toBe(true);
    expect(matchesSearch("João Câmara · E2E0007", "e2e0007")).toBe(true);
    expect(matchesSearch("João Câmara · E2E0007", "maria")).toBe(false);
    expect(matchesSearch("João Câmara", "  ")).toBe(true);
  });
});
```

Implementação:

```ts
export type FieldOption = { value: string; label: string; disabled?: boolean };

/** O Radix e o cmdk não aceitam item com valor vazio; o vazio vira esta sentinela só dentro deles. */
export const EMPTY_VALUE = "__vazio__";
export const toRadix = (value: string) => (value === "" ? EMPTY_VALUE : value);
export const fromRadix = (value: string) => (value === EMPTY_VALUE ? "" : value);

/** Igual ao `<select>` nativo: sem valor inicial, vale a primeira opção habilitada. */
export function initialValue(
  defaultValue: string | undefined,
  options: FieldOption[],
): string {
  if (defaultValue !== undefined) return defaultValue;
  return options.find((option) => !option.disabled)?.value ?? "";
}

const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

export function matchesSearch(label: string, search: string): boolean {
  const term = normalize(search);
  return term === "" || normalize(label).includes(term);
}
```

- [ ] Rodar o teste (falha), implementar, rodar (passa). Commits `test:` e `feat:`.

### Tarefa 3: `SelectField`, `PersonField` e o estado comum

**`use-field-value.ts`** (`"use client"`): `useFieldValue({ value, defaultValue, options, onChange })`
devolve `{ current, setCurrent, inputRef }`.
- controlado quando `value !== undefined` (usa `value`; `setCurrent` só chama `onChange`);
- não controlado: estado iniciado por `initialValue`; quando o `defaultValue` muda (falha do servidor
  devolvendo `values`), o estado acompanha, pelo padrão "estado anterior no render" (sem efeito);
- `useEffect` liga `reset` no `inputRef.current.form` e volta ao `defaultValue` mais recente (ref), como o
  nativo depois de uma action do React 19;
- `setCurrent(next)` grava e chama `onChange?.({ target: { value: next } })`.

**`field-frame.tsx`:** `FieldFrame({ id, label, hint, errors, labelClassName, children })` com o mesmo
markup de hoje (`grid gap-1.5`, `<Label htmlFor={id}>`, dica `${id}-dica`, erro `${id}-erro`) e
`describedBy(id, hint, errors, extra)` exportado.

**`select-field.tsx`** (`"use client"`), API de hoje mais `labelClassName` e `disabled` por opção:

```tsx
export type SelectFieldProps = {
  label: string;
  name?: string;
  options: FieldOption[];
  errors?: string[];
  hint?: string;
  id?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (event: { target: { value: string } }) => void;
  disabled?: boolean;
  required?: boolean;
  "aria-describedby"?: string;
  className?: string;
  labelClassName?: string;
};
```

Render: `FieldFrame` → `Select value={toRadix(current)} onValueChange={(v) => setCurrent(fromRadix(v))}
disabled` → `SelectTrigger id aria-invalid aria-describedby aria-required className={cn("w-full",
className)}` com `SelectValue` → `SelectContent` com um `SelectItem value={toRadix(o.value)}
disabled={o.disabled}` por opção; e `{name ? <input ref type="hidden" name value={current}
disabled={disabled} /> : <input ref type="hidden" value={current} disabled />}` (sempre há input para achar o
`form` no reset; sem `name` ele não é enviado).

**`person-field.tsx`** (`"use client"`), mesma API e `searchPlaceholder` (padrão "Buscar por nome ou
matrícula") e `emptyText` ("Nenhuma pessoa encontrada."): `Popover` controlado (`open`) → `PopoverTrigger
asChild` com `Button variant="outline" role="combobox" aria-expanded aria-haspopup="listbox" id aria-invalid
aria-describedby aria-required` mostrando o rótulo da opção atual (ou "Selecione") e `ChevronsUpDown` →
`PopoverContent` largura do gatilho (`w-(--radix-popover-trigger-width) p-0`) → `Command filter={(value,
search, keywords) => (matchesSearch(keywords?.[0] ?? "", search) ? 1 : 0)}` → `CommandInput`,
`CommandList`, `CommandEmpty`, `CommandItem value={toRadix(o.value)} keywords={[o.label]}
data-checked={o.value === current} onSelect={() => { setCurrent(o.value); setOpen(false); }}`. O hidden input
igual ao do `SelectField`. O foco volta ao gatilho ao fechar (padrão do Popover).

Testes primeiro (`tests/unit/components/select-field.test.tsx` e `person-field.test.tsx`), com o helper
`tests/support/choose.ts`:

```ts
import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

/** Abre o campo (SelectField ou PersonField) pelo rótulo e escolhe a opção pelo nome. */
export async function chooseOption(
  user: UserEvent,
  label: string | RegExp,
  option: string | RegExp,
) {
  await user.click(screen.getByLabelText(label));
  await user.click(await screen.findByRole("option", { name: option }));
}

/** Valor que o formulário enviaria para `name`. */
export const submittedValue = (form: HTMLFormElement, name: string) =>
  new FormData(form).get(name);

export { within };
```

Casos (cada um um `it`):
1. `SelectField`: rótulo ligado ao gatilho (`getByRole("combobox", { name })`); escolher "Alta" →
   `submittedValue(form, "priority") === "HIGH"` e o gatilho mostra "Alta".
2. Opção vazia ("Todas", `""`) escolhida → `submittedValue === ""`.
3. Sem `defaultValue` → primeira opção habilitada; opção `disabled` não pode ser escolhida.
4. `onChange` recebe `{ target: { value } }`.
5. `form.reset()` depois de escolher → volta ao `defaultValue`.
6. `rerender` com `defaultValue` novo → mostra e envia o novo.
7. `errors` e `hint` → `aria-invalid="true"` e `aria-describedby` com `-dica` e `-erro` no gatilho.
8. `disabled` → gatilho desabilitado e valor não enviado.
9. `PersonField`: busca "joao" mostra "João Câmara · E2E0007" e esconde "Maria"; busca pela matrícula
   acha; sem resultado mostra "Nenhuma pessoa encontrada."; escolher envia o id e fecha a lista, com o foco
   de volta no gatilho; opção vazia "Sem responsável" envia `""`.
10. Teclado (`SelectField`): foco no gatilho, `{ArrowDown}` abre, `{ArrowDown}{Enter}` escolhe.

- [ ] Testes (falham) → implementação → testes (passam) → commits `test:` e `feat:`.

### Tarefa 4: helpers de teste e formulários de projetos, equipes e usuários

- [ ] `e2e/helpers.ts`: helper novo e migração dos usos.

```ts
/** Abre um SelectField/PersonField e escolhe a opção pelo nome (texto ou RegExp). */
export async function chooseOption(
  page: Page,
  field: Locator,
  option: string | RegExp,
) {
  await field.click();
  await page.getByRole("option", { name: option }).click();
}
```

  `createViaMaster` (Papel: `ROLE_LABELS[role]`), `createTeamViaMaster` (Pessoa:
  `personOption(member.matricula)`), `createProjectViaUi` (Espaço: `spaceName`), `shareWithPerson` (alvo
  `#compartilhar-alvo` por `personOption`, nível `#compartilhar-nivel` por `PERMISSION_LEVEL_LABELS[level]`),
  `createTaskViaUi` (Responsável: `task.assignee`), `auth-flow.spec.ts:51` ("Integrante"),
  `projects.spec.ts:46` (`${team} · 1 integrante`), `tasks.spec.ts:16` (Status). `personOption` passa a
  casar o nome acessível da opção (mesmo texto).
- [ ] `manager-form.tsx`, `team-members.tsx` → `PersonField`; `project-form.tsx` e `user-form.tsx` →
  `SelectField` novo (sem mudança de chamada).
- [ ] `share-panel.tsx`:
  - alvo → `PersonField` (`emptyText` "Nenhuma equipe encontrada." quando `type === "team"`,
    `searchPlaceholder` "Buscar equipe");
  - nível do formulário → `SelectField id="compartilhar-nivel" label="Nível" name="level"` com
    `options={levelOptions(guest)}` (já tem `disabled`), `hint={guest ? GUEST_NOTE : undefined}`,
    `errors={errors?.level}` e o mesmo `key`;
  - tipo → `RadioGroup name="targetType" value={type} onValueChange` dentro do mesmo `fieldset`/`legend`,
    cada opção um `<label>` cartão (`has-data-[state=checked]:border-primary
    has-data-[state=checked]:bg-primary/10`) com `RadioGroupItem value disabled={count === 0}`, ícone e texto;
  - financeiro do formulário → `Checkbox name="finance" key defaultChecked disabled aria-invalid
    aria-describedby` dentro do `<label>`;
  - linha "Com acesso": nível → `SelectField id={levelId} label={`Nível de ${name}`}
    labelClassName="sr-only" value={row.level} disabled={pending} onChange className="w-auto"`; financeiro →
    `Checkbox checked onCheckedChange={(checked) => update(row, { finance: checked === true })}
    aria-label`.
- [ ] Testes unitários existentes desses componentes (`manager-form`, `project-form`, `share-panel`,
  `team-members`, `user-form`): trocar só a interação (`user.selectOptions(el, v)` → `chooseOption(user,
  rótulo, nome)`; `toHaveValue` do select → `submittedValue` ou o texto do gatilho; `user.click(checkbox)`
  continua). Nenhuma expectativa muda.
- [ ] Loop (`lint`, `typecheck`, `test`) e E2E de `projects.spec.ts` e `auth-flow.spec.ts`; commit `feat:`.

### Tarefa 5: telas de tarefas

- [ ] `task-form.tsx` (Responsável) e `quick-create.tsx` (se houver responsável) → `PersonField`; Tipo,
  Lista e Prioridade continuam `SelectField`.
- [ ] `task-people.tsx`: Status → `SelectField`; Novo responsável e Adicionar colaborador → `PersonField`
  (`searchPlaceholder` "Buscar por nome", porque o detalhe não mostra matrícula).
- [ ] `block-panel.tsx` (Quem resolve) → `PersonField`; `status-settings.tsx` (Cor, Categoria, Mover as
  tarefas para) → `SelectField`.
- [ ] `checklist.tsx`: `Checkbox id checked={item.done} disabled={!canToggle || pending}
  onCheckedChange={() => formRef.current?.requestSubmit()}`, com o mesmo `<label htmlFor>`.
- [ ] Testes unitários existentes (`tasks-form`, `tasks-workflow`, `tasks-block-archive`,
  `tasks-checklist`): só a interação, como na Tarefa 4.
- [ ] Loop e E2E de `tasks.spec.ts`; commit `feat:`.

### Tarefa 6: filtros por GET e varredura

- [ ] `projects-filters.tsx`, `users-filters.tsx`, `task-filters.tsx`: cada `<select>` vira `SelectField`
  com `options` (o "Todos/Todas" com `value: ""`) e `defaultValue`; cada checkbox vira `<label>` com
  `Checkbox id name value="1" defaultChecked`. Os formulários continuam Server Components com `method="get"`.
- [ ] Teste de varredura `tests/unit/native-controls-scan.test.ts`: percorre `src/**/*.tsx` e falha se
  achar `<select`, `type="checkbox"` ou `type="radio"` (lista os arquivos).

```ts
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : entry.name.endsWith(".tsx")
        ? [join(dir, entry.name)]
        : [],
  );

describe("controles de seleção do design system", () => {
  it("não usa select, checkbox nem radio nativos em src/", () => {
    const native = /<select\b|type="checkbox"|type="radio"/;
    const offenders = files("src").filter((file) =>
      native.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });
});
```

- [ ] Teste de varredura escrito antes (falha listando os filtros), depois a migração (passa). Commits.

### Tarefa 7: E2E, axe e conferência visual

- [ ] `a11y.spec.ts`: em uma tela auditada (Nova tarefa), abrir o `SelectField` de Prioridade e o
  `PersonField` de Responsável e rodar o axe com a lista aberta, nos dois temas.
- [ ] `npm run test:e2e` inteiro (com o `npm run dev` da pessoa fechado).
- [ ] Capturas (desktop e celular, claro e escuro): Nova tarefa com a lista aberta, filtros de tarefas,
  compartilhamento, checklist.
- [ ] Verificação completa: `(npm run lint && npm run typecheck && npm test && npm run build && npm run
  format:check) > /tmp/verif.log 2>&1`.

### Tarefa 8: revisão, push e roteiro para a pessoa

- [ ] Revisão única por subagente (`docs/agentes/revisor-conformidade.md` + "Foque em" do de qualidade),
  com a especificação e este plano. Correções em commits novos, com TDD; re-revisão até aprovar.
- [ ] `git push origin homologacao`; CI e Preview verdes; registrar em `docs/tarefas/03-tarefas.md`.
- [ ] Entregar o roteiro de testes manuais desta mudança e os da 03a que faltam.

---

## Cobertura da especificação

| Item | Tarefa |
|---|---|
| R1 base | 1 |
| R2 `SelectField` | 2, 3 |
| R3 `PersonField` | 2, 3, 4, 5 |
| R4 checkbox | 4, 5, 6 |
| R5 radio | 4 |
| R6 filtros | 6 |
| R7 acessibilidade | 1, 3, 7 |
| Critério 1 (varredura) | 6 |
| Critérios 2–4 | 3, 5 |
| Critérios 5–7 | 4–8 |

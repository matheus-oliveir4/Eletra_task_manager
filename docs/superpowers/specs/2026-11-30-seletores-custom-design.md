# Tarefa: seletores e caixas de seleção custom

Aprovado pela pessoa em 2026-11-30 (brainstorming). Trabalho intercalado na Tarefa 03, depois da Etapa 9 da
03a e antes da validação dela no Preview.

## Objetivo

Trocar todos os `<select>`, checkboxes e radios nativos por componentes do design system (shadcn/ui sobre
Radix), com a lista aberta desenhada com os tokens e os dois temas. Os seletores de pessoas ganham busca.

## Requisitos

- **R1. Base em `src/components/ui/`:** `select.tsx`, `checkbox.tsx`, `radio-group.tsx`, `popover.tsx` e
  `command.tsx` no estilo shadcn do projeto (`components.json`, estilo `radix-nova`), com os tokens de
  `globals.css`, foco visível e `motion-reduce` nas animações. Pacote novo: `cmdk` (1.1.1,
  `pacocoursey/cmdk`), dependência do `command` do shadcn.
- **R2. `SelectField` (`src/components/forms/select-field.tsx`)** mantém a API pública atual (`label`,
  `name`, `options`, `errors`, `hint`, `id`, `defaultValue`, `value`, `onChange`, `disabled`, `required`,
  `aria-describedby`, `className`) e passa a usar o Select do Radix:
  - o valor vai no envio por um `<input type="hidden" name>` controlado pelo componente;
  - aceita opção de valor vazio (o Radix não aceita `""` em item: o componente traduz internamente);
  - `onChange` recebe um objeto com `target.value`, para os usos atuais (`setSpaceId`, `setTargetId`,
    `setSelected`, troca de nível) não mudarem;
  - no evento `reset` do formulário volta ao `defaultValue` atual (como o nativo depois de uma action);
  - quando `defaultValue` muda depois de uma falha (`failure.values`), passa a mostrar o novo valor;
  - o gatilho recebe `id`, `aria-invalid`, `aria-describedby` e `aria-required`; o `<Label htmlFor>`
    continua apontando para ele.
- **R3. `PersonField` (novo, `src/components/forms/person-field.tsx`):** mesma forma do `SelectField`, com
  Popover + Command: campo de busca (nome ou matrícula, sem diferenciar acento e maiúsculas), aviso "Nenhuma
  pessoa encontrada", marca da pessoa escolhida e opção vazia ("Sem responsável", "Selecione") quando houver.
  Usado nos seletores de pessoa: gestor, alvo do compartilhamento (pessoa), integrante de equipe, responsável
  (formulário, criação rápida e painel), colaborador e quem resolve o bloqueio. O alvo "equipe" do
  compartilhamento usa o mesmo componente (lista de equipes com busca).
- **R4. Checkbox:** `Checkbox` do Radix nos filtros (projetos e tarefas), no compartilhamento e na
  checklist. Nos formulários, envia `name`/`value` só quando marcado (igual ao nativo). Na checklist,
  marcar envia na hora, como hoje, e fica desabilitado sem permissão ou durante o envio.
- **R5. RadioGroup** na escolha Pessoa/Equipe do compartilhamento, com o mesmo nome de grupo acessível
  ("Tipo").
- **R6. Filtros por GET** (`projects-filters`, `task-filters`, `users-filters`): o formulário continua GET,
  com o endereço compartilhável; só os campos viram componentes de cliente, no menor pedaço possível.
- **R7. Acessibilidade (WCAG 2.2 AA):** teclado completo (abrir com Enter/Espaço/setas, navegar, Esc fecha e
  devolve o foco, digitar para pular no Select), rótulo ligado, área de toque de pelo menos 24 px, contraste
  dos itens e da marca nos dois temas.

## Restrições

- Nenhuma mudança no servidor, nas actions nem na validação. Os valores enviados são os mesmos de hoje.
- Server Components continuam onde estão; `"use client"` só nos componentes novos e onde já existia.
- Sem cores soltas: só tokens.
- Testes existentes: muda só a forma de interagir com o campo (helper `chooseOption`), nunca o que é
  verificado.

## Critérios de aceite

1. Não sobra `<select>`, `type="checkbox"` nem `type="radio"` em `src/` (teste de varredura).
2. `SelectField`: escolher envia o valor; opção vazia envia `""`; `reset` volta ao inicial; `onChange` recebe
   `target.value`; erro e dica ligados ao gatilho. Testes unitários.
3. `PersonField`: busca por nome e por matrícula, aviso sem resultado, escolha envia o id. Testes unitários.
4. Checkbox: envia só marcado; checklist envia na hora e respeita desabilitado. Testes unitários.
5. Os testes unitários e E2E existentes passam com a nova forma de interagir.
6. Axe sem violações sérias nas telas auditadas, nos dois temas, e checagem de celular sem rolagem
   horizontal.
7. Loop completo verde (`lint`, `typecheck`, `test`, `build`, `format:check`), `npm run test:e2e` e CI verdes.

## Fora do escopo

Campos de data (`type="date"`, continuam nativos); menu do usuário (já é custom); seleção múltipla e
etiquetas (03b); qualquer mudança de regra de negócio.

## Riscos aceitos

- Os filtros não funcionam sem JavaScript (mostram o valor atual, mas não deixam trocar).
- `required` deixa de ter a checagem do navegador; o servidor já valida com Zod e devolve o erro no campo.
- No celular, abre o painel do design system em vez do seletor do sistema.

## Plano

1. Base `ui/` e `cmdk`; testes e implementação de `SelectField`, `PersonField`, `Checkbox` e `RadioGroup`.
2. Helper `chooseOption` de teste (unitário e E2E) e migração dos formulários de projetos, equipes e
   usuários.
3. Migração das telas de tarefas (formulário, criação rápida, painel, bloqueio, status, checklist).
4. Filtros por GET; teste de varredura sem controles nativos.
5. E2E, axe, conferência visual (desktop e celular, dois temas) e verificação completa.
6. Revisão única por subagente (conformidade e qualidade); correções; push; roteiro de testes manuais
   para a pessoa.

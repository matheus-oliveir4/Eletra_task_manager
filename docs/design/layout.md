# Layout das telas de trabalho — apoio

As **regras** de layout ficam no `AGENTS.md`, seção "Front-end e design" → "Layout das telas de trabalho"
(L1 a L9). Este arquivo não repete as regras: guarda o checklist de revisão visual, as referências e o registro de
exceções. Se algo aqui parecer contradizer o `AGENTS.md`, vale o `AGENTS.md`.

Origem: pedido da pessoa em 2026-12-01 (trazer a praticidade do ClickUp e reduzir a rolagem). Especificação da
implementação: `docs/superpowers/specs/2026-12-01-layout-produtividade-design.md`.

## Referências

- Protótipo navegável, capturas e diferenças intencionais: `docs/design/prototipos/` (leia o README da pasta).
- Tokens, cores e tipografia: `docs/design/README.md`.

## Checklist de revisão visual (telas de trabalho)

- [ ] A primeira tarefa aparece sem rolar em 1366×768 e em 390×844 (L1 a L4).
- [ ] Cabeçalho em uma linha; filtros recolhidos; chips para os ativos (L2, L3).
- [ ] Uma linha por tarefa nas duas densidades; primeira coluna fixa ao rolar na horizontal (L4).
- [ ] Painel abre e fecha sem perder a posição da lista; Esc devolve o foco; recarregar abre a página inteira (L5).
- [ ] Abas da tarefa pelo teclado; aba no endereço (L6).
- [ ] Quadro com "Mover para…" além de arrastar; recusa do servidor devolve o cartão (L7).
- [ ] Ctrl+K não dispara dentro de campos de texto (L8).
- [ ] Celular sem rolagem horizontal da página (L9).
- [ ] Claro e escuro; teclado completo; axe sem violações.
- [ ] Captura comparada com a correspondente em `docs/design/prototipos/capturas/`.

## Exceções registradas

Quando uma regra L ceder à acessibilidade ou a pessoa aprovar um desvio, registre aqui: data, regra, tela,
motivo e quem aprovou.

| Data | Regra | Tela | Exceção | Motivo | Quem aprovou |
|---|---|---|---|---|---|
| 2026-12-04 | L3 | Lista de tarefas, sem JavaScript | Os filtros do popover e o "Agrupar por" não são alcançáveis; a busca e os chips continuam por GET. | Consequência do `Popover` da própria L3. | Pessoa responsável |
| 2026-12-10 | L3 | Lista e quadro agrupados por status | Sem criação rápida no rodapé do grupo ou coluna; cria-se por "Nova tarefa". | A criação rápida não recebe status e a tarefa não cria action nova. | Pessoa responsável |
| 2026-12-25 | L3 | Página da sprint | Sem criação rápida no rodapé do grupo; tarefas entram na sprint pelo Backlog ou pelo campo Sprint da tarefa. | A criação rápida não recebe sprint e a tarefa não cria action nova. | Pessoa responsável (validou no Preview em 2026-12-25) |
| 2026-12-25 | L5 | Página da sprint e página Encerrar | Clicar numa tarefa abre a página inteira, não o painel lateral. | A rota interceptada do painel só existe sob `/tarefas`; a sprint fica em outra rota. | Pessoa responsável (validou no Preview em 2026-12-25) |

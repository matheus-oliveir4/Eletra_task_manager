# Roteiro do implementador

O orquestrador copia o bloco abaixo, preenche os campos `{...}` e envia a um subagente novo. Na primeira
rodada usa o bloco inteiro; nas rodadas de correção envia ao **mesmo** subagente só a lista de correções e a
seção "Verificação e commit".

---

Você está implementando a **Tarefa {N}: {nome}** do Eletra Task Manager (Next.js App Router, React,
TypeScript strict, Tailwind + shadcn, Better Auth, Prisma, Zod, Vitest + Testing Library). Repositório na
branch `homologacao`. Textos de interface em português.

## Antes de começar

1. Leia `AGENTS.md`. Ele prevalece sobre este roteiro.
2. Leia a especificação: **somente as linhas {inicio}–{fim}** de `{arquivo do plano}` (seção
   "### Tarefa {N}"). Não leia o resto do plano.
3. Leia, em `docs/tarefas/00-fundacao.md`, a seção "Como retomar" (lições das revisões) e "Decisões durante a
   execução".
4. Se a ferramenta tiver skills de TDD e de design de interface (ex.: `superpowers:test-driven-development`,
   `frontend-design:frontend-design`), carregue-as.
5. Leia os arquivos existentes que a tarefa usa e os testes parecidos, para copiar o estilo:
   {lista de arquivos relevantes}
6. Confirme no código a assinatura real de cada função citada no plano. Se o plano divergir do código, siga o
   código e registre o desvio.

## Ajustes obrigatórios ao plano

{ajustes: regras do AGENTS.md que o plano omite, lições que se aplicam, decisões da pessoa}

## Testes (TDD: veja o teste falhar antes de implementar)

Além dos testes do plano, cubra o comportamento alterado conforme o `AGENTS.md`:
- regras e validações: testes unitários;
- Server Actions e Route Handlers: integração com entrada válida, entrada inválida e usuário sem permissão;
- tela que chama action ou rota: teste de contrato (o `FormData` enviado passa no schema Zod real da action);
- formulários: erro por campo com `aria-invalid`, foco no primeiro erro (ou na mensagem geral), valor digitado
  preservado após erro quando for formulário de edição;
- telas: `<h1>` consultado por `getByRole("heading", { level: 1 })`, estados de carregamento, vazio e erro.
{testes específicos da tarefa}

Nunca altere um teste só para ele passar. Se um teste parecer errado, explique no relatório.

## Regras

- Não faça push e não use `--amend`.
- Nunca leia nem exiba `.env.local` ou outro `.env` real.
- Não rode seed, não crie nem altere usuários no banco de desenvolvimento e não use a conta do master: a pessoa
  responsável já a ativou e confere a parte logada.
- Se mudar comportamento descrito no plano, atualize o bloco de código correspondente na seção da tarefa no
  plano (no mesmo commit).
- Dúvida real sobre requisito: pare e responda com status `NEEDS_CONTEXT` em vez de supor.

## Verificação e commit

1. `npm run format`.
2. Verificação **direcionada** ao que você mudou, com a saída gravada em arquivo para não encher o contexto.
   **Não rode a suíte inteira (`npm test`), o `npm run build` nem o E2E inteiro**: eles rodam uma vez só, no
   fechamento da etapa, pelo orquestrador (regra da pessoa, `AGENTS.md`, Parte 1, seção 2, item 6). Rode:
   - `npm run lint`, `npm run typecheck` e `npm run format:check`;
   - os testes unitários e de integração ligados aos arquivos alterados:
     `npx vitest run <arquivos de teste> > /tmp/verif.log 2>&1; echo "EXIT=$?"`, incluindo as varreduras que olham
     `src/` (`tests/unit/*-scan*.test.ts` e afins) quando você criou ou mudou arquivos em `src/`;
   - se a etapa muda tela, só os E2E daquela tela: `npx playwright test e2e/<arquivo>.spec.ts` (filtre com `-g`).

   Depois, `tail -40 /tmp/verif.log`. Se o código de saída não for 0, leia no log a mensagem completa de cada erro
   (`grep -n -E -B5 -A30 "erro|Error|FAIL" /tmp/verif.log` ou o trecho que importar). Corrija a causa, nunca o
   teste nem as regras do lint ou do type-check. Nas rodadas de correção, repita só os testes ligados à correção.
3. Conferência mínima da tela: `npm run dev` em segundo plano numa porta livre (ex.: `-p 3111`) e `curl` nas
   rotas da tarefa (códigos de status, redirecionamentos, `<h1>`, cabeçalhos). Encerre o servidor ao final.
4. Commit em Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`), com o rodapé de coautoria da sua
   ferramenta.

## Relatório

- **Status:** `DONE` | `DONE_WITH_CONCERNS` | `BLOCKED` | `NEEDS_CONTEXT`
- O que implementou e os desvios do plano, com o motivo
- Testes adicionados (vistos falhar antes?) e os arquivos de teste que rodou, com a contagem de cada um
- Resultado de cada comando e das conferências com `curl`
- Arquivos alterados e hash do commit
- Para telas: checklist do que a pessoa deve conferir no navegador (desktop, celular, temas claro e escuro)
- Preocupações

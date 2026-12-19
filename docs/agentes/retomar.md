# Retomar o trabalho e executar a próxima tarefa

Roteiro do **orquestrador** (a sessão principal do agente), independente de ferramenta. No Claude Code ele é
chamado por `/retomar`; no Codex ou em outra ferramenta, peça: "siga `docs/agentes/retomar.md`".

Siga na ordem, sem pular etapas. O `AGENTS.md` prevalece sobre este roteiro.

## 1. Contexto

1. Leia `AGENTS.md` inteiro (no Claude Code, se ele já veio carregado pelo `CLAUDE.md`, não leia de novo).
2. Leia o documento da tarefa longa em andamento em `docs/tarefas/` (hoje
   `docs/tarefas/06-sprints-backlog.md`, Tarefa 06a, com o contrato em
   `docs/superpowers/specs/2026-12-19-sprints-backlog-design.md` e o plano em
   `docs/superpowers/plans/2026-12-19-sprints-backlog.md`; **por pedido da pessoa, a 06a roda sem subagentes**,
   então ignore a seção 2 deste roteiro nela e siga "Como executar" do documento da tarefa; as Tarefas 04 e 05
   estão concluídas):
   tabela de tarefas, "Como retomar" (próximo passo, comando de push, lições das revisões), decisões e
   pendências. Das tarefas fechadas, leia só as seções de lições e decisões, não o arquivo inteiro:
   `docs/tarefas/02-projetos-e-acesso.md` ("Decisões" e "Lições e pendências") e `docs/tarefas/00-fundacao.md`
   ("Como retomar" e "Decisões durante a execução"); `docs/tarefas/01-homologacao.md` só se a tarefa tocar
   deploy, banco ou homologação. Os arquivos `*-historico.md` não são lidos ao retomar: consulte-os só quando
   precisar do detalhe de uma etapa antiga.
3. Confirme o estado real, sem presumir que nada mudou:
   - `git status --short --branch` e `git log --oneline -5`;
   - o último commit listado no documento deve ser o `HEAD` ou um ancestral dele;
   - árvore limpa: `git pull --ff-only origin homologacao` (com o helper de credencial do documento, se preciso);
   - alterações locais: não as descarte; mostre-as à pessoa e pergunte.
4. Localize a próxima tarefa com `grep -n "### Tarefa" docs/superpowers/plans/*.md` e anote o intervalo de
   linhas da seção dela (do título até o título da tarefa seguinte). Leia só essa seção. Se a tarefa tiver
   briefing próprio em `docs/tarefas/` (com Etapas e Critérios de aceite), ele é o contrato e substitui o plano.
5. Confira no código que as dependências citadas na seção existem (arquivos, funções, assinaturas). Anote
   ajustes obrigatórios que o plano não traz: regras do `AGENTS.md` que ele omite (validação Zod, testes de
   contrato, `<h1>`, estados de erro etc.) e lições das revisões que se aplicam.
6. Avise a pessoa em poucas linhas, em português: onde parou, qual é a próxima tarefa e o que ela entrega.

## 2. Execução com agentes

Uma tarefa por vez. Cada papel roda num **subagente novo, com contexto limpo**, e recebe o roteiro do
papel preenchido (não a conversa do orquestrador). Se a ferramenta não tiver subagentes, rode cada papel numa
sessão separada.

| Papel | Roteiro | Modelo e esforço |
|---|---|---|
| Implementador | `docs/agentes/implementador.md` | padrão, esforço médio; alto só para depurar falha que persiste |
| Revisor de conformidade | `docs/agentes/revisor-conformidade.md` | o mais capaz |
| Revisor de qualidade | `docs/agentes/revisor-qualidade.md` | o mais capaz |

**Nível de revisão.** Defina antes de começar e informe à pessoa:

- **Completa** (conformidade e depois qualidade, em subagentes separados): obrigatória quando o diff toca
  `src/`, `prisma/` (schema ou migrations), autenticação, autorização, dados de usuários ou interface.
- **Única** (um só revisor, o mais capaz): permitida quando o diff toca só documentação, configuração de CI ou
  de ferramentas e testes. O orquestrador envia ao revisor o roteiro de conformidade preenchido e acrescenta o
  bloco "Foque em" do roteiro de qualidade; o relatório traz as duas partes. Se a tarefa acabar tocando algo
  da lista da revisão completa, ela passa a ser completa.

**Economia de contexto (vale para todos os papéis):**

- Comandos com saída longa (testes, build, E2E, lint) gravam em um arquivo de log fora do repositório. Leia o
  resumo (as últimas ~40 linhas) e, se falhar, só o trecho de cada erro, por inteiro. Nunca despeje o log
  inteiro no contexto. Os exemplos com `/tmp` neste e nos outros roteiros são do Git Bash; no PowerShell, rode
  um comando por vez:
  `npx vitest run <arquivos> *> "$env:TEMP\test.log"; "EXIT=$LASTEXITCODE"; Get-Content "$env:TEMP\test.log" -Tail 40`.
- **Testes só do que mudou (regra da pessoa):** implementador e revisores rodam lint, typecheck, os testes ligados
  aos arquivos alterados, as varreduras de `src/` e só os E2E da tela afetada. O build roda uma vez por
  etapa, no fechamento (seção 3); a suíte inteira e o E2E inteiro, só no CI. Nunca mande um subagente rodar a
  suíte completa.
- Leia só a seção da tarefa no plano, pelo intervalo de linhas; o plano tem milhares de linhas.
- Código: localize com `grep -n` e leia o trecho que importa, pelo intervalo de linhas. Leia o arquivo inteiro
  quando for alterá-lo em vários pontos ou precisar entender o fluxo completo, mas não leia o mesmo arquivo
  inteiro de novo se ele não mudou desde a última leitura. Economizar leitura nunca justifica supor como o
  código funciona: na dúvida, leia.
- Uma tarefa por sessão. Ao fechar uma tarefa, a próxima começa numa sessão nova.

Fluxo:

1. **Implementador** recebe a tarefa e devolve status, commit e resultados. Se pedir contexto, responda e
   deixe-o seguir. Nunca rode dois implementadores ao mesmo tempo.
2. **Revisor de conformidade** compara o diff com a seção do plano e os ajustes obrigatórios.
   Pendências → volte ao **mesmo** implementador (mantém o contexto) → nova revisão até ✅.
3. **Revisor de qualidade** só depois do ✅ de conformidade (na revisão completa). Problemas → mesmo
   implementador → re-revisão (pelo mesmo revisor) até aprovar. Na revisão única, o passo 2 já cobre os dois.
4. **Antes de repassar uma correção**, confirme no código (do projeto ou das dependências em
   `node_modules`) as alegações do revisor que mudam comportamento. Revisores erram.
5. **Pare e pergunte à pessoa** se a correção mexer em autenticação, autorização, schema do banco ou dados de
   usuários (`AGENTS.md`, Parte 1, seção 5). Apresente as opções e recomende uma.
6. Itens menores: corrija os baratos na mesma rodada; os demais vão para as pendências do documento de estado
   com o motivo.
7. Correções sempre em **commit novo** (nunca `--amend`), com TDD.

## 3. Fechamento da tarefa (pelo orquestrador)

1. Rode você mesmo a verificação do fechamento, com a saída em arquivo, e leia o resumo e os erros:
   `(npm run lint && npm run typecheck && npm run build && npm run format:check) > /tmp/verif.log 2>&1; echo "EXIT=$?"`,
   mais os testes da implementação (unitários e integração do que mudou e, em mudança de tela, os E2E daquela
   tela, com nenhum `npm run dev` aberto na pasta). A suíte inteira e o E2E inteiro ficam com o CI.
   Teste que falhar só às vezes: rode de novo isolado, ache a causa (em geral corrida no teste) e corrija; não
   ignore.
2. Revise o diff final por cima (`git diff <base>..HEAD --stat` e os arquivos sensíveis).
3. Publique: `git push origin homologacao` e acompanhe o CI até ficar verde.
4. Atualize o documento de estado: linha da tabela (situação, contagem de testes, commits), "Próximo passo",
   lições novas das revisões, decisões e pendências. Quando uma entrega for validada pela pessoa, mova as
   entradas de "Estado" dela, sem alterar o texto, para `docs/tarefas/<NN>-<nome>-historico.md` e deixe no
   lugar um resumo com o que as próximas etapas reaproveitam (arquivos, funções, padrões, decisões, migrations
   aplicadas). Lições, decisões e pendências nunca vão para o histórico. Commit `docs:` e push.
5. Entregue à pessoa: o que mudou, o que a revisão encontrou de mais sério, a verificação feita, o que ela deve
   conferir no navegador (telas) e as pendências.
6. **Pare** e pergunte se deve seguir para a próxima tarefa.

Nunca leia nem exiba `.env.local` ou outros `.env` reais.

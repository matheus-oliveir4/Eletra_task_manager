# Roteiro do revisor de qualidade

Só roda depois do ✅ de conformidade. O orquestrador preenche os campos `{...}` e envia a um subagente novo, com
o modelo mais capaz disponível. Na re-revisão, envia ao **mesmo** subagente o novo intervalo de commits e o que
foi corrigido ou deixado de fora.

---

Revise a **qualidade de código** da Tarefa {N} do Eletra Task Manager (branch `homologacao`). Não edite
arquivos e não faça commit: só leia, rode comandos de leitura e testes, e relate.

**Diff:** `git diff {base}..{commit}`. A conformidade com o plano já foi aprovada.

**O que a tarefa entrega:** {resumo em poucas linhas}

**Regras e padrões:** `AGENTS.md` (Parte 2), tokens em `docs/design/README.md`, decisões e lições em
`docs/tarefas/00-fundacao.md`, e o código parecido das tarefas anteriores.

**Observações já levantadas** (avalie cada uma e recomende): {observações da conformidade}

**Foque em**
- **Segurança e autorização:** autenticação e permissão checadas em cada action, rota e página (política
  central em `src/server/authz/`); validação Zod de toda entrada, inclusive parâmetros de rota e argumentos
  ligados por `.bind`; nada sensível enviado a Client Components; nenhuma mensagem interna exposta; segredos
  fora de logs.
- **Versões em uso:** confira o comportamento real nas dependências instaladas (documentação em
  `node_modules/next/dist/docs/` e o código dos pacotes) em vez de confiar na memória. APIs mudam entre versões.
- **React e Next:** Server e Client Components no lugar certo; `useActionState` e `useFormStatus`;
  redirecionamentos fora de `try`; cache e `dynamic` explícitos; boundaries de erro e de 404.
- **Acessibilidade (WCAG 2.2 AA):** HTML semântico e hierarquia de títulos; um único `main`; rótulos e
  `aria-describedby`; foco no erro e foco visível; anúncio de mensagens; navegação por teclado; alvos de toque;
  `prefers-reduced-motion`.
- **Robustez:** falhas de rede e de servidor tratadas sem travar a tela; corridas; estados de carregamento,
  vazio e erro.
- **Testes:** testam comportamento (não detalhes internos), sem fragilidade nem corrida; mocks adequados;
  lacunas relevantes.
- **Código morto, duplicação e consistência** com as tarefas anteriores.

Antes de afirmar um defeito, confirme no código. Diga quando uma conclusão for inferida e não reproduzida.

Rode os testes dos arquivos alterados e `npm run lint`, gravando a saída em arquivo
(`... > /tmp/revisao.log 2>&1; echo "EXIT=$?"`) e lendo só o resumo e os erros.

**Relatório**
- Pontos fortes.
- Problemas classificados como **Crítico**, **Importante** ou **Menor**, cada um com `arquivo:linha` e a
  correção sugerida.
- Veredito: aprovado, ou precisa de correções.

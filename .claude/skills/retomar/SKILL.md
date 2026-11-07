---
name: retomar
description: Retoma o trabalho do Eletra Task Manager de onde a sessão anterior parou. Use no início de uma sessão nova quando a pessoa pedir para continuar, retomar ou seguir com a próxima tarefa.
---

# Retomar o trabalho

Siga na ordem, sem pular etapas.

1. **Regras.** Leia `AGENTS.md` inteiro. Ele prevalece sobre esta skill.
2. **Estado.** Leia o documento da tarefa longa em andamento em `docs/tarefas/` (hoje `docs/tarefas/00-fundacao.md`). Ele traz:
   - a tabela de tarefas com situação e commits;
   - a seção "Como retomar": fluxo, comando de push, próximo passo e lições das revisões;
   - as decisões tomadas durante a execução e as pendências.
3. **Confirme o estado real.** Não presuma que nada mudou:
   - rode `git status --short --branch` e `git log --oneline -5`;
   - confira se o último commit listado no documento é o `HEAD` ou um ancestral dele;
   - se a árvore estiver limpa, rode `git pull --ff-only origin homologacao` com o helper de credencial do documento;
   - se houver alterações locais, não as descarte: mostre-as à pessoa e pergunte.
4. **Próxima tarefa.** Localize a seção no plano com `grep -n "### Tarefa" docs/superpowers/plans/*.md` e leia só a seção da próxima tarefa.
5. **Avise a pessoa em poucas linhas** (em português): onde parou, qual é a próxima tarefa e o que ela entrega. Depois siga o fluxo do documento:
   - um implementador por tarefa, com o modelo sonnet, recebendo a seção do plano e as lições das revisões;
   - revisão de conformidade e de qualidade, com o modelo opus nas tarefas de segurança ou interface;
   - correções em commit novo;
   - verificação completa feita por você;
   - push em `homologacao`;
   - atualização do documento de estado.
6. **Ao concluir cada tarefa:** atualize a tabela e o "Próximo passo" no documento de estado, faça o commit `docs:` e publique.

Nunca leia nem exiba `.env.local` ou outros `.env` reais.

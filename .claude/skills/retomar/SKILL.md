---
name: retomar
description: Retoma o trabalho do Eletra Task Manager de onde a sessão anterior parou. Use no início de uma sessão nova quando a pessoa pedir para continuar, retomar ou seguir com a próxima tarefa.
---

# Retomar o trabalho

O roteiro completo fica em `docs/agentes/retomar.md`, compartilhado com outras ferramentas (Codex etc.).
Leia-o e siga-o na ordem, sem pular etapas. O `AGENTS.md` prevalece sobre ele.

No Claude Code:

- o `AGENTS.md` já está no contexto (o `CLAUDE.md` o importa): não o leia de novo no passo 1.1; leia só se
  ele não aparecer no contexto;
- **exceção:** se o documento da tarefa em andamento disser "sem subagentes" (hoje, a Tarefa 06a), execute a
  etapa na própria sessão, como ele manda, e não use a ferramenta de agentes;
- nas demais tarefas, delegue cada papel com a ferramenta de agentes (`Agent`), um subagente novo por papel, com
  o roteiro do papel em `docs/agentes/` preenchido no prompt;
- modelos: implementador `sonnet`; revisores `opus`;
- correções voltam ao mesmo subagente por `SendMessage`, para manter o contexto dele;
- se a skill `superpowers:subagent-driven-development` estiver instalada, ela complementa o roteiro, mas os
  roteiros do projeto prevalecem.

Nunca leia nem exiba `.env.local` ou outros `.env` reais.

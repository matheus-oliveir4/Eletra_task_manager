---
name: retomar_produtividade
description: Retoma a Tarefa 04 (layout de produtividade — lista, quadro, tarefa em painel e Ctrl+K) do Eletra Task Manager de onde a sessão anterior parou. Use quando a pessoa pedir para continuar ou retomar o layout de produtividade.
---

# Retomar o layout de produtividade (atalho da pasta acima do repositório)

Atalho para quando o editor está aberto na pasta **acima** do repositório (ex.: `C:\08_task_manages`). Nesse caso
as skills e o `CLAUDE.md` do repositório não carregam sozinhos. Cópia versionada em
`docs/agentes/atalhos/` do repositório; instalação no `README.md` de lá. Não copie regras para cá.

1. Ache o repositório: a subpasta desta pasta que contém `AGENTS.md` e `.claude/skills/retomar_produtividade/`
   (nesta organização, `Eletra_task_manager`). Todos os caminhos dos roteiros são relativos a ele, e os
   comandos (`git`, `npm`, `npx`) rodam nele, com a letra do drive maiúscula (o Vitest falha com `c:`).
2. Leia `.claude/skills/retomar_produtividade/SKILL.md` do repositório e siga-o: é a versão oficial. Leia
   também o `AGENTS.md`, que não vem carregado a partir desta pasta; ele prevalece.
3. Testes usam o Postgres local: se `127.0.0.1:5432` não responder, rode `~\.eletra\pg-start.ps1`.

Nunca leia nem exiba `.env.local` ou outros `.env` reais.

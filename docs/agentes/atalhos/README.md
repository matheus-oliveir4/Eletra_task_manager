# Atalhos das skills para a pasta acima do repositório

O Claude Code só carrega as skills e o `CLAUDE.md` da pasta aberta no editor. Se o VS Code estiver aberto na
pasta **acima** do repositório (ex.: `C:\08_task_manages`, que contém `Eletra_task_manager`), os comandos
`/retomar` e `/retomar_produtividade` não aparecem.

Duas saídas:

- **Preferida:** abrir o editor direto na pasta do repositório. Aí as skills de `.claude/skills/` e o
  `CLAUDE.md` (que importa o `AGENTS.md`) carregam sozinhos e estes atalhos não são necessários.
- **Atalho:** copiar as pastas daqui para `.claude/skills/` da pasta acima. Cada atalho só aponta para a versão
  oficial dentro do repositório; não repita regras neles.

  ```powershell
  # rodar na raiz do repositório
  $destino = Join-Path (Split-Path (Get-Location) -Parent) ".claude\skills"
  New-Item -ItemType Directory -Force $destino | Out-Null
  Copy-Item -Recurse -Force docs\agentes\atalhos\retomar, docs\agentes\atalhos\retomar_produtividade $destino
  ```

  Depois de um `git pull` que mude um atalho, copie de novo.

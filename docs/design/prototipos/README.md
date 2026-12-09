# Protótipos de referência

Material de referência para a tarefa de layout de produtividade
(`docs/superpowers/specs/2026-12-01-layout-produtividade-design.md`). **Não é código para copiar.** Mostra o
comportamento, a densidade e a disposição esperados; a implementação usa os componentes e tokens do projeto
(`src/components/ui/`, `src/app/globals.css`) e segue as regras L1 a L9 do `AGENTS.md` ("Layout das telas de
trabalho"). A coluna "Regra" abaixo aponta para elas.

## `sprint-lista-quadro.html`

Protótipo navegável num arquivo só (HTML, CSS e JavaScript sem build). Abra no navegador; os ícones (Lucide) e as
fontes vêm de CDN, então precisa de internet. Os dados são de exemplo e ficam só no `localStorage` do navegador
("Restaurar exemplo" volta ao início).

O que dá para testar nele:

| Marcador | Comportamento | Regra |
|---|---|---|
| 1 | Sprints na barra lateral filtram a lista e o quadro | L1 |
| 2 | Agrupar por sprint, status, responsável ou prioridade | L3 |
| 3 | Cabeçalho do grupo recolhível com quantidade e progresso | L4 |
| 4 | Primeira coluna fixa, uma linha por tarefa | L4 |
| 5 | Edição na célula (Fase 2 para campos; status e responsável já na Etapa 3+) | L4 |
| 6, 7 | Colunas de campos personalizados e "+" no cabeçalho (Fase 2) | — |
| 8 | Soma dos campos numéricos e criação rápida no rodapé do grupo | L3, L4 |
| 9 | Botão Filtro com popover e chips removíveis | L3 |
| 10 | Densidade confortável ou compacta | L4 |
| 11, 12 | Tarefa em painel lateral, com abas, anterior/próxima e Esc | L5, L6 |
| 13 | Paleta Ctrl+K com tarefas e ações | L8 |
| 14 | Barra lateral recolhível | L1 |
| 15 | Quadro Kanban: colunas pelo agrupamento, arrastar, criação na coluna | L7 |

Diferenças intencionais em relação ao que deve ser implementado:

- O protótipo usa `<select>` e caixas nativas para ser leve. No projeto, use `SelectField`, `PersonField`,
  `Checkbox` e os demais componentes do design system (o teste `native-controls-scan` recusa controles nativos).
- No protótipo o quadro arrasta entre qualquer agrupamento; no projeto, só entre status nesta tarefa (D-L3).
- O protótipo não tem "Mover para…" no cartão; no projeto ele é obrigatório como alternativa ao arrastar (L7).
- O painel do protótipo é um elemento da página; no projeto é um `Sheet` aberto por rota interceptada (L5).
- Os textos de anotação e os marcadores verdes numerados não fazem parte da interface.
- Na paleta Ctrl+K (R8), as ações são só "Nova tarefa", "Ver em lista" e "Ver em quadro" (sem linhas compactas nem
  recolher barra); há o grupo "Projetos"; cada tarefa mostra o nome do projeto, porque a busca atravessa projetos; e
  nada é listado antes de 2 caracteres.

## `capturas/`

Capturas do protótipo (1440×900 no desktop, 390×844 no celular), para comparar sem abrir o HTML:

| Arquivo | Tela |
|---|---|
| `01-lista.png`, `01-lista-escuro.png` | Lista agrupada por sprint, claro e escuro |
| `02-lista-painel-detalhes.png` | Lista com a tarefa aberta no painel, aba Detalhes |
| `03-painel-checklist.png` | Painel na aba Checklist |
| `04-filtro-e-chips.png` | Popover de filtro aberto e chips ativos |
| `05-quadro.png` | Quadro por status |
| `06-quadro-painel.png` | Quadro com a tarefa aberta no painel |
| `07-lista-compacta-barra-recolhida.png` | Densidade compacta e barra lateral recolhida |
| `08-ctrl-k.png` | Paleta Ctrl+K |
| `09-nova-coluna.png` | Diálogo de nova coluna (Fase 2) |
| `10-celular-lista.png`, `11-celular-quadro.png`, `12-celular-painel.png` | Celular |

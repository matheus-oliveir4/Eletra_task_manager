# Design system — Eletra Task Manager

## Origem das cores

A identidade vem do logo (`Logo_eletra-original.png`, neste diretório): o símbolo é um conjunto de três lâminas em azul (do azul-petróleo ao azul-claro) e o texto "eletra" é verde-limão. O azul vira a cor primária da interface; o verde-limão é cor de destaque da marca. Os neutros têm leve matiz azul (hue 230–245) para conviver com o logo.

Stack: Tailwind CSS 4 + shadcn/ui (base Radix, preset `nova`, estilo `radix-nova`). Os componentes ficam em `src/components/ui/`. Eles importam `cn` do pacote `cn` (publicado por shadcn, mesmo comportamento de clsx + tailwind-merge), como o CLI gera; `src/lib/utils.ts` o reexporta.

## Tokens de cor

Definidos em `src/app/globals.css` (variáveis CSS em `:root` e `.dark`, expostas ao Tailwind via `@theme inline`). Valores em OKLCH. Use sempre o token (`bg-primary`, `text-muted-foreground`), nunca hexadecimal solto.

| Token | Uso | Claro | Escuro |
| --- | --- | --- | --- |
| `background` / `foreground` | Fundo da página e texto | `0.99 0.004 230` / `0.22 0.03 240` | `0.18 0.025 245` / `0.95 0.01 230` |
| `card`, `popover` (+ `-foreground`) | Superfícies elevadas | `1 0 0` | `0.22 0.03 245` |
| `primary` / `primary-foreground` | Ação principal, links, foco de marca | `0.52 0.13 238` / `0.99 0.004 230` | `0.76 0.12 228` / `0.2 0.04 245` |
| `secondary` | Ações secundárias | `0.95 0.015 230` | `0.28 0.035 245` |
| `muted` / `muted-foreground` | Áreas e textos de apoio | `0.96 0.01 230` / `0.47 0.03 240` | `0.26 0.03 245` / `0.74 0.03 235` |
| `accent` | Hover e seleção | `0.94 0.03 225` | `0.3 0.05 240` |
| `destructive` | Erro e ações destrutivas | `0.48 0.21 27` | `0.84 0.15 25` |
| `border`, `input`, `ring` | Bordas decorativas, borda dos campos, foco | `0.9 0.015 230`, `0.64 0.02 230`, `0.6 0.13 232` | `0.32 0.03 245`, `0.52 0.035 245`, `0.7 0.12 230` |
| `brand-lime` / `brand-lime-foreground` | Destaque de marca | `0.8 0.17 124` / `0.27 0.06 125` | `0.84 0.17 124` / `0.24 0.05 125` |
| `success` | Concluído, sucesso | `0.49 0.13 150` | `0.74 0.14 150` |
| `warning` | Atenção | `0.8 0.15 80` | `0.82 0.14 80` |
| `info` | Informação | `0.49 0.13 238` | `0.76 0.12 228` |
| `sidebar*` | Navegação lateral | `0.97 0.012 230` | `0.2 0.028 245` |

Cada token acima tem o par `-foreground` correspondente no CSS.

Token derivado `row-highlight` (`bg-row-highlight`): `color-mix(in oklab, var(--muted) 50%, var(--card))`, nos dois temas. É a cor opaca de linha em hover ou expandida nas listas; as células fixas na rolagem horizontal usam o mesmo valor para não destoar do resto da linha (o `muted/50` translúcido deixaria ver o que rola por baixo).

Ajustes de luminosidade (L) para contraste AA ficam permitidos: se o teste de acessibilidade acusar contraste insuficiente, ajuste o L do token (nunca o componente) e registre a mudança aqui.

### Ajustes de contraste já feitos

- `destructive`: claro `0.55 → 0.48` (e chroma 0.21 mantido); escuro `0.68 0.19 → 0.84 0.15`. Os botões e selos destrutivos usam o texto `destructive` sobre `bg-destructive/10` a `/30`, o que exige mais contraste que o token puro.
- `success` e `info`: claro `0.52 → 0.49` (chroma e matiz mantidos). O selo de status (`StatusBadge`) usa o texto do token sobre `bg-<token>/10`; com `0.52`, o axe acusou contraste insuficiente nas configurações de status.
- Exceção aprovada pela pessoa (2026-11-26): o selo de status com a cor Primária usa texto `foreground` sobre `bg-primary/10` (borda `primary/30`), em vez de texto `primary`. Com o texto `primary`, o contraste no tema claro ficava em 4,50:1, no limite do AA; baixar o L do `primary` escureceria a cor da marca em botões e links.
- `input`: claro `0.88 → 0.64`; escuro `0.36 → 0.52` (matiz mantida). A borda de um campo é componente de interface e precisa de 3:1 (WCAG 1.4.11). `border` continua decorativo e não foi alterado.

Razões de contraste calculadas (OKLCH para sRGB com recorte de gama, luminância relativa WCAG, composição do alfa em sRGB):

| Par | Claro | Escuro |
| --- | --- | --- |
| `destructive` sobre `background` | 6.78 | 9.68 |
| `destructive` sobre `card` | 6.97 | 8.90 |
| Texto `destructive` em repouso (`/10` claro, `/20` escuro) sobre `background` | 5.61 | 6.61 |
| Texto `destructive` em repouso sobre `card` | 5.77 | 5.96 |
| Texto `destructive` no hover (`/20` claro, `/30` escuro) sobre `background` | 4.60 | 5.12 |
| Texto `destructive` no hover sobre `card` | 4.73 | 4.66 |
| Texto `success` sobre `success/10` em `background` / `card` | 4.97 / 5.11 | 7.36 / 6.64 |
| Texto `info` sobre `info/10` em `background` / `card` | 5.05 / 5.19 | 7.63 / 6.88 |
| Texto `primary` sobre `primary/10` em `background` / `card` (não usado no selo; ver exceção acima) | 4.50 / 4.62 | 7.63 / 6.88 |
| `input` sobre `background` | 3.25 | 3.43 |
| `input` sobre `card` | 3.35 | 3.15 |

O teste de acessibilidade da Tarefa 16 confirma o resultado no navegador.

## Regra do verde-limão

O verde-limão tem contraste insuficiente como texto sobre fundo claro. Nunca use `text-brand-lime` sobre fundo claro. Use-o como fundo, com o texto escuro do par: `bg-brand-lime text-brand-lime-foreground`.

## Regra do warning

O amarelo de `warning` também não funciona como texto sobre fundo claro. Use-o como fundo, com o texto escuro do par: `bg-warning text-warning-foreground`.

## Tipografia

- `font-display` e `font-heading` (Quicksand): títulos e marca; `font-heading` é o que os componentes shadcn usam nos títulos.
- `font-sans` (Inter): interface e texto corrido.
- `tabular-nums`: números alinhados em tabelas, datas e contadores.
- Fontes carregadas com `next/font/google` em `src/app/layout.tsx` (`display: swap`).

## Estados e acessibilidade

- Status sempre com ícone e texto, nunca só cor.
- Foco visível: `:focus-visible` com contorno de 2 px na cor `ring`.
- `prefers-reduced-motion: reduce` reduz animações e transições a quase zero.
- Link "Pular para o conteúdo" no início do `body` (alvo `#conteudo`, a ser definido em cada layout de página).
- Temas claro, escuro e sistema, por `next-themes` (classe `.dark` no `html`) e `ThemeToggle`.

## Logos

`public/brand/eletra-logo.png` (completo, 376×392) e `public/brand/eletra-mark.png` (símbolo, 225×214), gerados a partir do original por `scripts/brand/make-logo.mjs` (remove o fundo branco e corta o símbolo):

```bash
node scripts/brand/make-logo.mjs docs/design/Logo_eletra-original.png public/brand
```

Use os componentes `Logo` e `LogoMark` (`src/components/brand/logo.tsx`). Trocar pelo SVG oficial quando existir.

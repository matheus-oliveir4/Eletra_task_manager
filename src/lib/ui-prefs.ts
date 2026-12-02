/**
 * Preferências de interface guardadas em cookie (sem dado pessoal). O servidor lê no primeiro render
 * (`src/server/ui-prefs.ts`) e o navegador grava com `document.cookie`; valor ausente ou inválido cai no padrão.
 */
export const SIDEBAR_COOKIE = "eletra-barra";
export const SIDEBAR_STATES = ["aberta", "recolhida"] as const;
export type SidebarState = (typeof SIDEBAR_STATES)[number];

export const DENSITY_COOKIE = "eletra-densidade";
export const DENSITIES = ["confortavel", "compacta"] as const;
export type Density = (typeof DENSITIES)[number];

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

function oneOf<T extends string>(
  allowed: readonly T[],
  fallback: T,
  value: string | undefined,
): T {
  return allowed.find((item) => item === value) ?? fallback;
}

export function parseSidebarState(value: string | undefined): SidebarState {
  return oneOf(SIDEBAR_STATES, "aberta", value);
}

export function parseDensity(value: string | undefined): Density {
  return oneOf(DENSITIES, "confortavel", value);
}

type PrefValues = {
  [SIDEBAR_COOKIE]: SidebarState;
  [DENSITY_COOKIE]: Density;
};

/** Texto para `document.cookie`: só valores fixos da lista, válido no site inteiro por um ano. */
export function prefCookie<N extends keyof PrefValues>(
  name: N,
  value: PrefValues[N],
): string {
  return `${name}=${value}; path=/; max-age=${ONE_YEAR_SECONDS}; SameSite=Lax`;
}

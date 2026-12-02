import "server-only";
import { cookies } from "next/headers";
import {
  DENSITY_COOKIE,
  parseDensity,
  parseSidebarState,
  SIDEBAR_COOKIE,
  type Density,
  type SidebarState,
} from "@/lib/ui-prefs";

export type UiPrefs = { barra: SidebarState; densidade: Density };

/** Lê as preferências de interface do pedido, para o primeiro render sair no estado certo. */
export async function getUiPrefs(): Promise<UiPrefs> {
  const store = await cookies();
  return {
    barra: parseSidebarState(store.get(SIDEBAR_COOKIE)?.value),
    densidade: parseDensity(store.get(DENSITY_COOKIE)?.value),
  };
}

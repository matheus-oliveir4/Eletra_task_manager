import { searchSchema } from "@/lib/validation/search";
import { getCurrentUser } from "@/server/auth/session";
import { globalSearch } from "@/server/search";

// Depende da sessão e da permissão de cada pessoa: nunca sai de cache.
export const dynamic = "force-dynamic";

function reply(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return reply({ error: "Não autenticado." }, 401);
  const parsed = searchSchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) return reply({ error: "Busca inválida." }, 400);
  return reply(await globalSearch(user, parsed.data));
}

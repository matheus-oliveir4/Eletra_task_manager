import { toNextJsHandler } from "better-auth/next-js";
import { isAllowedAuthPath } from "@/server/auth/allowed-paths";
import { auth } from "@/server/auth/auth";

const handlers = toNextJsHandler(auth);

function guarded(handler: (request: Request) => Promise<Response>) {
  return (request: Request): Promise<Response> => {
    if (!isAllowedAuthPath(new URL(request.url).pathname)) {
      return Promise.resolve(new Response("Not Found", { status: 404 }));
    }
    return handler(request);
  };
}

export const GET = guarded(handlers.GET);
export const POST = guarded(handlers.POST);

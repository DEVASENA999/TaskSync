import "./lib/error-capture";

import {
  consumeLastCapturedError,
  formatErrorForLog,
  type CapturedErrorContext,
} from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

function requestContext(request: Request): CapturedErrorContext {
  let url: string | undefined;
  let route: string | undefined;
  try {
    const parsed = new URL(request.url);
    url = parsed.pathname + parsed.search;
    route = parsed.pathname;
  } catch {
    url = request.url;
  }
  return {
    url,
    route,
    method: request.method,
    userAgent: request.headers.get("user-agent") ?? undefined,
  };
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(
  response: Response,
  ctx: CapturedErrorContext,
): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  const captured = consumeLastCapturedError();
  const err = captured?.error ?? new Error(`h3 swallowed SSR error: ${body}`);
  console.error(formatErrorForLog(err, captured?.context ?? ctx, "SSR error (h3-swallowed)"));

  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const reqCtx = requestContext(request);
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response, reqCtx);
    } catch (error) {
      console.error(formatErrorForLog(error, reqCtx, "SSR error (thrown)"));
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};

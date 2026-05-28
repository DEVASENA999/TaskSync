// Captures the original Error out-of-band so server.ts can recover the stack
// when h3 has already swallowed the throw into a generic 500 Response.

export type CapturedErrorContext = {
  url?: string;
  method?: string;
  route?: string;
  userAgent?: string;
};

type CapturedError = {
  error: unknown;
  at: number;
  context?: CapturedErrorContext;
};

let lastCapturedError: CapturedError | undefined;
const TTL_MS = 5_000;

function record(error: unknown, context?: CapturedErrorContext) {
  lastCapturedError = { error, at: Date.now(), context };
}

if (typeof globalThis.addEventListener === "function") {
  globalThis.addEventListener("error", (event) => record((event as ErrorEvent).error ?? event));
  globalThis.addEventListener("unhandledrejection", (event) =>
    record((event as PromiseRejectionEvent).reason),
  );
}

export function recordError(error: unknown, context?: CapturedErrorContext) {
  record(error, context);
}

export function consumeLastCapturedError(): CapturedError | undefined {
  if (!lastCapturedError) return undefined;
  if (Date.now() - lastCapturedError.at > TTL_MS) {
    lastCapturedError = undefined;
    return undefined;
  }
  const captured = lastCapturedError;
  lastCapturedError = undefined;
  return captured;
}

/**
 * Format an error + request context into a multi-line log string with full
 * stack trace. Designed to be passed to console.error so the worker log
 * pipeline preserves the stack frames.
 */
export function formatErrorForLog(
  error: unknown,
  context?: CapturedErrorContext,
  label = "SSR error",
): string {
  const lines: string[] = [`[${label}]`];
  if (context?.method || context?.url) {
    lines.push(`  request: ${context.method ?? "?"} ${context.url ?? "?"}`);
  }
  if (context?.route) lines.push(`  route:   ${context.route}`);
  if (context?.userAgent) lines.push(`  ua:      ${context.userAgent}`);

  if (error instanceof Error) {
    lines.push(`  name:    ${error.name}`);
    lines.push(`  message: ${error.message}`);
    if (error.stack) lines.push(error.stack);
    const cause = (error as { cause?: unknown }).cause;
    if (cause) lines.push(`  cause:   ${cause instanceof Error ? cause.stack ?? cause.message : String(cause)}`);
  } else {
    lines.push(`  value:   ${typeof error === "object" ? JSON.stringify(error) : String(error)}`);
  }
  return lines.join("\n");
}

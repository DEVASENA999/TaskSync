import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  const [autoRetryIn, setAutoRetryIn] = useState<number | null>(3);
  const [attempt, setAttempt] = useState(1);
  const MAX_AUTO = 3;

  const doRetry = () => {
    router.invalidate();
    reset();
  };

  useEffect(() => {
    if (autoRetryIn === null) return;
    if (autoRetryIn <= 0) {
      if (attempt < MAX_AUTO) {
        setAttempt((a: number) => a + 1);
        setAutoRetryIn(Math.pow(2, attempt) * 3);
        doRetry();
      } else {
        setAutoRetryIn(null);
      }
      return;
    }
    const t = setTimeout(() => setAutoRetryIn((s: number | null) => (s ?? 0) - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRetryIn, attempt]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-8 shadow-sm">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <span className="text-xl font-semibold" aria-hidden>!</span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {error.message || "We hit an unexpected error loading this page."}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            onClick={() => {
              setAutoRetryIn(null);
              doRetry();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
          {autoRetryIn !== null && (
            <button
              onClick={() => setAutoRetryIn(null)}
              className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent"
            >
              Stop auto-retry
            </button>
          )}
        </div>
        <p className="mt-4 min-h-[1.25rem] text-xs text-muted-foreground" aria-live="polite">
          {autoRetryIn !== null
            ? `Retrying automatically in ${autoRetryIn}s… (attempt ${attempt} of ${MAX_AUTO})`
            : attempt >= MAX_AUTO
              ? `Auto-retry stopped after ${MAX_AUTO} attempts.`
              : ""}
        </p>
        {error.stack && (
          <details className="mt-4 text-xs text-muted-foreground">
            <summary className="cursor-pointer">Technical details</summary>
            <pre className="mt-2 max-h-44 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-muted p-3">
              {error.stack}
            </pre>
          </details>
        )}
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "TaskSync — Realtime team collaboration" },
      { name: "description", content: "TaskSync is a realtime collaboration and Kanban platform for modern teams." },
      { property: "og:title", content: "TaskSync — Realtime team collaboration" },
      { name: "twitter:title", content: "TaskSync — Realtime team collaboration" },
      { property: "og:description", content: "TaskSync is a realtime collaboration and Kanban platform for modern teams." },
      { name: "twitter:description", content: "TaskSync is a realtime collaboration and Kanban platform for modern teams." },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/946dd1b6-2eb8-4c68-bee9-eb909bea4c0f" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/946dd1b6-2eb8-4c68-bee9-eb909bea4c0f" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body suppressHydrationWarning>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function AuthListener() {
  const router = useRouter();
  const queryClient = useQueryClient();
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      router.invalidate();
      queryClient.invalidateQueries();
    });
    return () => subscription.unsubscribe();
  }, [router, queryClient]);
  return null;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthListener />
        <Outlet />
        <Toaster richColors position="top-right" />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

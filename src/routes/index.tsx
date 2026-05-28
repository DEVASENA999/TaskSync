import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ArrowRight, CheckSquare, Users, Zap, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    if (typeof window === "undefined") return;
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/app" });
  },
  head: () => ({
    meta: [
      { title: "TaskSync — Realtime team collaboration" },
      { name: "description", content: "Plan projects, run Kanban boards, and collaborate in realtime with your team." },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/60 backdrop-blur sticky top-0 z-10 bg-background/80">
        <div className="container mx-auto flex h-14 items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <div className="size-7 rounded-md bg-primary grid place-items-center text-primary-foreground">
              <CheckSquare className="size-4" />
            </div>
            TaskSync
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm"><Link to="/login">Sign in</Link></Button>
            <Button asChild size="sm"><Link to="/signup">Get started</Link></Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4">
        <section className="py-24 md:py-32 text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 text-xs font-medium rounded-full border border-border bg-secondary/50 px-3 py-1 mb-6 text-muted-foreground">
            <Zap className="size-3" /> Realtime collaboration, built in
          </div>
          <h1 className="text-5xl md:text-6xl font-bold tracking-tight">
            Plan, track, and ship work — <span className="text-primary">together.</span>
          </h1>
          <p className="mt-6 text-lg text-muted-foreground">
            TaskSync gives your team a beautiful Kanban board with realtime updates, presence indicators, and zero setup.
          </p>
          <div className="mt-8 flex items-center justify-center gap-3">
            <Button asChild size="lg">
              <Link to="/signup">Start free <ArrowRight className="ml-2 size-4" /></Link>
            </Button>
            <Button asChild size="lg" variant="outline"><Link to="/login">Sign in</Link></Button>
          </div>
        </section>

        <section className="grid md:grid-cols-3 gap-4 pb-24">
          {[
            { icon: Layers, title: "Kanban boards", desc: "Drag-and-drop tasks across customizable columns." },
            { icon: Zap, title: "Realtime sync", desc: "See teammates' changes the instant they happen." },
            { icon: Users, title: "Workspaces & roles", desc: "Organize teams with owner / admin / member roles." },
          ].map((f) => (
            <div key={f.title} className="rounded-xl border border-border bg-card p-6">
              <f.icon className="size-5 text-primary mb-3" />
              <h3 className="font-semibold">{f.title}</h3>
              <p className="text-sm text-muted-foreground mt-1">{f.desc}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}

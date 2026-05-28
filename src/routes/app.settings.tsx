import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ThemeToggle } from "@/components/theme-toggle";

export const Route = createFileRoute("/app/settings")({
  head: () => ({ meta: [{ title: "Settings — TaskSync" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const [email, setEmail] = useState("");
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? "")); }, []);
  return (
    <div className="p-8 max-w-2xl mx-auto">
      <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
      <div className="mt-8 space-y-6">
        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="font-semibold">Account</h2>
          <p className="text-sm text-muted-foreground mt-1">Signed in as <span className="text-foreground">{email}</span></p>
        </section>
        <section className="rounded-xl border border-border bg-card p-6 flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Appearance</h2>
            <p className="text-sm text-muted-foreground mt-1">Toggle light or dark mode.</p>
          </div>
          <ThemeToggle />
        </section>
      </div>
    </div>
  );
}

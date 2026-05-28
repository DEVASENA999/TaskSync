import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { FolderKanban, Sparkles } from "lucide-react";
import { listMyWorkspaces } from "@/lib/workspaces.functions";
import { listProjects } from "@/lib/projects.functions";

export const Route = createFileRoute("/app/")({
  head: () => ({ meta: [{ title: "Dashboard — TaskSync" }] }),
  component: Dashboard,
});

function Dashboard() {
  const listWs = useServerFn(listMyWorkspaces);
  const { data: workspaces = [] } = useQuery({
    queryKey: ["workspaces"],
    queryFn: () => listWs({ data: undefined as never }),
  });
  const [activeWs, setActiveWs] = useState<string | undefined>();
  useEffect(() => { if (!activeWs && workspaces.length > 0) setActiveWs(workspaces[0].id); }, [workspaces, activeWs]);

  const listProj = useServerFn(listProjects);
  const { data: projects = [] } = useQuery({
    queryKey: ["projects", activeWs],
    queryFn: () => listProj({ data: { workspaceId: activeWs! } }),
    enabled: !!activeWs,
  });

  const ws = workspaces.find((w) => w.id === activeWs);

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Sparkles className="size-4 text-primary" /> {ws?.name ?? "Loading…"}
      </div>
      <h1 className="text-3xl font-bold tracking-tight mt-2">Dashboard</h1>
      <p className="text-muted-foreground mt-1">Your projects at a glance.</p>

      <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wide mt-10 mb-3">Projects</h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {projects.map((p) => (
          <a
            key={p.id}
            href={`/app/projects/${p.id}`}
            className="group rounded-xl border border-border bg-card p-5 hover:border-primary/40 hover:shadow-sm transition-all"
          >
            <FolderKanban className="size-5 text-primary mb-3" />
            <div className="font-semibold group-hover:text-primary transition-colors">{p.name}</div>
            <p className="text-sm text-muted-foreground line-clamp-2 mt-1">{p.description || "No description"}</p>
          </a>
        ))}
        {projects.length === 0 && activeWs && (
          <div className="col-span-full rounded-xl border border-dashed border-border p-12 text-center text-muted-foreground">
            No projects yet. Create one from the sidebar.
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { createFileRoute, Outlet, redirect, useNavigate, Link, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckSquare, LayoutDashboard, FolderKanban, Settings, LogOut, Plus, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { listMyWorkspaces, createWorkspace, ensureDefaultWorkspace } from "@/lib/workspaces.functions";
import { listProjects, createProject } from "@/lib/projects.functions";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app")({
  beforeLoad: async () => {
    if (typeof window === "undefined") return;
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/login" });
  },
  component: AppLayout,
});

function AppLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const ensureFn = useServerFn(ensureDefaultWorkspace);
  const listWorkspacesFn = useServerFn(listMyWorkspaces);
  const [bootstrapped, setBootstrapped] = useState(false);

  useEffect(() => {
    ensureFn({ data: undefined as never }).then(() => {
      queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      setBootstrapped(true);
    }).catch(() => setBootstrapped(true));
  }, [ensureFn, queryClient]);

  const { data: workspaces = [] } = useQuery({
    queryKey: ["workspaces"],
    queryFn: () => listWorkspacesFn({ data: undefined as never }),
    enabled: bootstrapped,
  });

  const [activeWs, setActiveWs] = useState<string | undefined>();
  useEffect(() => {
    if (!activeWs && workspaces.length > 0) setActiveWs(workspaces[0].id);
  }, [workspaces, activeWs]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/" });
  };

  return (
    <div className="min-h-screen flex bg-background">
      <Sidebar workspaces={workspaces} activeWs={activeWs} setActiveWs={setActiveWs} />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-border flex items-center justify-end px-4 gap-2 bg-background/60 backdrop-blur sticky top-0 z-10">
          <ThemeToggle />
          <UserMenu onSignOut={handleSignOut} />
        </header>
        <main className="flex-1 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function Sidebar({ workspaces, activeWs, setActiveWs }: { workspaces: Array<{ id: string; name: string; role: string }>; activeWs: string | undefined; setActiveWs: (id: string) => void; }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const listProjectsFn = useServerFn(listProjects);
  const { data: projects = [] } = useQuery({
    queryKey: ["projects", activeWs],
    queryFn: () => listProjectsFn({ data: { workspaceId: activeWs! } }),
    enabled: !!activeWs,
  });

  return (
    <aside className="w-64 shrink-0 border-r border-sidebar-border bg-sidebar text-sidebar-foreground flex flex-col">
      <div className="h-14 flex items-center px-4 border-b border-sidebar-border">
        <Link to="/app" className="flex items-center gap-2 font-semibold">
          <div className="size-7 rounded-md bg-primary grid place-items-center text-primary-foreground">
            <CheckSquare className="size-4" />
          </div>
          TaskSync
        </Link>
      </div>

      <div className="p-3 border-b border-sidebar-border">
        <WorkspaceSwitcher workspaces={workspaces} activeWs={activeWs} setActiveWs={setActiveWs} />
      </div>

      <nav className="p-2 space-y-0.5">
        <SidebarItem href="/app" icon={LayoutDashboard} label="Dashboard" active={pathname === "/app"} />
        {activeWs && (
          <SidebarItem href={`/app/workspaces/${activeWs}`} icon={Users} label="Members" active={pathname.startsWith("/app/workspaces/")} />
        )}
      </nav>

      <div className="px-3 mt-4 flex items-center justify-between">
        <p className="text-xs uppercase tracking-wide text-muted-foreground font-medium">Projects</p>
        {activeWs && <NewProjectDialog workspaceId={activeWs} />}
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {projects.map((p) => (
          <SidebarItem key={p.id} href={`/app/projects/${p.id}`} icon={FolderKanban} label={p.name} active={pathname === `/app/projects/${p.id}`} />
        ))}
        {projects.length === 0 && <p className="text-xs text-muted-foreground px-2 py-3">No projects yet.</p>}
      </div>

      <div className="p-2 border-t border-sidebar-border">
        <SidebarItem href="/app/settings" icon={Settings} label="Settings" active={pathname === "/app/settings"} />
      </div>
    </aside>
  );
}

function SidebarItem({ href, icon: Icon, label, active }: { href: string; icon: React.ComponentType<{ className?: string }>; label: string; active: boolean }) {
  return (
    <a
      href={href}
      className={cn(
        "flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-colors",
        active ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : "hover:bg-sidebar-accent/60 text-sidebar-foreground/80",
      )}
    >
      <Icon className="size-4 shrink-0" />
      <span className="truncate">{label}</span>
    </a>
  );
}

function WorkspaceSwitcher({ workspaces, activeWs, setActiveWs }: { workspaces: Array<{ id: string; name: string; role: string }>; activeWs: string | undefined; setActiveWs: (id: string) => void; }) {
  const current = workspaces.find((w) => w.id === activeWs);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const createFn = useServerFn(createWorkspace);
  const queryClient = useQueryClient();

  const handleCreate = async () => {
    if (!name.trim()) return;
    try {
      const ws = await createFn({ data: { name: name.trim() } });
      toast.success("Workspace created");
      queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      setActiveWs(ws.id);
      setName(""); setOpen(false);
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="w-full flex items-center justify-between rounded-md border border-sidebar-border bg-sidebar-accent/40 px-2 py-1.5 text-sm hover:bg-sidebar-accent transition-colors">
          <div className="flex items-center gap-2 min-w-0">
            <div className="size-6 rounded bg-primary/15 text-primary grid place-items-center text-xs font-semibold">
              {current?.name.charAt(0).toUpperCase() ?? "?"}
            </div>
            <span className="truncate">{current?.name ?? "Select workspace"}</span>
          </div>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60" align="start">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        {workspaces.map((w) => (
          <DropdownMenuItem key={w.id} onSelect={() => setActiveWs(w.id)}>
            <div className="size-5 rounded bg-primary/15 text-primary grid place-items-center text-xs font-semibold mr-2">
              {w.name.charAt(0).toUpperCase()}
            </div>
            <span className="truncate">{w.name}</span>
            <span className="ml-auto text-xs text-muted-foreground">{w.role}</span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
              <Plus className="size-4 mr-2" /> New workspace
            </DropdownMenuItem>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create workspace</DialogTitle>
              <DialogDescription>A space for your team's projects.</DialogDescription>
            </DialogHeader>
            <div>
              <Label htmlFor="ws-name">Name</Label>
              <Input id="ws-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
            </div>
            <DialogFooter><Button onClick={handleCreate}>Create</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NewProjectDialog({ workspaceId }: { workspaceId: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const createFn = useServerFn(createProject);
  const queryClient = useQueryClient();

  const handleCreate = async () => {
    if (!name.trim()) return;
    try {
      const proj = await createFn({ data: { workspaceId, name: name.trim(), description: desc.trim() || undefined } });
      toast.success("Project created");
      queryClient.invalidateQueries({ queryKey: ["projects", workspaceId] });
      setName(""); setDesc(""); setOpen(false);
      window.location.href = `/app/projects/${proj.id}`;
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" className="size-6"><Plus className="size-4" /></Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>New project</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label htmlFor="proj-name">Name</Label><Input id="proj-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></div>
          <div><Label htmlFor="proj-desc">Description</Label><Textarea id="proj-desc" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} /></div>
        </div>
        <DialogFooter><Button onClick={handleCreate}>Create</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function UserMenu({ onSignOut }: { onSignOut: () => void }) {
  const [email, setEmail] = useState<string>("");
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? "")); }, []);
  const initial = email.charAt(0).toUpperCase();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full">
          <Avatar className="size-8"><AvatarFallback>{initial}</AvatarFallback></Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="truncate max-w-[200px]">{email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><a href="/app/settings"><Settings className="size-4 mr-2" />Settings</a></DropdownMenuItem>
        <DropdownMenuItem onSelect={onSignOut}><LogOut className="size-4 mr-2" />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

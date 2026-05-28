import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Mail, Users } from "lucide-react";
import { listMembers, inviteMember } from "@/lib/workspaces.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export const Route = createFileRoute("/app/workspaces/$workspaceId")({
  head: () => ({ meta: [{ title: "Members — TaskSync" }] }),
  component: WorkspacePage,
});

function WorkspacePage() {
  const { workspaceId } = Route.useParams();
  const listFn = useServerFn(listMembers);
  const inviteFn = useServerFn(inviteMember);
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");

  const { data: members = [] } = useQuery({
    queryKey: ["members", workspaceId],
    queryFn: () => listFn({ data: { workspaceId } }),
  });

  const handleInvite = async () => {
    if (!email.trim()) return;
    try {
      await inviteFn({ data: { workspaceId, email: email.trim(), role: "member" } });
      toast.success("Member added");
      setEmail("");
      queryClient.invalidateQueries({ queryKey: ["members", workspaceId] });
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Users className="size-4 text-primary" /> Workspace
      </div>
      <h1 className="text-3xl font-bold tracking-tight mt-2">Members</h1>

      <div className="mt-8 rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold mb-3">Add member by email</h2>
        <div className="flex gap-2">
          <Input type="email" placeholder="teammate@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button onClick={handleInvite}><Mail className="size-4 mr-2" /> Add</Button>
        </div>
        <p className="text-xs text-muted-foreground mt-2">The person must already have a TaskSync account.</p>
      </div>

      <div className="mt-6 rounded-xl border border-border bg-card divide-y divide-border">
        {members.map((m) => (
          <div key={m.user_id} className="flex items-center gap-3 p-4">
            <Avatar><AvatarFallback>{(m.display_name ?? m.email ?? "?").charAt(0).toUpperCase()}</AvatarFallback></Avatar>
            <div className="flex-1 min-w-0">
              <div className="font-medium truncate">{m.display_name ?? m.email}</div>
              <div className="text-sm text-muted-foreground truncate">{m.email}</div>
            </div>
            <Badge variant={m.role === "owner" ? "default" : "secondary"}>{m.role}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
}

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const listMyWorkspaces = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("workspace_members")
      .select("role, workspaces!inner(id, name, owner_id, created_at)")
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      role: row.role,
      ...(row.workspaces as { id: string; name: string; owner_id: string; created_at: string }),
    }));
  });

export const createWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ name: z.string().trim().min(1).max(60) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    // Use admin client: brand-new workspace has no admin/owner row yet, so
    // the members_insert_admin_or_owner policy would reject the seed insert.
    const { data: ws, error } = await supabaseAdmin
      .from("workspaces")
      .insert({ name: data.name, owner_id: userId })
      .select()
      .single();
    if (error) throw new Error(error.message);
    const { error: memErr } = await supabaseAdmin
      .from("workspace_members")
      .insert({ workspace_id: ws.id, user_id: userId, role: "owner" });
    if (memErr) throw new Error(memErr.message);
    return ws;
  });

export const ensureDefaultWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: existing } = await supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("user_id", userId)
      .limit(1);
    if (existing && existing.length > 0) return { workspace_id: existing[0].workspace_id };

    // Bootstrap uses admin client: userId is already validated via JWT claims
    // in requireSupabaseAuth. RLS chicken-and-egg: a brand-new user has no
    // workspace_members row yet, so policies scoped to is_workspace_member()
    // would reject the seed inserts.
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("display_name, email")
      .eq("id", userId)
      .single();
    const name = `${profile?.display_name ?? "My"}'s Workspace`;
    const { data: ws, error } = await supabaseAdmin
      .from("workspaces")
      .insert({ name, owner_id: userId })
      .select()
      .single();
    if (error) throw new Error(error.message);
    const { error: memberErr } = await supabaseAdmin
      .from("workspace_members")
      .insert({ workspace_id: ws.id, user_id: userId, role: "owner" });
    if (memberErr) throw new Error(memberErr.message);

    const { data: proj } = await supabaseAdmin
      .from("projects")
      .insert({ workspace_id: ws.id, name: "Welcome Project", description: "A sample project to get you started.", created_by: userId })
      .select()
      .single();
    if (proj) {
      const { data: statuses } = await supabaseAdmin
        .from("task_statuses")
        .select("id, name")
        .eq("project_id", proj.id);
      const todo = statuses?.find((s) => s.name === "To Do");
      const inprog = statuses?.find((s) => s.name === "In Progress");
      if (todo && inprog) {
        await supabaseAdmin.from("tasks").insert([
          { project_id: proj.id, status_id: todo.id, title: "Invite your team", priority: "high", position: 0, created_by: userId, assignee_id: userId },
          { project_id: proj.id, status_id: todo.id, title: "Create your first task", priority: "medium", position: 1, created_by: userId },
          { project_id: proj.id, status_id: inprog.id, title: "Try drag-and-drop between columns", priority: "low", position: 0, created_by: userId },
        ]);
      }
    }
    return { workspace_id: ws.id };
  });

export const listMembers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: members, error } = await supabase
      .from("workspace_members")
      .select("role, user_id")
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    const ids = (members ?? []).map((m) => m.user_id);
    const { data: profiles } = ids.length
      ? await supabase.from("profiles").select("id, display_name, email, avatar_url").in("id", ids)
      : { data: [] as { id: string; display_name: string | null; email: string | null; avatar_url: string | null }[] };
    const map = new Map((profiles ?? []).map((p) => [p.id, p]));
    return (members ?? []).map((m) => {
      const p = map.get(m.user_id);
      return {
        user_id: m.user_id,
        role: m.role,
        display_name: p?.display_name ?? null,
        email: p?.email ?? null,
        avatar_url: p?.avatar_url ?? null,
      };
    });
  });

export const inviteMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      workspaceId: z.string().uuid(),
      email: z.string().trim().email().max(255),
      role: z.enum(["admin", "member"]).default("member"),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    // Authorize FIRST to prevent email-enumeration: only owners/admins of the
    // target workspace can probe whether an email belongs to a registered user.
    const { data: membership } = await supabaseAdmin
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", data.workspaceId)
      .eq("user_id", userId)
      .in("role", ["owner", "admin"])
      .maybeSingle();
    if (!membership) throw new Error("Forbidden");

    const { data: profile, error: pErr } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("email", data.email)
      .maybeSingle();
    if (pErr) throw new Error(pErr.message);
    if (!profile) throw new Error("Unable to invite this user.");
    const { error } = await supabaseAdmin
      .from("workspace_members")
      .insert({ workspace_id: data.workspaceId, user_id: profile.id, role: data.role });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

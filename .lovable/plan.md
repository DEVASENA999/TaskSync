
# TaskSync AI — MVP Plan

A modern collaboration platform with workspaces, projects, and a realtime Kanban board. Built on Lovable's stack (TanStack Start + Lovable Cloud / Supabase). UI: clean Linear/Notion-style with dark+light mode.

## Scope (MVP)

1. **Auth** — Email/password + Google sign-in. Protected routes via `_authenticated` layout.
2. **Workspaces & Members** — Create workspace, invite members by email, roles (owner / admin / member).
3. **Projects** — Create projects inside a workspace, list & open.
4. **Kanban Board** — Columns (To Do / In Progress / Done — customizable later), drag-and-drop tasks, task detail drawer with title, description, priority, due date, assignee.
5. **Realtime** — Live task moves/edits across users via Supabase Realtime (Postgres changes). Presence indicators (online members) via Realtime presence channels.
6. **UI shell** — Sidebar nav (workspace switcher, projects), top bar (search stub, user menu, theme toggle), dashboard landing with project cards and recent activity.

Out of scope for v1 (can follow up): comments, file attachments, notifications center, analytics charts, activity log page, full-text search.

## Tech mapping (vs. your original spec)

| You asked for | We build with |
|---|---|
| Express + JWT + RBAC | TanStack Start server functions + Supabase Auth + `user_roles` table + RLS |
| Socket.IO + Redis Pub/Sub | Supabase Realtime (Postgres changes + presence) |
| MongoDB/PostgreSQL | Supabase Postgres |
| Redux/Zustand | TanStack Query (server state) + minimal local state |
| Docker / AWS / GH Actions | Lovable hosting (one-click publish) |
| Swagger | Typed server fns (no separate API spec needed) |

Equivalent product, no parallel Node backend to maintain.

## Database schema

Tables (all in `public`, RLS enabled, grants to `authenticated`):

- `profiles` — `id` (FK auth.users), `display_name`, `avatar_url`. Trigger auto-creates on signup.
- `workspaces` — `id`, `name`, `slug`, `owner_id`, `created_at`.
- `workspace_members` — `workspace_id`, `user_id`, `role` (enum: owner/admin/member), unique pair.
- `projects` — `id`, `workspace_id`, `name`, `description`, `created_by`, `created_at`.
- `task_statuses` — `id`, `project_id`, `name`, `position` (seeded: To Do / In Progress / Done per project).
- `tasks` — `id`, `project_id`, `status_id`, `title`, `description`, `priority` (low/med/high/urgent), `due_date`, `assignee_id`, `position` (float for ordering), `created_by`, `created_at`, `updated_at`.

RBAC via `has_workspace_role(uuid, uuid, role)` security-definer function used in RLS policies. All tables enable Realtime publication.

## Routes

- `/login`, `/signup` — public
- `/_authenticated/` — gate (layout + child `beforeLoad` for session hydration)
  - `/` — dashboard (workspace overview, projects grid)
  - `/workspaces/$workspaceId` — workspace home + members
  - `/projects/$projectId` — Kanban board (drag-and-drop, realtime, presence avatars)
  - `/settings` — profile + theme

## Realtime behavior

- Subscribe to `tasks` table changes filtered by `project_id` → optimistic UI + cache invalidation via React Query.
- Presence channel per project shows live avatar stack of online members.
- Drag-and-drop writes new `status_id` + `position`; other clients see the move within ~200ms.

## UI direction

- Clean SaaS: neutral surfaces, single bold accent (indigo), subtle borders, generous spacing.
- Dark/light tokens in `src/styles.css` (oklch).
- shadcn primitives: sidebar, card, dialog, dropdown, badge, avatar, button.
- Kanban: `@dnd-kit` for drag-and-drop.
- Typography: Inter for body, tighter display weight for headings.

## Technical details

- Server fns in `src/lib/*.functions.ts` using `requireSupabaseAuth`; admin client only where strictly needed (e.g., invite flow).
- Realtime subscriptions wired in board component with cleanup; cache updates via `queryClient.setQueryData`.
- Google OAuth via Lovable broker + `configure_social_auth(["google"])`.
- One migration creating all tables, enum, trigger, RLS policies, grants, and enabling Realtime publication.

## Deliverables

- Migration with full schema + RLS + Realtime
- Auth pages + protected layout
- Sidebar shell with workspace switcher and theme toggle
- Dashboard, workspace, project pages
- Kanban board with drag-and-drop + realtime + presence
- Seed flow: first login auto-creates a personal workspace + sample project + columns

Once approved, I'll enable Lovable Cloud, run the migration, and build it in one pass.

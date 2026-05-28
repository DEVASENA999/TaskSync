-- 1) Restrict profiles SELECT: only self or shared-workspace members
DROP POLICY IF EXISTS profiles_select_authenticated ON public.profiles;

CREATE POLICY profiles_select_self_or_shared_workspace
ON public.profiles
FOR SELECT
TO authenticated
USING (
  id = auth.uid()
  OR EXISTS (
    SELECT 1
    FROM public.workspace_members wm_self
    JOIN public.workspace_members wm_other
      ON wm_self.workspace_id = wm_other.workspace_id
    WHERE wm_self.user_id = auth.uid()
      AND wm_other.user_id = public.profiles.id
  )
);

-- 2) Realtime authorization: gate by topic = 'project:<uuid>' and workspace membership
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "realtime_project_topic_select" ON realtime.messages;
CREATE POLICY "realtime_project_topic_select"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  (realtime.topic() LIKE 'project:%')
  AND EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id::text = substring(realtime.topic() FROM 9)
      AND public.is_workspace_member(p.workspace_id, auth.uid())
  )
);

DROP POLICY IF EXISTS "realtime_project_topic_insert" ON realtime.messages;
CREATE POLICY "realtime_project_topic_insert"
ON realtime.messages
FOR INSERT
TO authenticated
WITH CHECK (
  (realtime.topic() LIKE 'project:%')
  AND EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id::text = substring(realtime.topic() FROM 9)
      AND public.is_workspace_member(p.workspace_id, auth.uid())
  )
);

-- 3) Revoke direct EXECUTE on trigger-only SECURITY DEFINER functions
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.seed_project_statuses() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;

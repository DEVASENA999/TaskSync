DROP POLICY IF EXISTS members_insert_self_or_admin ON public.workspace_members;

CREATE POLICY members_insert_admin_or_owner
ON public.workspace_members
FOR INSERT
TO authenticated
WITH CHECK (
  public.has_workspace_role(workspace_id, auth.uid(), 'owner'::public.workspace_role)
  OR public.has_workspace_role(workspace_id, auth.uid(), 'admin'::public.workspace_role)
);

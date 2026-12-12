-- Close forged-share and forged-invite escalation.
-- "Sharers can manage shares" (FOR ALL, USING shared_by = auth.uid(), no WITH CHECK) let any signed-in user
-- insert a share of someone else's property to themselves; has_property_share() then granted SELECT/UPDATE on
-- the property and ALL on its units. "Inviters manage pending invites" (FOR ALL, USING invited_by = auth.uid()
-- OR is_broker_staff()) let any user self-invite to any property with intended_role 'owner' and claim it via
-- claim_my_pending_invites() (role upgrade), and let every broker read and edit every invite.
-- Only policies change; no rows are read or modified. Admin policies are unchanged.

CREATE OR REPLACE FUNCTION public.can_share_property(p_property_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p_property_id IS NOT NULL
    AND (public.owns_property(p_property_id) OR public.has_property_share(p_property_id, 'admin'));
$$;

REVOKE ALL ON FUNCTION public.can_share_property(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_share_property(uuid) TO authenticated;

-- property_shares
DROP POLICY IF EXISTS "Sharers can manage shares" ON public.property_shares;
DROP POLICY IF EXISTS property_shares_insert ON public.property_shares;
DROP POLICY IF EXISTS property_shares_update ON public.property_shares;
DROP POLICY IF EXISTS property_shares_delete ON public.property_shares;

CREATE POLICY property_shares_insert ON public.property_shares
  FOR INSERT TO authenticated
  WITH CHECK (
    shared_by = auth.uid()
    AND shared_with IS NOT NULL
    AND shared_with <> auth.uid()
    AND public.can_share_property(property_id)
  );

CREATE POLICY property_shares_update ON public.property_shares
  FOR UPDATE TO authenticated
  USING (public.can_share_property(property_id) AND shared_with <> auth.uid())
  WITH CHECK (public.can_share_property(property_id) AND shared_with IS NOT NULL AND shared_with <> auth.uid());

CREATE POLICY property_shares_delete ON public.property_shares
  FOR DELETE TO authenticated
  USING (public.can_share_property(property_id) OR shared_by = auth.uid() OR shared_with = auth.uid());

-- pending_invites
DROP POLICY IF EXISTS "Inviters manage pending invites" ON public.pending_invites;
DROP POLICY IF EXISTS pending_invites_select ON public.pending_invites;
DROP POLICY IF EXISTS pending_invites_insert ON public.pending_invites;
DROP POLICY IF EXISTS pending_invites_update ON public.pending_invites;
DROP POLICY IF EXISTS pending_invites_delete ON public.pending_invites;

CREATE POLICY pending_invites_select ON public.pending_invites
  FOR SELECT TO authenticated
  USING (invited_by = auth.uid() OR public.can_share_property(property_id));

-- Role-granting invites (intended_role other than buyer) only from broker staff; never to the inviter's own email.
CREATE POLICY pending_invites_insert ON public.pending_invites
  FOR INSERT TO authenticated
  WITH CHECK (
    invited_by = auth.uid()
    AND public.can_share_property(property_id)
    AND lower(email) <> lower(coalesce((SELECT pr.email FROM public.profiles pr WHERE pr.id = auth.uid()), ''))
    AND coalesce(intended_role::text, 'buyer') NOT IN ('admin', 'superadmin')
    AND (coalesce(intended_role::text, 'buyer') = 'buyer' OR public.is_broker_staff())
  );

CREATE POLICY pending_invites_update ON public.pending_invites
  FOR UPDATE TO authenticated
  USING (invited_by = auth.uid() OR public.can_share_property(property_id))
  WITH CHECK (
    public.can_share_property(property_id)
    AND lower(email) <> lower(coalesce((SELECT pr.email FROM public.profiles pr WHERE pr.id = auth.uid()), ''))
    AND coalesce(intended_role::text, 'buyer') NOT IN ('admin', 'superadmin')
    AND (coalesce(intended_role::text, 'buyer') = 'buyer' OR public.is_broker_staff())
  );

CREATE POLICY pending_invites_delete ON public.pending_invites
  FOR DELETE TO authenticated
  USING (invited_by = auth.uid() OR public.can_share_property(property_id));

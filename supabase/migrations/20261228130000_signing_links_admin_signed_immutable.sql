-- Admin JWTs: same signed-document rules as brokers — read all, mutate only unsigned rows.
-- Service role / Edge Functions are unchanged (complete-signing, generate-agreement-pdf).
DROP POLICY IF EXISTS "Admins full access signing links" ON public.signing_links;

CREATE POLICY "Admins read all signing links"
  ON public.signing_links
  FOR SELECT
  USING (public.is_admin());

CREATE POLICY "Admins insert signing links"
  ON public.signing_links
  FOR INSERT
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins update unsigned signing links"
  ON public.signing_links
  FOR UPDATE
  USING (public.is_admin() AND signed_at IS NULL)
  WITH CHECK (public.is_admin() AND signed_at IS NULL);

CREATE POLICY "Admins delete unsigned signing links"
  ON public.signing_links
  FOR DELETE
  USING (public.is_admin() AND signed_at IS NULL);
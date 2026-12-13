-- Signed brokerage agreements are immutable for broker JWT clients (service role / Edge Functions unchanged).
DROP POLICY IF EXISTS "Brokers can manage signing links" ON public.signing_links;

CREATE POLICY "Brokers can read own signing links"
  ON public.signing_links
  FOR SELECT
  USING (broker_id = auth.uid());

CREATE POLICY "Brokers can insert signing links"
  ON public.signing_links
  FOR INSERT
  WITH CHECK (broker_id = auth.uid());

CREATE POLICY "Brokers can update unsigned signing links"
  ON public.signing_links
  FOR UPDATE
  USING (broker_id = auth.uid() AND signed_at IS NULL)
  WITH CHECK (broker_id = auth.uid() AND signed_at IS NULL);

CREATE POLICY "Brokers can delete unsigned signing links"
  ON public.signing_links
  FOR DELETE
  USING (broker_id = auth.uid() AND signed_at IS NULL);
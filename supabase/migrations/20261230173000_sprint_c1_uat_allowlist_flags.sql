-- Sprint C1 UAT allowlist runtime flags (BRANCH ONLY — do not apply to production without owner approval).
-- Target when approved: ynpdtbgmbunntckqmcaf
--
-- support_reply_uat_recipient_allowlist — server-only; leave unset/empty until owner supplies test email.
-- support_reply_uat_max_sends — default budget of 1 successful provider accept during controlled UAT.
-- Edge also accepts SUPPORT_REPLY_UAT_ALLOWLIST env (never set from the browser).

INSERT INTO public.support_runtime_flags (key, value)
VALUES ('support_reply_uat_max_sends', '1')
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value,
    updated_at = now();

COMMENT ON TABLE public.support_runtime_flags IS
  'Runtime flags for support reply Edge (kill switch + UAT allowlist). service_role only.';

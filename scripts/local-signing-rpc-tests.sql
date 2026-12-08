-- LOCAL ONLY — signing RPC tests (run after draft signing SQL applied)
BEGIN;
INSERT INTO signing_links (id, token, broker_id, client_name, deal_type, status, expires_at, hidden_details, show_address_before_signing)
VALUES
  ('a1000003-0003-4000-8000-000000000503', 'sign-valid-001', 'b1000001-0001-4000-8000-000000000001', 'Signer', 'sale', 'pending', now() + interval '7 days', 'SECRET', false);

SELECT count(*) AS full_rpc_anon_blocked FROM get_signing_link_by_token('sign-valid-001');

SELECT token, status, (property_address IS NULL) AS addr_redacted,
  (SELECT count(*) FROM information_schema.columns WHERE table_name='signing_links') > 0 AS dummy
FROM get_signing_link_public_by_token('sign-valid-001') LIMIT 1;

INSERT INTO signing_links (id, token, broker_id, client_name, deal_type, status, expires_at)
VALUES ('a1000004-0004-4000-8000-000000000504', 'sign-expired-001', 'b1000001-0001-4000-8000-000000000001', 'Signer', 'sale', 'pending', now() - interval '1 day');

SELECT count(*) AS expired_public FROM get_signing_link_public_by_token('sign-expired-001');

UPDATE signing_links SET status = 'signed', signed_at = now() WHERE token = 'sign-valid-001';
SELECT public.complete_signing_by_token('sign-valid-001', 'A', '050', 'a@b.com', '{}'::jsonb) AS replay_ok;

ROLLBACK;
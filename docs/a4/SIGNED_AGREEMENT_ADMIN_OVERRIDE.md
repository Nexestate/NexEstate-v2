# Signed brokerage agreements — admin access scope

## Before `20261228130000_signing_links_admin_signed_immutable.sql`

Policy **`Admins full access signing links`** granted **`FOR ALL`** to `public.is_admin()`. An admin session could **UPDATE** any column on signed rows, including:

- `hidden_details` (contract clauses)
- `signature_data`, `signed_at`
- `pdf_url`, `client_name`, `price`, commission fields
- `token` (invalidating public signing URLs)

Broker JWTs were already restricted by `20261228120000_signing_links_signed_immutable.sql`; admins were not.

## After the migration

| Action | Admin JWT | Broker JWT | Service role (Edge) |
|--------|-----------|------------|---------------------|
| SELECT any row | yes | own rows only | yes |
| INSERT | yes | yes | yes |
| UPDATE when `signed_at IS NULL` | yes | yes | yes |
| UPDATE when `signed_at IS NOT NULL` | **no** | **no** | yes (signing/PDF pipelines) |
| DELETE signed rows | **no** | **no** | per ops |

**Product rule:** signed agreement **content**, signature evidence, PDF artifact, and signing timestamp are immutable via authenticated UI/API. Support must not silently rewrite contractual fields.

**Operational needs** (expiry, resend metadata, etc.) should use Edge Functions or explicit future RPCs — not blanket admin table updates.

## Existing signed documents

No backfill or content mutation. Policies apply only to new API attempts.
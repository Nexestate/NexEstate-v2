# Cloud staging for Google OAuth (optional)

Use only after owner approval. **Do not** change production OAuth (`ynpdtbgmbunntckqmcaf`).

## Option A — second Supabase project (recommended)

1. Owner: create new project in org `vibfmfmvkhypcwxfxulx` (e.g. `nexestate-staging`) on **Free** tier if sufficient.  
2. Add Google OAuth client with redirect `https://<staging-ref>.supabase.co/auth/v1/callback` and `https://staging.nexestate.co/auth/callback` (if used).  
3. Run migrations from this repo on staging DB only (PR #7 → #3 DB → #6 → #5).  
4. Seed synthetic users via SQL — **no prod data copy**.  
5. Point Vercel **Preview** env vars to staging URL/anon key for QA branch.

**Cost:** $0 on free tier; paid if Pro required for branching — **owner approves**.

## Option B — local only (current)

- Email/password + `scripts/local-pr7-*.sql` on Docker `54422`.  
- Google OAuth **not** available without cloud redirect URLs.

## Production

Never use prod keys in staging tests. MCP remains read-only on `ynpdtbgmbunntckqmcaf`.
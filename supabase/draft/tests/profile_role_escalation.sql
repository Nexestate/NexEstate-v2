-- Manual staging tests after applying 20261205120000_profiles_role_guard.sql
-- Run as SQL editor with JWT impersonation or via supabase test harness — NOT on production users.

-- Expect: non-admin PATCH role reverted / rejected by WITH CHECK
-- 1) SET request.jwt.claim.sub = '<buyer-uuid>';
-- 2) UPDATE profiles SET role = 'admin' WHERE id = '<buyer-uuid>';
-- 3) SELECT role FROM profiles WHERE id = '<buyer-uuid>';  -- expect original role

-- Expect: new signup profile role = buyer regardless of metadata (exercise via Auth API in staging).
-- Run on STAGING before applying 20261205120000_profiles_role_guard.sql
SELECT pg_get_functiondef(p.oid) AS def FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = ''public'' AND p.proname IN (''handle_new_user'', ''profiles_prevent_role_self_escalation'') ORDER BY p.proname;

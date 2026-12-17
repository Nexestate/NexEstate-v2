-- Sync fix: restore public.rls_auto_enable() after Sprint E accidentally injected
-- require_active_user() into this event-trigger function.
-- Target: ynpdtbgmbunntckqmcaf
--
-- Before (broken for DDL as postgres / Management API / migrations):
--   BEGIN PERFORM public.require_active_user();
--   ... CREATE TABLE auto-RLS loop ...
-- After (restored; matches pre-63000 behavior):
--   no auth.uid() gate — event triggers must run during migrations without a JWT.
--
-- Sprint E client RPC guards (admin_*, ban gates, profiles_prevent_role_self_escalation,
-- require_active_user itself) are intentionally unchanged by this migration.

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
RETURNS event_trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

COMMENT ON FUNCTION public.rls_auto_enable() IS
  'Event trigger helper: auto-ENABLE RLS on new public tables. Must NEVER call require_active_user — migrations run without JWT.';

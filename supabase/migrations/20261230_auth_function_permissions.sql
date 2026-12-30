-- Least-privilege EXECUTE grants for Supabase API-exposed SECURITY DEFINER functions.
-- Trigger functions are invoked by PostgreSQL triggers and need no direct API EXECUTE grant.
REVOKE EXECUTE ON FUNCTION public.create_appointment(uuid, uuid, date, time, time, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_appointment(uuid, uuid, date, time, time, text, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.reschedule_appointment(uuid, date, time, time) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reschedule_appointment(uuid, date, time, time) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.guard_appointment_update() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_profile_role() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Prevent public-schema object shadowing for the generic updated_at trigger.
ALTER FUNCTION public.set_updated_at() SET search_path = pg_catalog, public;

-- Luxe Dental Studio additive scheduling upgrade.
-- Intentionally not applied here: validate on a disposable Supabase/PostgreSQL instance first.
BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS buffer_before_minutes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS buffer_after_minutes integer NOT NULL DEFAULT 0;
DO $migration$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.services'::regclass AND conname='services_buffer_before_nonnegative') THEN
    ALTER TABLE public.services ADD CONSTRAINT services_buffer_before_nonnegative CHECK (buffer_before_minutes >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.services'::regclass AND conname='services_buffer_after_nonnegative') THEN
    ALTER TABLE public.services ADD CONSTRAINT services_buffer_after_nonnegative CHECK (buffer_after_minutes >= 0);
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS public.provider_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT provider_services_provider_service_key UNIQUE (provider_id, service_id)
);
INSERT INTO public.provider_services(provider_id,service_id)
SELECT p.id,s.id FROM public.providers p CROSS JOIN public.services s
WHERE p.is_active IS TRUE AND s.is_active IS TRUE
ON CONFLICT (provider_id,service_id) DO NOTHING;
ALTER TABLE public.provider_services ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS provider_services_public_read ON public.provider_services;
CREATE POLICY provider_services_public_read ON public.provider_services FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.providers p JOIN public.services s ON s.id=provider_services.service_id
                 WHERE p.id=provider_services.provider_id AND p.is_active AND s.is_active));
DROP POLICY IF EXISTS provider_services_admin_write ON public.provider_services;
CREATE POLICY provider_services_admin_insert ON public.provider_services FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY provider_services_admin_update ON public.provider_services FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY provider_services_admin_delete ON public.provider_services FOR DELETE TO authenticated USING (public.is_admin());
GRANT SELECT ON public.provider_services TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.provider_services TO authenticated;

ALTER TABLE public.clinic_settings
  ADD COLUMN IF NOT EXISTS hold_duration_minutes integer NOT NULL DEFAULT 10;
DO $migration$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.clinic_settings'::regclass AND conname='clinic_settings_hold_duration_range') THEN
    ALTER TABLE public.clinic_settings ADD CONSTRAINT clinic_settings_hold_duration_range CHECK (hold_duration_minutes BETWEEN 1 AND 30);
  END IF;
END
$migration$;

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS start_at timestamptz,
  ADD COLUMN IF NOT EXISTS end_at timestamptz,
  ADD COLUMN IF NOT EXISTS reserved_start_at timestamptz,
  ADD COLUMN IF NOT EXISTS reserved_end_at timestamptz,
  ADD COLUMN IF NOT EXISTS duration_minutes integer,
  ADD COLUMN IF NOT EXISTS buffer_before_minutes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS buffer_after_minutes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

-- Backfill legacy local date/time as clinic-local wall time; preserve every status and row.
UPDATE public.appointments a SET
  start_at=(a.appointment_date+a.start_time) AT TIME ZONE COALESCE((SELECT cs.timezone FROM public.clinic_settings cs LIMIT 1),'Asia/Kolkata'),
  end_at=(a.appointment_date+a.end_time) AT TIME ZONE COALESCE((SELECT cs.timezone FROM public.clinic_settings cs LIMIT 1),'Asia/Kolkata'),
  duration_minutes=GREATEST(1,CEIL(EXTRACT(EPOCH FROM (a.end_time-a.start_time))/60.0)::integer),
  buffer_before_minutes=COALESCE(s.buffer_before_minutes,0),
  buffer_after_minutes=COALESCE(s.buffer_after_minutes,0),
  reserved_start_at=((a.appointment_date+a.start_time) AT TIME ZONE COALESCE((SELECT cs.timezone FROM public.clinic_settings cs LIMIT 1),'Asia/Kolkata')) - make_interval(mins=>COALESCE(s.buffer_before_minutes,0)),
  reserved_end_at=((a.appointment_date+a.end_time) AT TIME ZONE COALESCE((SELECT cs.timezone FROM public.clinic_settings cs LIMIT 1),'Asia/Kolkata')) + make_interval(mins=>COALESCE(s.buffer_after_minutes,0))
FROM public.services s WHERE s.id=a.service_id AND (a.start_at IS NULL OR a.end_at IS NULL OR a.reserved_start_at IS NULL OR a.reserved_end_at IS NULL OR a.duration_minutes IS NULL);

DO $migration$
BEGIN
  IF EXISTS (SELECT 1 FROM public.appointments WHERE start_at IS NULL OR end_at IS NULL OR reserved_start_at IS NULL OR reserved_end_at IS NULL OR duration_minutes IS NULL) THEN
    RAISE EXCEPTION 'Scheduling migration stopped: appointment snapshot backfill incomplete; inspect appointment service references and repair without deleting rows.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.appointments WHERE status IN ('held','pending','confirmed') AND provider_id IS NULL) THEN
    RAISE EXCEPTION 'Scheduling migration stopped: active appointments have no provider; assign a valid provider before retrying.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.appointments a JOIN public.appointments b ON a.provider_id=b.provider_id AND a.id<b.id
             AND a.status IN ('held','pending','confirmed') AND b.status IN ('held','pending','confirmed')
             AND tstzrange(a.reserved_start_at,a.reserved_end_at,'[)') && tstzrange(b.reserved_start_at,b.reserved_end_at,'[)')) THEN
    RAISE EXCEPTION 'Scheduling migration stopped: existing active provider reservations overlap; resolve conflicts explicitly before retrying.';
  END IF;
END
$migration$;

ALTER TABLE public.appointments
  ALTER COLUMN start_at SET NOT NULL,
  ALTER COLUMN end_at SET NOT NULL,
  ALTER COLUMN reserved_start_at SET NOT NULL,
  ALTER COLUMN reserved_end_at SET NOT NULL,
  ALTER COLUMN duration_minutes SET NOT NULL;

ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_status_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_status_check CHECK (status IN ('held','pending','confirmed','rejected','cancelled','completed','expired'));
DO $migration$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.appointments'::regclass AND conname='appointments_active_provider_required') THEN
   ALTER TABLE public.appointments ADD CONSTRAINT appointments_active_provider_required CHECK (status NOT IN ('held','pending','confirmed') OR provider_id IS NOT NULL);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.appointments'::regclass AND conname='appointments_snapshot_interval_check') THEN
   ALTER TABLE public.appointments ADD CONSTRAINT appointments_snapshot_interval_check CHECK (start_at < end_at AND reserved_start_at <= start_at AND reserved_end_at >= end_at AND duration_minutes > 0 AND buffer_before_minutes >= 0 AND buffer_after_minutes >= 0);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.appointments'::regclass AND conname='appointments_held_expiry_required') THEN
   ALTER TABLE public.appointments ADD CONSTRAINT appointments_held_expiry_required CHECK (status <> 'held' OR expires_at IS NOT NULL);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.appointments'::regclass AND conname='appointments_provider_reservation_excl') THEN
   ALTER TABLE public.appointments ADD CONSTRAINT appointments_provider_reservation_excl EXCLUDE USING gist
     (provider_id WITH =, tstzrange(reserved_start_at,reserved_end_at,'[)') WITH &&)
     WHERE (status IN ('held','pending','confirmed'));
 END IF;
END
$migration$;
CREATE INDEX IF NOT EXISTS appointments_provider_status_date_idx ON public.appointments(provider_id,status,appointment_date);
CREATE INDEX IF NOT EXISTS appointments_service_id_idx ON public.appointments(service_id);
CREATE INDEX IF NOT EXISTS appointments_expiry_idx ON public.appointments(expires_at) WHERE status='held';
CREATE INDEX IF NOT EXISTS availability_rules_provider_id_idx ON public.availability_rules(provider_id);
CREATE INDEX IF NOT EXISTS blocked_times_provider_id_idx ON public.blocked_times(provider_id);

-- The live browser must not bypass validated RPCs.
DROP POLICY IF EXISTS appointments_insert_own ON public.appointments;
DROP POLICY IF EXISTS appointments_update_own ON public.appointments;
DROP POLICY IF EXISTS appointments_select_own ON public.appointments;
CREATE POLICY appointments_select_own ON public.appointments FOR SELECT TO authenticated
  USING (patient_id=(SELECT auth.uid()) OR (SELECT public.is_admin()));
REVOKE ALL ON public.appointments FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.appointments FROM authenticated;
GRANT SELECT ON public.appointments TO authenticated;

-- Keep admin writes but avoid an ALL policy that also overlaps the public SELECT policy.
DROP POLICY IF EXISTS availability_write_admin ON public.availability_rules;
CREATE POLICY availability_insert_admin ON public.availability_rules FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY availability_update_admin ON public.availability_rules FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY availability_delete_admin ON public.availability_rules FOR DELETE TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS blocked_write_admin ON public.blocked_times;
CREATE POLICY blocked_insert_admin ON public.blocked_times FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY blocked_update_admin ON public.blocked_times FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY blocked_delete_admin ON public.blocked_times FOR DELETE TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS settings_write_admin ON public.clinic_settings;
CREATE POLICY settings_insert_admin ON public.clinic_settings FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY settings_update_admin ON public.clinic_settings FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY settings_delete_admin ON public.clinic_settings FOR DELETE TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS providers_write_admin ON public.providers;
CREATE POLICY providers_insert_admin ON public.providers FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY providers_update_admin ON public.providers FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY providers_delete_admin ON public.providers FOR DELETE TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS services_write_admin ON public.services;
CREATE POLICY services_insert_admin ON public.services FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY services_update_admin ON public.services FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY services_delete_admin ON public.services FOR DELETE TO authenticated USING (public.is_admin());

-- A shared validator for local schedule, blocks, notice/window, and reservation conflicts.
CREATE OR REPLACE FUNCTION public._luxe_slot_valid(p_service uuid,p_provider uuid,p_day date,p_start time,p_end time,p_ignore uuid DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE tz text; cfg public.clinic_settings%ROWTYPE; svc public.services%ROWTYPE; rule public.availability_rules%ROWTYPE;
        local_start timestamp; local_end timestamp; reserved_local_start timestamp; reserved_local_end timestamp;
        rs timestamptz; re timestamptz; day_num integer;
BEGIN
 SELECT * INTO svc FROM public.services WHERE id=p_service AND is_active;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT * INTO cfg FROM public.clinic_settings LIMIT 1;
 tz:=COALESCE(cfg.timezone,'Asia/Kolkata');
 IF p_day < ((now() AT TIME ZONE tz)::date) OR p_day > ((now() AT TIME ZONE tz)::date + COALESCE(cfg.advance_booking_days,30)) THEN RETURN false; END IF;
 local_start:=p_day+p_start; local_end:=p_day+p_end;
 IF local_end <= local_start OR ((local_start AT TIME ZONE tz) < now()+make_interval(hours=>COALESCE(cfg.min_notice_hours,2)::double precision)) THEN RETURN false; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.providers p JOIN public.provider_services ps ON ps.provider_id=p.id
                WHERE p.id=p_provider AND p.is_active AND ps.service_id=p_service) THEN RETURN false; END IF;
 day_num:=EXTRACT(DOW FROM p_day)::integer;
 SELECT ar.* INTO rule FROM public.availability_rules ar WHERE ar.provider_id=p_provider AND ar.day_of_week=day_num LIMIT 1;
 IF NOT FOUND THEN SELECT ar.* INTO rule FROM public.availability_rules ar WHERE ar.provider_id IS NULL AND ar.day_of_week=day_num LIMIT 1; END IF;
 IF NOT FOUND OR COALESCE(rule.is_closed,false) THEN RETURN false; END IF;
 reserved_local_start:=local_start-make_interval(mins=>svc.buffer_before_minutes);
 reserved_local_end:=local_end+make_interval(mins=>svc.buffer_after_minutes);
 IF reserved_local_start::date<>p_day OR reserved_local_end::date<>p_day OR reserved_local_start::time<rule.start_time OR reserved_local_end::time>rule.end_time THEN RETURN false; END IF;
 IF rule.break_start IS NOT NULL AND rule.break_end IS NOT NULL AND reserved_local_start::time < rule.break_end AND reserved_local_end::time > rule.break_start THEN RETURN false; END IF;
 IF EXISTS (SELECT 1 FROM public.blocked_times b WHERE b.blocked_date=p_day AND (b.provider_id IS NULL OR b.provider_id=p_provider)
   AND (b.start_time IS NULL OR b.end_time IS NULL OR (reserved_local_start::time < b.end_time AND reserved_local_end::time > b.start_time))) THEN RETURN false; END IF;
 rs:=reserved_local_start AT TIME ZONE tz;
 re:=reserved_local_end AT TIME ZONE tz;
 IF EXISTS (SELECT 1 FROM public.appointments a WHERE a.provider_id=p_provider AND a.id IS DISTINCT FROM p_ignore
   AND a.status IN ('held','pending','confirmed') AND a.reserved_start_at < re AND a.reserved_end_at > rs
   AND (a.status<>'held' OR a.expires_at IS NULL OR a.expires_at>now())) THEN RETURN false; END IF;
 RETURN true;
END
$fn$;

CREATE OR REPLACE FUNCTION public.expire_appointment_holds() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE n integer;
BEGIN
 IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Administrator access required'; END IF;
 UPDATE public.appointments SET status='expired',updated_at=now() WHERE status='held' AND expires_at<=now();
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END
$fn$;

CREATE OR REPLACE FUNCTION public.get_available_slots(p_service_id uuid,p_appointment_date date,p_provider_id uuid DEFAULT NULL)
RETURNS TABLE(provider_id uuid,provider_name text,start_time time,end_time time,start_at timestamptz,end_at timestamptz,duration_minutes integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE svc public.services%ROWTYPE; tz text; cfg public.clinic_settings%ROWTYPE; p record; r public.availability_rules%ROWTYPE; t time; finish time;
BEGIN
 UPDATE public.appointments SET status='expired',updated_at=now() WHERE status='held' AND expires_at<=now();
 SELECT * INTO svc FROM public.services WHERE id=p_service_id AND is_active;
 IF NOT FOUND THEN RETURN; END IF;
 SELECT * INTO cfg FROM public.clinic_settings LIMIT 1; tz:=COALESCE(cfg.timezone,'Asia/Kolkata');
 FOR p IN SELECT pr.id,pr.full_name AS name FROM public.providers pr JOIN public.provider_services ps ON ps.provider_id=pr.id
   WHERE pr.is_active AND ps.service_id=p_service_id AND (p_provider_id IS NULL OR pr.id=p_provider_id) ORDER BY pr.full_name LOOP
   SELECT ar.* INTO r FROM public.availability_rules ar WHERE ar.provider_id=p.id AND ar.day_of_week=EXTRACT(DOW FROM p_appointment_date)::integer LIMIT 1;
   IF NOT FOUND THEN SELECT ar.* INTO r FROM public.availability_rules ar WHERE ar.provider_id IS NULL AND ar.day_of_week=EXTRACT(DOW FROM p_appointment_date)::integer LIMIT 1; END IF;
   IF NOT FOUND OR COALESCE(r.is_closed,false) THEN CONTINUE; END IF;
   t:=r.start_time;
   WHILE t < r.end_time LOOP
     finish:=t+make_interval(mins=>svc.duration_minutes);
     IF finish<=r.end_time AND public._luxe_slot_valid(p_service_id,p.id,p_appointment_date,t,finish,NULL) THEN
       provider_id:=p.id; provider_name:=p.name; start_time:=t; end_time:=finish;
       start_at:=(p_appointment_date+t) AT TIME ZONE tz; end_at:=(p_appointment_date+finish) AT TIME ZONE tz; duration_minutes:=svc.duration_minutes;
       RETURN NEXT;
     END IF;
     t:=t+interval '15 minutes';
   END LOOP;
 END LOOP;
END
$fn$;

CREATE OR REPLACE FUNCTION public.create_appointment_hold(p_service_id uuid,p_provider_id uuid,p_appointment_date date,p_start_time time,p_idempotency_key text DEFAULT NULL)
RETURNS public.appointments LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE uid uuid:=auth.uid(); svc public.services%ROWTYPE; cfg public.clinic_settings%ROWTYPE; tz text; e time; s timestamptz; en timestamptz; rs timestamptz; re timestamptz; ap public.appointments%ROWTYPE;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Authentication required'; END IF;
 IF p_idempotency_key IS NOT NULL THEN SELECT * INTO ap FROM public.appointments WHERE idempotency_key=p_idempotency_key AND patient_id=uid; IF FOUND THEN RETURN ap; END IF; END IF;
 UPDATE public.appointments SET status='expired',updated_at=now() WHERE status='held' AND expires_at<=now();
 SELECT * INTO svc FROM public.services WHERE id=p_service_id AND is_active; IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='Service is unavailable'; END IF;
 SELECT * INTO cfg FROM public.clinic_settings LIMIT 1; tz:=COALESCE(cfg.timezone,'Asia/Kolkata'); e:=p_start_time+make_interval(mins=>svc.duration_minutes);
 IF NOT public._luxe_slot_valid(p_service_id,p_provider_id,p_appointment_date,p_start_time,e,NULL) THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='Slot is unavailable; refresh available times'; END IF;
 s:=(p_appointment_date+p_start_time) AT TIME ZONE tz; en:=(p_appointment_date+e) AT TIME ZONE tz;
 rs:=s-make_interval(mins=>svc.buffer_before_minutes); re:=en+make_interval(mins=>svc.buffer_after_minutes);
 INSERT INTO public.appointments(patient_id,service_id,provider_id,appointment_date,start_time,end_time,status,price_snapshot,currency,idempotency_key,start_at,end_at,reserved_start_at,reserved_end_at,duration_minutes,buffer_before_minutes,buffer_after_minutes,expires_at)
 VALUES(uid,p_service_id,p_provider_id,p_appointment_date,p_start_time,e,'held',svc.price,svc.currency,p_idempotency_key,s,en,rs,re,svc.duration_minutes,svc.buffer_before_minutes,svc.buffer_after_minutes,now()+make_interval(mins=>COALESCE(cfg.hold_duration_minutes,10))) RETURNING * INTO ap;
 RETURN ap;
EXCEPTION WHEN exclusion_violation THEN RAISE EXCEPTION USING ERRCODE='23P01',MESSAGE='Slot was just reserved; choose another time';
END
$fn$;

CREATE OR REPLACE FUNCTION public.release_appointment_hold(p_appointment_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE n integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Authentication required'; END IF;
 UPDATE public.appointments SET status='cancelled',updated_at=now() WHERE id=p_appointment_id AND patient_id=auth.uid() AND status='held';
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n=1;
END
$fn$;

CREATE OR REPLACE FUNCTION public.create_appointment(p_service_id uuid,p_provider_id uuid,p_appointment_date date,p_start_time time,p_end_time time,p_notes text DEFAULT NULL,p_idempotency_key text DEFAULT NULL)
RETURNS public.appointments LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE uid uuid:=auth.uid(); svc public.services%ROWTYPE; cfg public.clinic_settings%ROWTYPE; tz text; e time; s timestamptz; en timestamptz; ap public.appointments%ROWTYPE; has_hold boolean:=false;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Authentication required'; END IF;
 IF p_idempotency_key IS NOT NULL THEN SELECT * INTO ap FROM public.appointments WHERE idempotency_key=p_idempotency_key AND patient_id=uid; IF FOUND THEN
   IF ap.status<>'held' THEN RETURN ap; END IF;
   has_hold:=true;
 END IF; END IF;
 SELECT * INTO svc FROM public.services WHERE id=p_service_id AND is_active; IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='Service is unavailable'; END IF;
 SELECT * INTO cfg FROM public.clinic_settings LIMIT 1; tz:=COALESCE(cfg.timezone,'Asia/Kolkata'); e:=p_start_time+make_interval(mins=>svc.duration_minutes);
 IF p_end_time IS NOT NULL AND p_end_time<>e THEN NULL; END IF; -- compatibility input only; DB duration is authoritative.
 IF NOT public._luxe_slot_valid(p_service_id,p_provider_id,p_appointment_date,p_start_time,e,ap.id) THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='Slot is unavailable or hold expired; refresh available times'; END IF;
 s:=(p_appointment_date+p_start_time) AT TIME ZONE tz; en:=(p_appointment_date+e) AT TIME ZONE tz;
 IF has_hold AND ap.id IS NOT NULL AND ap.status='held' THEN
   IF ap.patient_id<>uid OR ap.service_id<>p_service_id OR ap.provider_id<>p_provider_id OR ap.appointment_date<>p_appointment_date OR ap.start_time<>p_start_time OR ap.expires_at<=now() OR p_idempotency_key IS DISTINCT FROM ap.idempotency_key THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='Matching unexpired hold required'; END IF;
   UPDATE public.appointments SET status='pending',appointment_date=p_appointment_date,start_time=p_start_time,end_time=e,notes=p_notes,
     start_at=s,end_at=en,reserved_start_at=s-make_interval(mins=>svc.buffer_before_minutes),
     reserved_end_at=en+make_interval(mins=>svc.buffer_after_minutes),duration_minutes=svc.duration_minutes,
     buffer_before_minutes=svc.buffer_before_minutes,buffer_after_minutes=svc.buffer_after_minutes,
     price_snapshot=svc.price,currency=svc.currency,expires_at=NULL,updated_at=now() WHERE id=ap.id RETURNING * INTO ap;
 ELSE
   INSERT INTO public.appointments(patient_id,service_id,provider_id,appointment_date,start_time,end_time,status,price_snapshot,currency,notes,idempotency_key,start_at,end_at,reserved_start_at,reserved_end_at,duration_minutes,buffer_before_minutes,buffer_after_minutes)
   VALUES(uid,p_service_id,p_provider_id,p_appointment_date,p_start_time,e,'pending',svc.price,svc.currency,p_notes,p_idempotency_key,s,en,s-make_interval(mins=>svc.buffer_before_minutes),en+make_interval(mins=>svc.buffer_after_minutes),svc.duration_minutes,svc.buffer_before_minutes,svc.buffer_after_minutes) RETURNING * INTO ap;
 END IF;
 RETURN ap;
EXCEPTION WHEN exclusion_violation THEN RAISE EXCEPTION USING ERRCODE='23P01',MESSAGE='Slot was just reserved; choose another time';
END
$fn$;

CREATE OR REPLACE FUNCTION public.cancel_appointment(p_appointment_id uuid,p_reason text DEFAULT NULL) RETURNS public.appointments
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE ap public.appointments%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Authentication required'; END IF;
 UPDATE public.appointments SET status='cancelled',cancellation_reason=p_reason,updated_at=now()
 WHERE id=p_appointment_id AND (patient_id=auth.uid() OR public.is_admin()) AND status IN ('held','pending','confirmed') RETURNING * INTO ap;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='Appointment cannot be cancelled'; END IF; RETURN ap;
END
$fn$;

CREATE OR REPLACE FUNCTION public.reschedule_appointment(p_appointment_id uuid,p_new_date date,p_new_start time,p_new_end time)
RETURNS public.appointments LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE ap public.appointments%ROWTYPE; svc public.services%ROWTYPE; cfg public.clinic_settings%ROWTYPE; tz text; e time; s timestamptz; en timestamptz;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Authentication required'; END IF;
 SELECT * INTO ap FROM public.appointments WHERE id=p_appointment_id AND (patient_id=auth.uid() OR public.is_admin()) FOR UPDATE;
 IF NOT FOUND OR ap.status NOT IN ('pending','confirmed') THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='Appointment cannot be rescheduled'; END IF;
 SELECT * INTO svc FROM public.services WHERE id=ap.service_id AND is_active; IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='Service unavailable'; END IF;
 SELECT * INTO cfg FROM public.clinic_settings LIMIT 1; tz:=COALESCE(cfg.timezone,'Asia/Kolkata'); e:=p_new_start+make_interval(mins=>svc.duration_minutes);
 IF NOT public._luxe_slot_valid(ap.service_id,ap.provider_id,p_new_date,p_new_start,e,ap.id) THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='Requested time is unavailable'; END IF;
 s:=(p_new_date+p_new_start) AT TIME ZONE tz; en:=(p_new_date+e) AT TIME ZONE tz;
 UPDATE public.appointments SET appointment_date=p_new_date,start_time=p_new_start,end_time=e,start_at=s,end_at=en,reserved_start_at=s-make_interval(mins=>svc.buffer_before_minutes),reserved_end_at=en+make_interval(mins=>svc.buffer_after_minutes),duration_minutes=svc.duration_minutes,buffer_before_minutes=svc.buffer_before_minutes,buffer_after_minutes=svc.buffer_after_minutes,updated_at=now() WHERE id=ap.id RETURNING * INTO ap;
 RETURN ap;
EXCEPTION WHEN exclusion_violation THEN RAISE EXCEPTION USING ERRCODE='23P01',MESSAGE='Requested time conflicts with another reservation';
END
$fn$;

CREATE OR REPLACE FUNCTION public.admin_transition_appointment(p_appointment_id uuid,p_status text,p_reason text DEFAULT NULL) RETURNS public.appointments
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE ap public.appointments%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Administrator access required'; END IF;
 IF p_status NOT IN ('confirmed','rejected','cancelled','completed') THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Unsupported appointment transition'; END IF;
 UPDATE public.appointments SET status=p_status,cancellation_reason=CASE WHEN p_status IN ('rejected','cancelled') THEN p_reason ELSE cancellation_reason END,expires_at=NULL,updated_at=now()
 WHERE id=p_appointment_id AND status IN ('pending','confirmed') RETURNING * INTO ap;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='Appointment transition is not allowed'; END IF; RETURN ap;
END
$fn$;

-- Replace the legacy trigger guard with trusted-owner bypass plus immutable booking fields for ordinary callers.
CREATE OR REPLACE FUNCTION public.guard_appointment_update() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
BEGIN
 IF current_user = (SELECT tableowner FROM pg_tables WHERE schemaname='public' AND tablename='appointments') THEN RETURN NEW; END IF;
 IF NEW.patient_id IS DISTINCT FROM OLD.patient_id OR NEW.service_id IS DISTINCT FROM OLD.service_id OR NEW.provider_id IS DISTINCT FROM OLD.provider_id
    OR NEW.appointment_date IS DISTINCT FROM OLD.appointment_date OR NEW.start_time IS DISTINCT FROM OLD.start_time OR NEW.end_time IS DISTINCT FROM OLD.end_time
    OR NEW.start_at IS DISTINCT FROM OLD.start_at OR NEW.end_at IS DISTINCT FROM OLD.end_at OR NEW.reserved_start_at IS DISTINCT FROM OLD.reserved_start_at
    OR NEW.reserved_end_at IS DISTINCT FROM OLD.reserved_end_at OR NEW.duration_minutes IS DISTINCT FROM OLD.duration_minutes
    OR NEW.buffer_before_minutes IS DISTINCT FROM OLD.buffer_before_minutes OR NEW.buffer_after_minutes IS DISTINCT FROM OLD.buffer_after_minutes
    OR NEW.price_snapshot IS DISTINCT FROM OLD.price_snapshot OR NEW.expires_at IS DISTINCT FROM OLD.expires_at OR NEW.status IS DISTINCT FROM OLD.status THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Appointment changes require a validated RPC';
 END IF;
 RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION public._luxe_slot_valid(uuid,uuid,date,time,time,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.get_available_slots(uuid,date,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_available_slots(uuid,date,uuid) TO anon,authenticated;
REVOKE ALL ON FUNCTION public.create_appointment_hold(uuid,uuid,date,time,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_appointment_hold(uuid,uuid,date,time,text) TO authenticated;
REVOKE ALL ON FUNCTION public.release_appointment_hold(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.release_appointment_hold(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.create_appointment(uuid,uuid,date,time,time,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_appointment(uuid,uuid,date,time,time,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.reschedule_appointment(uuid,date,time,time) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reschedule_appointment(uuid,date,time,time) TO authenticated;
REVOKE ALL ON FUNCTION public.cancel_appointment(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cancel_appointment(uuid,text) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_transition_appointment(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_transition_appointment(uuid,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.expire_appointment_holds() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.expire_appointment_holds() TO postgres;

-- Install the required named cleanup job; fail and roll back rather than silently omitting expiry.
DO $cron$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
  EXECUTE 'GRANT USAGE ON SCHEMA cron TO postgres';
  EXECUTE 'GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA cron TO postgres';
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname='luxe_expire_appointment_holds') THEN
    PERFORM cron.schedule('luxe_expire_appointment_holds','* * * * *','SELECT public.expire_appointment_holds();');
  END IF;
END
$cron$;

COMMIT;

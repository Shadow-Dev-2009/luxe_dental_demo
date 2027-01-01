# Luxe Dental Studio — Scheduling Audit

**Audit scope:** Supabase project `luxe-dental-studio` (`mdxyvzkwfaljokgcppdl`, `ap-south-1`) and the checked-in booking flow. Inspection was read-only; no database or application data was changed during the audit.

## Existing data and schema

The project is active and healthy. Public application tables and approximate current row counts:

| Table | Rows | Relevant existing structure |
|---|---:|---|
| `profiles` | 1 | `id` references `auth.users(id)`; role is constrained to `patient` or `admin`. |
| `services` | 6 | Includes `duration_minutes > 0`, price/currency, active flag; no before/after buffers. |
| `providers` | 2 | Demo name/title/bio/avatar, active flag; no linked profile or provider-service relation. |
| `availability_rules` | 7 | Nullable provider, weekday, one start/end span, one break, closed flag. |
| `blocked_times` | 0 | Date plus nullable start/end and provider; no room. |
| `appointments` | 0 | Patient/service/provider, date, local `time` start/end, status, price snapshot, idempotency key; no duration snapshot, reservation timestamps, expiry or room. |
| `contact_messages` | 0 | Contact form submissions; RLS enabled. |
| `testimonials` | 3 | Includes sample/published flags. |
| `clinic_settings` | 1 | Singleton; timezone is `Asia/Kolkata`, default duration 30, advance window 30 days, minimum notice 2 hours. |

Foreign keys connect appointments to profiles, services and providers; availability rules and blocked times to providers; and profiles to Supabase Auth. No room table or provider-service join exists. Service durations currently range from 30 to 60 minutes. The current schedule is global, Monday–Saturday 10:00–19:00 with a 13:30–14:30 break; Sunday is closed. A unique expression index limits availability to one row per provider/day.

The database has indexes for appointment date/status, patient/date, idempotency, availability provider/day, blocked date and primary/unique keys. Existing constraints enforce positive service/default durations, nonnegative notice/advance settings, valid day values, positive time intervals, and allowed legacy appointment statuses (`pending`, `confirmed`, `rejected`, `cancelled`, `completed`). No exclusion constraint protects provider/time overlaps. The available `btree_gist` and `pg_cron` extensions are not currently installed.

RLS is enabled on all nine public application tables. Services/providers/settings/availability/blocked-times have public read policies; admin writes use `is_admin()`. Appointment reads are owner/admin scoped. However, authenticated customers have a direct `appointments_insert_own` policy and a direct update policy. The guard trigger prevents changing patient ownership, service or price and limits status changes to cancellation, but it does not stop customers from changing provider/date/start/end directly. Table grants include `INSERT`/`UPDATE`; RLS policies, not grants, are currently the row-level boundary.

## Existing functions and triggers

`create_appointment(...)` is a `SECURITY DEFINER` function with `search_path=public`. It requires `auth.uid()`, supports idempotency, locks by appointment date, reads service price/duration/settings, and rechecks date windows, blocked times, working hours, breaks and overlaps before inserting a pending appointment. It snapshots price/currency. Gaps: it accepts `p_end_time` from the client without asserting it equals start plus database duration; it stores no duration/buffer snapshot; there is no provider-service eligibility check; and there is no exclusion constraint. With a null provider, it does not allocate a concrete provider. The date lock is a transaction-level serialization safeguard but is not a declarative database constraint.

`reschedule_appointment(...)` rechecks ownership/admin, status, blocked times, working hours, breaks and overlap under an advisory lock. It does not enforce treatment duration, minimum notice/maximum advance window, or provider/service eligibility.

Triggers currently maintain `updated_at`, guard appointment updates and profile role changes, and create profiles for new Auth users. A migration already revokes anonymous execute access to booking/admin helper functions and fixes the `set_updated_at()` search path.

## Frontend findings

- `BookingPage.tsx` loads services and durations from Supabase and sends the selected start/end times to `create_appointment`; the UI therefore displays service-specific lengths.
- Availability is computed in the browser by `computeSlots()` in `client/src/lib/utils.ts`. It advances candidate starts by the treatment duration, does not apply buffers, and checks appointments queried directly from the table. Because appointment RLS hides other patients' rows, customer-side availability can be stale/incomplete.
- `RescheduleModal` repeats the client-side table-query/slot logic; it calls the reschedule RPC for final validation.
- `AdminBookingsPage.tsx` changes status by direct table update. The account flow cancels directly by table update. Existing status actions are approve/reject/cancel/complete.
- No booking-specific automated tests were found; the existing tests cover server/auth/platform behavior.

## Main security and integrity gaps

1. Client-supplied end time can differ from the trusted service duration.
2. Direct authenticated inserts/updates can bypass booking and rescheduling RPC validation.
3. Availability reads cannot see other customers' appointments under current RLS, causing stale slot previews.
4. No provider-service eligibility relation, duration/buffer snapshots, temporary holds, expiry cleanup, or database exclusion constraint exists.
5. Reschedule and admin transitions are not fully centralized in trusted database operations.
6. Existing appointment timestamps are represented as `appointment_date DATE` plus local `start_time`/`end_time TIME`; there are no UTC `TIMESTAMPTZ` booking/reservation snapshots.
7. Checked-in migrations do not contain the original schema setup; the only local migration is the function-permission hardening migration, so the live project is currently the more complete schema source.

## Catalog details and pre-change advisor baseline

The live appointment foreign keys are `patient_id → profiles(id) ON DELETE RESTRICT`, `service_id → services(id) ON DELETE RESTRICT`, and `provider_id → providers(id) ON DELETE SET NULL`. The current appointment constraints are a positive local interval check, the five-value status check, and unique `idempotency_key`; there is no reservation range constraint. Relevant existing indexes are `appointments_date_status_idx`, `appointments_patient_idx`, `appointments_idempotency_key_key`, and the primary/unique indexes. Provider/service appointment lookups, availability-rule provider lookup, and blocked-time provider lookup lack covering indexes.

The current RLS policies are `appointments_select_own` (owner/admin), `appointments_insert_own` (authenticated owner), and `appointments_update_own` (owner/admin). In addition to the authenticated policies, catalog grants report broad `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, and `TRIGGER` privileges on `appointments` for both `anon` and `authenticated`; RLS currently prevents anonymous row writes because there is no anonymous write policy, but those unnecessary table grants should be revoked. `appointments_provider_id_fkey ON DELETE SET NULL` also means a future active appointment must be protected from losing its provider assignment.

The read-only pre-change Supabase issue check completed all security, performance and health categories. It reported: leaked-password protection disabled; email OTP length below the current recommended threshold; `SECURITY DEFINER` execute access to `create_appointment`, `reschedule_appointment`, and `is_admin`; per-row auth-function policy calls on appointments and profiles; overlapping permissive read/admin-ALL policies on availability, blocked times, settings, providers, services and testimonials; and unindexed provider/service foreign keys on appointments plus provider foreign keys on availability/blocked times. The scheduling migration can resolve the appointment policy and relevant index findings. Auth-wide leaked-password/OTP configuration and profile/testimonial policy cleanup are outside this scheduling migration and will remain unchanged to avoid unrelated Auth behavior changes.

## Migration approach (non-destructive)

1. Add service buffer fields, appointment duration snapshot, reservation timestamp fields, and hold expiry fields while keeping all legacy columns/relationships intact. Convert any historical appointments from existing clinic-local date/time into UTC timestamps; the audit found zero appointment rows, but migration SQL should remain safe for future existing rows.
2. Add a provider-service join with foreign keys/unique pair and safe demo-compatible mappings; do not introduce rooms because the current app/schema has no room allocation.
3. Extend allowed statuses for `held` and `expired`; add a partial GiST exclusion constraint over concrete provider and half-open reservation ranges for active statuses. Add required lookup/expiry indexes. Ensure provider assignment is concrete for first-available bookings.
4. Replace RPC internals without creating duplicate booking functions: keep `create_appointment` as the single trusted booking operation but derive duration/end/buffers from database data. Add an availability RPC and a hold RPC/atomic conversion path only where needed for the hold requirement; maintain legacy function signatures where feasible to avoid breaking deployed clients.
5. Revoke direct customer appointment inserts and unsafe updates. Preserve owner reads and route customer cancellation/reschedule plus admin status transitions through validated RPCs; retain admin authorization via `is_admin()`.
6. Schedule hold expiry cleanup using an installed, project-supported scheduler. Every booking/availability operation should also expire stale holds transactionally as a safety net.
7. Update the existing customer booking, reschedule, admin and account flows to use centralized RPCs; keep the current visual design and patient-facing workflow.
8. Add unit/database verification for treatment durations, buffers, schedule rules, authorization, overlap/exclusion behavior, hold expiry/conversion, cancellation/reschedule and stale availability. Use a rollback/disposable test strategy; do not create persistent test bookings in the shared project.

**Source records:** Supabase MCP project listing; `list_tables` for all schemas and verbose `public`; `list_extensions`; bounded read-only `execute_sql` catalog queries for public indexes, constraints, triggers, policies, function definitions, privileges, and current demo schedules; repository files `supabase/README.md`, `supabase/migrations/20261230_auth_function_permissions.sql`, `client/src/pages/BookingPage.tsx`, `client/src/pages/AdminBookingsPage.tsx`, `client/src/components/account-modals.tsx`, `client/src/lib/supabase.ts`, `client/src/lib/utils.ts`, and `requirements.md`/`architecture.md`.

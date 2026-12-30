# Luxe Dental Studio — Supabase

Project: `luxe-dental-studio` (ref mdxyvzkwfaljokgcppdl, ap-south-1, $0/mo free tier).

Migrations applied via Supabase MCP:
1. `luxe_tables_triggers` — 9 tables (profiles, services, providers, availability_rules, blocked_times, appointments, contact_messages, testimonials, clinic_settings), indexes, updated_at triggers, is_admin(), guard triggers, handle_new_user() auto-profile.
2. `luxe_rls_policies` — RLS enabled on all tables; owner/admin policies; grants.
3. `luxe_booking_rpc_seed` — create_appointment() + reschedule_appointment() (advisory-locked, server-revalidated, price snapshot, idempotency), `service-images` storage bucket (public read, admin write), seed: clinic_settings, 2 demo providers, 6 services, Mon–Sat 10:00–19:00 (break 13:30–14:30, Sun closed), 3 sample testimonials.
4. `auth_function_permissions_20261230` — removed direct API EXECUTE access for anon and trigger-only helper functions; kept booking/rescheduling and `is_admin()` for authenticated callers; pinned `set_updated_at()` search path.

To make yourself admin: create an account in the app, then in Supabase SQL Editor run:
`update public.profiles set role='admin' where email = 'you@example.com';`
Never let users set their own role — the guard trigger blocks it.

Auth: Supabase Auth (email/password). Redirect URLs for the published site must be added in Supabase Dashboard → Authentication → URL Configuration.

# Luxe Dental Studio — Security Audit & Test Report

Date: 2026-12-27 · Scope: this project only (demo portfolio, synthetic data only). Method: code/config inspection + live Supabase verification. No destructive or DoS testing.

## Architecture security facts (verified)
- Browser holds ONLY the Supabase publishable key (`sb_publishable_…`). No service_role/secret key in frontend code, env vars prefixed VITE_, or bundles (checked served module). RLS is the security boundary.
- RLS enabled on all 9 public tables (verified in pg_tables) with 23 policies: patients see/edit only their own profile + appointments; service/provider/testimonial catalogue writes are admin-only; contact_messages insert-only for anon, read/update/delete admin-only; settings write admin-only.
- Booking integrity is server-side: `create_appointment` RPC (SECURITY DEFINER) takes a per-date advisory lock, revalidates active service, working hours, breaks, blocked times, advance window, min-notice and overlap, snapshots price from the DB, and honours idempotency keys. The browser can never set price, status (except cancel-own via guarded trigger) or another patient’s id.
- Role escalation blocked twice: RLS + `guard_profile_role` trigger (only admins may change `profiles.role`). `guard_appointment_update` blocks patients changing owner/service/price or any status except cancel.
- Auth via Supabase Auth (bcrypt-backed, email verification + reset flows wired in UI). Session persisted by supabase-js; no secrets in localStorage beyond the session token Supabase manages.

## Findings
| # | Severity | Finding | Status |
|---|----------|---------|--------|
| 1 | Info | Supabase free-tier email rate limit blocked automated sign-up tests (429) after repeated attempts; disposable addresses rejected (400 email_address_invalid) | Not an app defect. Production note: configure custom SMTP in Supabase for reliable verification/reset mail. |
| 2 | Info | Unauthenticated booking RPC correctly rejects with “Login required” (verified live) | Working as designed |
| 3 | — | No confirmed vulnerabilities found in auth bypass, IDOR/BOLA, privilege escalation, price/race manipulation, or secret exposure checks performed | — |

Not tested (needs a human-created account after email-rate-limit cooldown): full UI sign-up → booking → admin-approve click-through. RPC conflict/idempotency logic is implemented and unit-reviewed in SQL; re-run the curl E2E in the handover message once.

## Functional tests performed
- `pnpm check` (tsc --noEmit): PASS.
- All 10 routes return HTTP 200; dev server clean, no runtime errors in log.
- Supabase: 9 tables, RLS on all, 23 policies, seed = 6 services, 2 providers, 7 availability rules, 1 settings row, 3 sample testimonials (verified via list_tables + SQL counts).
- Anonymous REST read of services works (publishable key); booking without login rejected server-side.

## Remaining limitations / owner actions
1. In Supabase Dashboard → Authentication → URL Configuration, add the published site URL + Preview URL as redirect URLs (needed for email verification/reset links).
2. Configure custom SMTP for production-grade email delivery (free tier sends via Supabase with strict rate limits).
3. Create your admin: register in the app, then run `update public.profiles set role='admin' where email='you@example.com';` in SQL Editor.
4. Replace demo address/phone/email in Admin → Business Settings.

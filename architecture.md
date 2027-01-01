# Luxe Dental Studio — Architecture

Luxe Dental Studio is a demo portfolio project, not a real clinic. The existing design is calm clinical luxury: deep teal primary, warm ivory backgrounds, Fraunces display typography with Inter body text, restrained radii and shadows, and clear status badges. The admin experience remains dense and table-first with a sidebar. Scheduling work reuses this visual system; it does not redesign the site.

## Runtime and data boundary

The frontend is React, TypeScript, Vite, Tailwind/shadcn, wouter routing, and TanStack Query. The browser app uses Supabase Auth and Supabase Postgres through the Supabase JS client. Only `VITE_SUPABASE_URL` and the browser-safe publishable/anon key are exposed at build time; no service-role key is allowed in the client. RLS and narrowly granted database RPCs remain the authorization and booking-integrity boundary.

The Express/tRPC server and its `pnpm run build` output are retained for the existing Manus development/container path. The actual customer/admin route tree uses Supabase directly and does not require that Node server at runtime. Cloudflare Pages therefore serves the static SPA; no Cloudflare Worker or Pages Function is required for the current site. Email verification and recovery remain Supabase Auth flows, with no direct Resend integration in the application.

## Scheduling data and trust boundaries

The existing nine public tables, foreign keys, authentication relationships, local display columns, and sample data remain in place. Service duration stays authoritative in `services`; new before/after buffer values default to zero. A `provider_services` join stores provider eligibility, seeded to preserve current demo booking choices. Rooms are not allocated by the existing product, so no room table or room foreign key is introduced.

`appointments.appointment_date`, `start_time`, and `end_time` remain for compatibility and clinic-local display. Add canonical `TIMESTAMPTZ` instants for appointment and reserved intervals, a duration/buffer snapshot, and hold expiry. Existing records are backfilled by interpreting legacy date/time in the configured clinic timezone; all new writes are performed through trusted RPCs and keep legacy and canonical representations aligned. Patient-facing appointment time and reserved resource intervals stay distinct. Current clinic hours use one daily work span plus a break; retain the existing schedule representation because it fully expresses the live schedule.

`get_available_slots` reads trusted service duration/buffers, eligible active providers, hours, breaks, blocks, existing reservations, and active holds. Its narrowly scoped security-definer implementation returns only available slot/provider options—not patient records. A short hold is inserted in `appointments` with `held` status; its reservation participates in the same PostgreSQL half-open GiST exclusion constraint as pending/confirmed appointments. `create_appointment` remains the sole authoritative booking/conversion operation and derives price, end time, duration, provider assignment, and UTC reservation bounds in the database. Rescheduling recalculates those values. Cancellation and admin status transitions use separate narrowly scoped RPCs. Customer direct appointment inserts/updates are revoked; owner/admin read access remains RLS-protected.

The `btree_gist` exclusion constraint enforces no overlap for a concrete provider across `held`, `pending`, and `confirmed` reservations. Same-provider half-open intervals allow exact adjacency when configured buffers permit it. Every booking/availability call expires stale holds before evaluating slots. An idempotent `pg_cron` job runs the cleanup RPC periodically, subject to verifying Supabase extension permissions. The frontend is a convenience preview only; database constraints and transactions decide the winner in concurrent requests. Customer availability is refreshed through the RPC, not by reading other patients' appointment rows.

## Cloudflare Pages build

The repository root is `/`. Use `pnpm install --frozen-lockfile && pnpm run build:cloudflare` as the Pages build command and `dist/public` as the output directory. The Cloudflare target runs Vite only; do not use the normal `pnpm run build` as the Pages build command because it also bundles the Node server. Node is pinned to `22.23.4` in `.node-version`; set `PNPM_VERSION=10.18.0` and `SKIP_DEPENDENCY_INSTALL=1` in Pages build settings for the explicit frozen install. Keep the output free of a top-level `404.html`; Cloudflare Pages' native SPA fallback serves `index.html` for client-side routes that do not match a static asset.

The only required Pages build values are `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Supabase Auth's Site URL and allowed redirects must include the production Pages/custom-domain origin and any preview origins used for verification or recovery links.

## Pages and booking flow

There are exactly 10 primary routes: `/`, `/services`, `/booking`, `/sign-in`, `/register`, `/admin/login`, `/admin`, `/admin/bookings`, `/admin/services`, and `/admin/settings`. Account, profile, booking-detail, cancellation, rescheduling, confirmation, and admin-confirmation experiences remain modals or dialogs.

The existing customer flow remains service → date → available providers/times → customer information → review → login if needed → submit → confirmation. `get_available_slots` is the one shared availability source for booking and rescheduling. An authenticated customer obtains a short-lived hold when starting the details phase; a customer authenticating at the last step obtains a just-in-time hold. `create_appointment` converts a valid hold atomically or creates a validated pending appointment. UI conflict messages guide customers to refresh/reselect without losing the form. Admin settings/services continue to use existing pages for hours, blocked periods, buffers, and provider-service eligibility.

## Cloudflare and Git deployment

The production GitHub branch target is `manus-sync/2026-12-30`; the backup branch `main` must remain untouched. Cloudflare Pages consumes the existing Vite static build and public Supabase settings. A scheduling migration is applied before publishing matching frontend code. Rollback disables the new UI path, unschedules only the named cleanup job, and uses a forward SQL migration to revoke/remove new scheduling operations while retaining additive columns and all records.

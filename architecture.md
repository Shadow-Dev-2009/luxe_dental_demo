# Luxe Dental Studio — Architecture

Luxe Dental Studio is a demo portfolio project, not a real clinic. The existing design is calm clinical luxury: deep teal primary, warm ivory backgrounds, Fraunces display typography with Inter body text, restrained radii and shadows, and clear status badges. The admin experience remains dense and table-first with a sidebar.

## Runtime and data boundary

The frontend is React, TypeScript, Vite, Tailwind/shadcn, wouter routing, and TanStack Query. The browser app uses Supabase Auth and Supabase Postgres through the Supabase JS client. Only `VITE_SUPABASE_URL` and the browser-safe publishable/anon key are exposed at build time; no service-role key is allowed in the client. RLS and the existing database functions/RPCs remain the authorization and booking-integrity boundary.

The Express/tRPC server and its `pnpm run build` output are retained for the existing Manus development/container path. The actual customer/admin route tree uses Supabase directly and does not require that Node server at runtime. Cloudflare Pages therefore serves the static SPA; no Cloudflare Worker or Pages Function is required for the current site. Email verification and recovery remain Supabase Auth flows, with no direct Resend integration in the application.

## Cloudflare Pages build

The repository root is `/`. Use `pnpm install --frozen-lockfile && pnpm run build:cloudflare` as the Pages build command and `dist/public` as the output directory. The Cloudflare target runs Vite only; do not use the normal `pnpm run build` as the Pages build command because it also bundles the Node server. Node is pinned to `22.23.4` in `.node-version`; set `PNPM_VERSION=10.18.0` and `SKIP_DEPENDENCY_INSTALL=1` in Pages build settings for the explicit frozen install. Keep the output free of a top-level `404.html`; Cloudflare Pages' native SPA fallback serves `index.html` for client-side routes that do not match a static asset.

The only required Pages build values are `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Supabase Auth's Site URL and allowed redirects must include the production Pages/custom-domain origin and any preview origins used for verification or recovery links.

## Pages and booking integrity

There are exactly 10 primary routes: `/`, `/services`, `/booking`, `/sign-in`, `/register`, `/admin/login`, `/admin`, `/admin/bookings`, `/admin/services`, and `/admin/settings`. Account, profile, booking-detail, cancellation, rescheduling, confirmation, and admin-confirmation experiences are modals or dialogs.

The `create_appointment` RPC remains responsible for atomic booking validation: it serializes competing attempts by date and revalidates active service/price, working hours, breaks, blocked times, advance window, minimum notice, and overlap, with idempotency protection. The reschedule RPC applies the corresponding checks. Availability shown in the browser is only a preview; the database remains authoritative when a booking is written.

# Luxe Dental Studio — Requirements

Luxe Dental Studio is a portfolio demonstration project. It must not represent a real dental clinic, accept real patient appointments, or store genuine medical records. Preserve the existing visual design when changing hosting or infrastructure.

## Pages and customer flows

Exactly 10 primary pages: Customer — Home (`/`), Services (`/services`), Booking (`/booking`), Sign In (`/sign-in`), Create Account (`/register`). Admin — Admin Login (`/admin/login`), Dashboard (`/admin`), Booking Management (`/admin/bookings`), Services Management (`/admin/services`), Business Settings (`/admin/settings`). Everything else is a modal, dialog, dropdown, or related interaction.

Customer pages retain the hero, featured services, why-choose-us content, team introduction without invented credentials, sample-labelled testimonials, contact/location details, and footer. Services come from Supabase with price and duration; inactive services cannot be booked. Booking is service → date → available slots → time → customer information → review → login if needed (preserving selections) → submit → confirmation. The browser can preview availability from Supabase schedules and existing appointments, but the `create_appointment` RPC is authoritative and revalidates the service, price snapshot, schedule, breaks, blocked times, advance/minimum-notice windows, overlap, and duplicate-submit protection. Rescheduling is revalidated by its database RPC.

Authentication uses Supabase Auth email/password registration, sign-in, session restore, logout, email verification, and password recovery. Registration collects name, email, phone, password, and confirmation. Supabase Auth handles credential storage and verification/recovery email delivery; do not add a direct Resend integration. My Account supports profile editing, booking filters/details, cancellation with a reason, and rescheduling. Login-required prompts preserve the selected booking flow.

## Admin and security

Admin pages provide real booking counts/status summaries, recent and upcoming bookings, booking search/status/date/service filters, sorting, pagination, details, valid status transitions with confirmations, service create/edit/activate/deactivate, and business settings for hours, breaks, appointment limits, notice periods, and blocked dates. Admin access is based on the Supabase profile role and is enforced by Supabase RLS/database rules, not by trusting client-side route guards alone.

Supabase Auth stores and verifies passwords; the application does not manage bcrypt hashes or its own HTTP-only session cookies. The browser may contain only the Supabase URL and publishable/anon key. Never expose the service-role/secret key, database credentials, or SMTP credentials through a `VITE_` variable or static asset. Customer-owned appointment access and admin operations must remain protected by the existing RLS policies and database RPCs. Phone numbers are collected, never claimed as verified.

The demo data model includes Supabase Postgres records such as profiles, services, providers, appointments, clinic settings, availability rules, blocked times, and sample testimonials. The checked-in Supabase migrations and database policies are the source of truth. Sample content must be clearly identified; do not fabricate real clinicians, credentials, reviews, or appointments.

## Cloudflare hosting

The supported Cloudflare target is **Cloudflare Pages static hosting**. The customer/admin SPA uses Supabase from the browser, so it does not need the Express/tRPC Node server at runtime. Keep the existing Node build for the Manus development/container path; use the separate `build:cloudflare` Vite-only script for Pages.

Pages settings: repository root `/`; build command `pnpm install --frozen-lockfile && pnpm run build:cloudflare`; output directory `dist/public`. Keep the production branch on GitHub set to `manus-sync/2026-12-30` (not the unrelated backup `main`). Pin Node to `22.23.4`; set `PNPM_VERSION=10.18.0` and `SKIP_DEPENDENCY_INSTALL=1`. Supply `VITE_SUPABASE_URL` and the public `VITE_SUPABASE_ANON_KEY` for both Production and Preview builds. Keep the output free of a top-level `404.html` so Cloudflare Pages' native SPA fallback serves `index.html` for nested routes. Configure Supabase Auth's Site URL and allowed redirects for the production and any preview origins used in email verification or password recovery.

## International display

Visitors can select a display currency (₹ INR, $ USD, € EUR, £ GBP, AED, AUD, CAD, SGD, JPY, CHF) from the existing customer header; prices convert from the stored service/booking currency at approximate live exchange rates with offline fallback rates, and the choice persists locally. Converted amounts are display-only; stored prices, booking snapshots, and database RPCs remain authoritative in the original currency, and pages note that conversions are approximate. Phone numbers use an international input with country-code selector, detect a country code when a full number is pasted, store in E.164 form where a dial code is selected, validate national-number length, and display country-code grouping. This applies to registration, booking details, profile editing, and clinic settings; the visual design is unchanged.

# Cloudflare Pages deployment — Luxe Dental Studio

This site can be hosted as a static Cloudflare Pages SPA. Its customer and admin interfaces call Supabase directly from the browser, so Cloudflare does not need to run the Express/tRPC Node server. Supabase remains the authentication and Postgres backend; the existing visual design and Supabase booking logic are unchanged.

## Connect the GitHub branch

Create a Pages project from the private repository `Shadow-Dev-2009/luxe_dental_demo` and choose **`manus-sync/2026-12-30` as the production branch**. Do not select `main`: that branch is the older backup with unrelated demo code. Set the repository root directory to `/`.

## Build settings

Use these settings in the Cloudflare Pages project:

| Setting | Value |
| --- | --- |
| Build command | `pnpm install --frozen-lockfile && pnpm run build:cloudflare` |
| Build output directory | `dist/public` |
| Root directory | `/` |

Set these environment variables for both Production and Preview builds:

| Variable | Value |
| --- | --- |
| `NODE_VERSION` | `22.23.4` |
| `PNPM_VERSION` | `10.18.0` |
| `SKIP_DEPENDENCY_INSTALL` | `1` |
| `VITE_SUPABASE_URL` | The existing project's Supabase URL (`https://mdxyvzkwfaljokgcppdl.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | The project's browser-safe Supabase publishable/anon key; copy it from Supabase project API settings or `.env.example` |

`SKIP_DEPENDENCY_INSTALL=1` makes the explicit frozen-lockfile install above the one install step. The `.node-version` file pins the compatible Node runtime in build systems that read version files; the environment variables make the toolchain explicit in Pages.

## Supabase Auth redirects

In Supabase **Authentication → URL Configuration**, set the Site URL to the deployed production URL and allow the production `/sign-in` redirect. Add the Pages preview origin(s) if you will test email verification or password recovery from previews. The app's email verification and recovery flows use Supabase Auth; there is no direct Resend integration in the frontend or Cloudflare build. Email delivery/provider settings stay in Supabase.

Only the public Supabase URL and publishable/anon key belong in `VITE_` variables. **Never add a Supabase `service_role`/secret key, database password, or SMTP credential to a `VITE_` variable or the frontend bundle.** Keep table access protected by the existing Supabase RLS policies and booking RPCs.

## Why the previous Cloudflare build could fail

The normal `pnpm run build` is for the existing Manus Node/container path: it runs Vite and then bundles the Express server into `dist/index.js`. The browser files are actually emitted under `dist/public`, so Cloudflare Pages configured with the default Vite output `dist` can upload the wrong directory, while a Pages static build should not bundle or start the Node server. Use `pnpm run build:cloudflare` and set the output directory to `dist/public`.

Cloudflare Pages automatically serves the root `index.html` for requests that do not match a static asset when the build output has no top-level `404.html`. The Vite output meets that condition, so direct links and refreshes on routes such as `/booking` and `/admin/bookings` resolve through the SPA router. Do not add a broad `/* /index.html 200` `_redirects` rule: Pages applies `_redirects` even when an asset exists, which can cause CSS and JavaScript requests to receive HTML instead.

## Local pre-deployment check

From the repository root, run:

```sh
pnpm install --frozen-lockfile
pnpm run check
pnpm run build:cloudflare
test -f dist/public/index.html
test ! -f dist/public/404.html
```

Cloudflare deployment itself still requires importing the GitHub branch into a Cloudflare account. Once connected, each push to the production branch triggers a build; preview branches can be used for test deployments.

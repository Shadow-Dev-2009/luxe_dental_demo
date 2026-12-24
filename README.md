# Luxe Dental Studio — U.S. Portfolio Demo

A fictional U.S.-market dental studio website built with React, TypeScript, and Vite. Service prices are illustrative USD amounts, not treatment quotes. Registration now sends a real one-time email code through Resend and verifies that code on the local server. Profiles, password hashes, appointments, contact submissions, and simulated payment outcomes remain in the visitor's browser; no real clinic, appointment system, or payment provider is connected.

## Run locally

Requirements: Node.js 18+ and npm.

1. Create a Resend account, verify a sending domain, and create an API key restricted to that domain.
2. Copy `.env.example` to `.env.local` in this project folder.
3. Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` in `.env.local`. The sender must use the verified domain, for example `Luxe Dental Studio <no-reply@your-domain.com>`.
4. Start the local app:

```sh
npm install
npm run dev
```

`.env.local` is ignored by Git. Keep the key unprefixed—never use `VITE_`—and do not place it in client code, commits, screenshots, or chat. Restart Vite after changing the environment values. Until both values are configured, requesting a code returns a setup error; no demo code is accepted as a fallback.

## OTP behavior and scope

The local Vite server generates cryptographically random six-digit codes, stores only an HMAC digest in memory, expires codes after 10 minutes, invalidates each code after one successful use, and permits at most five verification attempts. Sending is throttled to one code per email per minute, five per email per hour, and twenty per source IP per hour. Challenges and rate-limit counters are in memory; restarting the server invalidates pending codes and resets those counters. Email addresses used for registration are sent to Resend.

Older browser-local demo accounts are copied into the updated local account store and marked unverified, so they must complete email verification again. Their local IDs and demo records are retained in that browser; the old session is not restored.

This is still a portfolio demo, not production authentication. Account records and password hashes are client-side localStorage and can be altered by the browser user; OTP challenges are not durable or shared across server instances. Do not use real patient information. A public launch would require a deployed server-side API, durable account/session/challenge storage, production-grade abuse controls, and secret management. No push or deployment is part of these changes.

## Verify a production build

```sh
npm run typecheck
npm run build
npm run preview
```

The OTP middleware is attached to Vite's local development and preview servers only. No Cloudflare, Supabase, or Manus-managed application service is configured. This project is independent of the former `Luxe_dental` repository and its deployment.

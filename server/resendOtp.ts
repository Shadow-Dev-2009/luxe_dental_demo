import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Resend } from 'resend';
import type { Plugin, PreviewServer, ViteDevServer } from 'vite';

type OtpOptions = { apiKey: string; fromEmail: string };
type Challenge = { digest: Buffer; expiresAt: number; attempts: number };
type RateWindow = { startedAt: number; count: number; lastSentAt: number };

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const MAX_EMAIL_SENDS_PER_HOUR = 5;
const MAX_IP_SENDS_PER_HOUR = 20;
const MAX_VERIFY_ATTEMPTS = 5;
const MAX_BODY_BYTES = 4096;
const challenges = new Map<string, Challenge>();
const emailRates = new Map<string, RateWindow>();
const ipRates = new Map<string, RateWindow>();
const otpPepper = randomBytes(32);

function json(response: ServerResponse, status: number, body: Record<string, unknown>) {
  response.statusCode = status;
  response.setHeader('content-type', 'application/json; charset=utf-8');
  response.setHeader('cache-control', 'no-store');
  response.setHeader('x-content-type-options', 'nosniff');
  response.end(JSON.stringify(body));
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) throw new Error('Request is too large.');
    chunks.push(buffer);
  }
  const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid request body.');
  return parsed as Record<string, unknown>;
}

function normalizedEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function digestCode(email: string, code: string): Buffer {
  return createHmac('sha256', otpPepper).update(`${email}\0${code}`).digest();
}

function rateWindow(map: Map<string, RateWindow>, key: string, now: number): RateWindow {
  const previous = map.get(key);
  if (previous && now - previous.startedAt < RATE_WINDOW_MS) return previous;
  const fresh = { startedAt: now, count: 0, lastSentAt: 0 };
  map.set(key, fresh);
  return fresh;
}

function pruneExpired(now: number) {
  for (const [email, challenge] of challenges) {
    if (challenge.expiresAt <= now) challenges.delete(email);
  }
  for (const [key, state] of emailRates) {
    if (now - state.startedAt >= RATE_WINDOW_MS) emailRates.delete(key);
  }
  for (const [key, state] of ipRates) {
    if (now - state.startedAt >= RATE_WINDOW_MS) ipRates.delete(key);
  }
}

async function handleSendOtp(request: IncomingMessage, response: ServerResponse, options: OtpOptions, resend: Resend | null) {
  if (request.method !== 'POST') return json(response, 405, { error: 'Method not allowed.' });
  if (!options.apiKey || !options.fromEmail || !resend) {
    return json(response, 503, { error: 'Email verification is not configured. Add RESEND_API_KEY and RESEND_FROM_EMAIL to .env.local, then restart the local server.' });
  }

  let body: Record<string, unknown>;
  try {
    body = await readJson(request);
  } catch {
    return json(response, 400, { error: 'Enter a valid email address.' });
  }
  const email = normalizedEmail(body.email);
  if (!email) return json(response, 400, { error: 'Enter a valid email address.' });

  const now = Date.now();
  pruneExpired(now);
  const emailWindow = rateWindow(emailRates, email, now);
  const cooldown = Math.ceil((emailWindow.lastSentAt + RESEND_COOLDOWN_MS - now) / 1000);
  if (cooldown > 0) {
    response.setHeader('retry-after', String(cooldown));
    return json(response, 429, { error: `Please wait ${cooldown} seconds before requesting another code.`, retryAfterSeconds: cooldown });
  }
  if (emailWindow.count >= MAX_EMAIL_SENDS_PER_HOUR) {
    const retryAfterSeconds = Math.max(1, Math.ceil((emailWindow.startedAt + RATE_WINDOW_MS - now) / 1000));
    response.setHeader('retry-after', String(retryAfterSeconds));
    return json(response, 429, { error: 'Too many codes were requested for this email. Try again later.', retryAfterSeconds });
  }

  const ip = request.socket.remoteAddress || 'unknown';
  const ipWindow = rateWindow(ipRates, ip, now);
  if (ipWindow.count >= MAX_IP_SENDS_PER_HOUR) {
    const retryAfterSeconds = Math.max(1, Math.ceil((ipWindow.startedAt + RATE_WINDOW_MS - now) / 1000));
    response.setHeader('retry-after', String(retryAfterSeconds));
    return json(response, 429, { error: 'Too many verification emails were requested from this device. Try again later.', retryAfterSeconds });
  }

  emailWindow.count += 1;
  emailWindow.lastSentAt = now;
  ipWindow.count += 1;
  const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
  const codeDigest = digestCode(email, code);

  try {
    const { data, error } = await resend.emails.send({
      from: options.fromEmail,
      to: [email],
      subject: 'Your Luxe Dental Studio verification code',
      text: `Your one-time verification code is ${code}. It expires in 10 minutes. If you did not request this code, you can ignore this email.`,
      html: `<p>Your one-time verification code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:8px">${code}</p><p>This code expires in 10 minutes and can only be used once. If you did not request it, you can ignore this email.</p>`,
    });
    if (error || !data?.id) {
      return json(response, 502, { error: 'Resend could not send the verification email. Check the API key and verified sender address.' });
    }
  } catch {
    return json(response, 502, { error: 'Resend could not send the verification email. Check your network and Resend configuration.' });
  }

  challenges.set(email, { digest: codeDigest, expiresAt: now + OTP_TTL_MS, attempts: 0 });
  return json(response, 200, { ok: true, expiresInSeconds: OTP_TTL_MS / 1000, resendAfterSeconds: RESEND_COOLDOWN_MS / 1000 });
}

async function handleVerifyOtp(request: IncomingMessage, response: ServerResponse) {
  if (request.method !== 'POST') return json(response, 405, { error: 'Method not allowed.' });
  let body: Record<string, unknown>;
  try {
    body = await readJson(request);
  } catch {
    return json(response, 400, { error: 'Enter the email code from your message.' });
  }
  const email = normalizedEmail(body.email);
  const code = typeof body.code === 'string' ? body.code.trim() : '';
  if (!email || !/^\d{6}$/.test(code)) return json(response, 400, { error: 'Enter a valid email and the 6-digit code.' });

  const challenge = challenges.get(email);
  if (!challenge || challenge.expiresAt <= Date.now()) {
    challenges.delete(email);
    return json(response, 400, { error: 'That code expired or was not requested. Request a new code.' });
  }

  challenge.attempts += 1;
  const matches = timingSafeEqual(challenge.digest, digestCode(email, code));
  if (!matches) {
    if (challenge.attempts >= MAX_VERIFY_ATTEMPTS) challenges.delete(email);
    return json(response, 400, { error: challenge.attempts >= MAX_VERIFY_ATTEMPTS ? 'Too many incorrect attempts. Request a new code.' : 'That code is incorrect. Check the email and try again.' });
  }

  challenges.delete(email);
  return json(response, 200, { ok: true });
}

export function resendOtpPlugin(options: OtpOptions): Plugin {
  const apiKey = options.apiKey.trim();
  const fromEmail = options.fromEmail.trim();
  const configuration = { apiKey, fromEmail };
  const resend = apiKey ? new Resend(apiKey) : null;

  function install(server: ViteDevServer | PreviewServer) {
    server.middlewares.use('/api/auth/send-otp', (request, response) => {
      void handleSendOtp(request, response, configuration, resend).catch(() => {
        json(response, 500, { error: 'Could not process the verification request. Try again.' });
      });
    });
    server.middlewares.use('/api/auth/verify-otp', (request, response) => {
      void handleVerifyOtp(request, response).catch(() => {
        json(response, 500, { error: 'Could not verify the code. Request a new one and try again.' });
      });
    });
  }

  return {
    name: 'local-resend-email-otp',
    configureServer: install,
    configurePreviewServer: install,
  };
}

export type Profile = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  createdAt: string;
};

type StoredAccount = Profile & { salt: string; passwordHash: string; verified: boolean };
export type Appointment = {
  id: string;
  userId: string;
  serviceId: string;
  serviceName: string;
  date: string;
  time: string;
  reference: string;
  status: 'Confirmed Demo' | 'Cancelled Demo';
  createdAt: string;
};
export type DemoTransaction = {
  id: string;
  userId: string;
  appointmentId: string;
  amount: number;
  method: 'Card (demo)' | 'UPI (demo)' | 'Bank transfer (demo)';
  status: 'Successful Demo' | 'Failed Demo' | 'Cancelled Demo';
  reference: string;
  createdAt: string;
};
export type ContactMessage = {
  id: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  createdAt: string;
};

type OtpApiResponse = { error?: unknown; resendAfterSeconds?: unknown } | null;

const keys = {
  accounts: 'luxe-us-demo-accounts-v2',
  legacyAccounts: 'luxe-us-demo-accounts-v1',
  session: 'luxe-us-demo-session-v2',
  appointments: 'luxe-us-demo-appointments-v1',
  contacts: 'luxe-us-demo-contact-messages-v1',
  transactions: 'luxe-us-demo-transactions-v1',
  deletion: 'luxe-us-demo-deletion-requests-v1',
};

function read<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) as T : fallback;
  } catch {
    return fallback;
  }
}
function write<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new Error('This browser could not save demo data. Check local storage settings and try again.');
  }
}
function newId() {
  return typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
function bytesToHex(value: Uint8Array) {
  return Array.from(value, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
async function hashPassword(password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const result = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 120_000, hash: 'SHA-256' }, key, 256);
  return bytesToHex(new Uint8Array(result));
}
function profileOf(account: StoredAccount): Profile {
  const { salt: _salt, passwordHash: _passwordHash, verified: _verified, ...profile } = account;
  return profile;
}

function readAccounts(): StoredAccount[] {
  const current = read<StoredAccount[] | null>(keys.accounts, null);
  if (current) return current;

  // Existing demo accounts keep their IDs and local records, but must re-verify by email.
  const legacy = read<StoredAccount[]>(keys.legacyAccounts, []);
  if (legacy.length === 0) return [];
  const migrated = legacy.map((account) => ({ ...account, verified: false }));
  write(keys.accounts, migrated);
  return migrated;
}

async function otpRequest(path: string, payload: Record<string, string>): Promise<{ resendAfterSeconds: number }> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('The local email verification server is unavailable. Start or restart the app with `npm run dev` and try again.');
  }

  const result = await response.json().catch(() => null) as OtpApiResponse;
  if (!response.ok) {
    throw new Error(typeof result?.error === 'string' ? result.error : 'The email verification request failed. Try again.');
  }
  return { resendAfterSeconds: typeof result?.resendAfterSeconds === 'number' ? result.resendAfterSeconds : 0 };
}

export function getCurrentProfile(): Profile | null {
  const id = read<string | null>(keys.session, null);
  if (!id) return null;
  const account = readAccounts().find((item) => item.id === id && item.verified);
  if (!account) {
    localStorage.removeItem(keys.session);
    return null;
  }
  return profileOf(account);
}

export async function registerAccount(input: { fullName: string; email: string; phone: string; password: string }) {
  const email = input.email.trim().toLowerCase();
  const accounts = readAccounts();
  const existing = accounts.find((account) => account.email === email);
  if (existing?.verified) throw new Error('An account with this email already exists. Try signing in instead.');
  if (existing && await hashPassword(input.password, existing.salt) !== existing.passwordHash) {
    throw new Error('An unverified account already exists for this email. Use its original password to request another code.');
  }
  if (existing) return email;

  const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  const profile: Profile = {
    id: newId(), fullName: input.fullName.trim(), email, phone: input.phone.trim(), createdAt: new Date().toISOString(),
  };
  const account: StoredAccount = { ...profile, salt, passwordHash: await hashPassword(input.password, salt), verified: false };
  write(keys.accounts, [...accounts, account]);
  return email;
}

export async function requestRegistrationOtp(emailInput: string) {
  const email = emailInput.trim().toLowerCase();
  const account = readAccounts().find((item) => item.email === email && !item.verified);
  if (!account) throw new Error('No pending account was found for this email. Create an account first.');
  return otpRequest('/api/auth/send-otp', { email });
}

export async function resendRegistrationOtp(emailInput: string) {
  return requestRegistrationOtp(emailInput);
}

export async function verifyRegistrationOtp(emailInput: string, code: string): Promise<Profile> {
  const email = emailInput.trim().toLowerCase();
  const accounts = readAccounts();
  const index = accounts.findIndex((account) => account.email === email && !account.verified);
  if (index < 0) throw new Error('No pending account was found for this email. Create an account again.');

  await otpRequest('/api/auth/verify-otp', { email, code });
  const latestAccounts = readAccounts();
  const latestIndex = latestAccounts.findIndex((account) => account.email === email);
  if (latestIndex < 0) throw new Error('The local account could not be found. Please create it again.');
  latestAccounts[latestIndex] = { ...latestAccounts[latestIndex], verified: true };
  write(keys.accounts, latestAccounts);
  write(keys.session, latestAccounts[latestIndex].id);
  return profileOf(latestAccounts[latestIndex]);
}

export async function signIn(emailInput: string, password: string): Promise<Profile> {
  const email = emailInput.trim().toLowerCase();
  const account = readAccounts().find((item) => item.email === email);
  if (!account) throw new Error('No local demo account was found for that email. Create one to continue.');
  if (!account.verified) throw new Error('Verify your email with the code we sent before signing in. If needed, return to account creation to request a new code.');
  if (await hashPassword(password, account.salt) !== account.passwordHash) throw new Error('The email and password do not match.');
  write(keys.session, account.id);
  return profileOf(account);
}

export function signOut() {
  localStorage.removeItem(keys.session);
}

export function updateProfile(userId: string, changes: Pick<Profile, 'fullName' | 'phone'>): Profile {
  const accounts = readAccounts();
  const index = accounts.findIndex((account) => account.id === userId);
  if (index < 0) throw new Error('Demo account not found. Please sign in again.');
  accounts[index] = { ...accounts[index], fullName: changes.fullName.trim(), phone: changes.phone.trim() };
  write(keys.accounts, accounts);
  return profileOf(accounts[index]);
}

export async function changePassword(userId: string, currentPassword: string, nextPassword: string) {
  const accounts = readAccounts();
  const index = accounts.findIndex((account) => account.id === userId);
  if (index < 0 || await hashPassword(currentPassword, accounts[index].salt) !== accounts[index].passwordHash) {
    throw new Error('The current password is not correct.');
  }
  const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  accounts[index] = { ...accounts[index], salt, passwordHash: await hashPassword(nextPassword, salt) };
  write(keys.accounts, accounts);
}

export function listAppointments(userId: string) {
  return read<Appointment[]>(keys.appointments, []).filter((item) => item.userId === userId).sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
}
export function createAppointment(input: { userId: string; serviceId: string; serviceName: string; date: string; time: string }) {
  const booking: Appointment = {
    id: newId(), userId: input.userId, serviceId: input.serviceId, serviceName: input.serviceName,
    date: input.date, time: input.time, reference: `LUX-${new Date().getFullYear()}-${newId().replace(/-/g, '').slice(0, 7).toUpperCase()}`,
    status: 'Confirmed Demo', createdAt: new Date().toISOString(),
  };
  write(keys.appointments, [...read<Appointment[]>(keys.appointments, []), booking]);
  return booking;
}
export function updateAppointment(userId: string, appointmentId: string, changes: Partial<Pick<Appointment, 'date' | 'time' | 'status'>>) {
  const bookings = read<Appointment[]>(keys.appointments, []);
  const index = bookings.findIndex((item) => item.id === appointmentId && item.userId === userId);
  if (index < 0) throw new Error('Demo booking not found.');
  bookings[index] = { ...bookings[index], ...changes };
  write(keys.appointments, bookings);
  return bookings[index];
}

export function saveContactMessage(input: Omit<ContactMessage, 'id' | 'createdAt'>) {
  const message: ContactMessage = { ...input, id: newId(), createdAt: new Date().toISOString() };
  write(keys.contacts, [...read<ContactMessage[]>(keys.contacts, []), message]);
  return message;
}
export function createTransaction(input: Omit<DemoTransaction, 'id' | 'reference' | 'createdAt'>) {
  const transaction: DemoTransaction = {
    ...input, id: newId(), reference: `DEMO-${newId().replace(/-/g, '').slice(0, 10).toUpperCase()}`,
    createdAt: new Date().toISOString(),
  };
  write(keys.transactions, [...read<DemoTransaction[]>(keys.transactions, []), transaction]);
  return transaction;
}
export function listTransactions(userId: string) {
  return read<DemoTransaction[]>(keys.transactions, []).filter((item) => item.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export function recordDeletionRequest(userId: string) {
  write(keys.deletion, [...read<Array<{ userId: string; createdAt: string }>>(keys.deletion, []), { userId, createdAt: new Date().toISOString() }]);
}

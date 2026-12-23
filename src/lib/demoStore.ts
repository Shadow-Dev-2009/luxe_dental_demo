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

const keys = {
  accounts: 'luxe-us-demo-accounts-v1',
  session: 'luxe-us-demo-session-v1',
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

export function getCurrentProfile(): Profile | null {
  const id = read<string | null>(keys.session, null);
  if (!id) return null;
  const account = read<StoredAccount[]>(keys.accounts, []).find((item) => item.id === id && item.verified);
  if (!account) {
    localStorage.removeItem(keys.session);
    return null;
  }
  return profileOf(account);
}

export async function registerAccount(input: { fullName: string; email: string; phone: string; password: string }) {
  const email = input.email.trim().toLowerCase();
  const accounts = read<StoredAccount[]>(keys.accounts, []);
  if (accounts.some((account) => account.email === email)) throw new Error('An account with this email already exists. Try signing in instead.');
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = bytesToHex(saltBytes);
  const profile: Profile = {
    id: newId(), fullName: input.fullName.trim(), email, phone: input.phone.trim(), createdAt: new Date().toISOString(),
  };
  const account: StoredAccount = { ...profile, salt, passwordHash: await hashPassword(input.password, salt), verified: false };
  write(keys.accounts, [...accounts, account]);
  return email;
}

export async function verifyDemoOtp(emailInput: string, code: string): Promise<Profile> {
  if (code.trim() !== '123456') throw new Error('That demo code does not match. Use 123456 for this simulated flow.');
  const email = emailInput.trim().toLowerCase();
  const accounts = read<StoredAccount[]>(keys.accounts, []);
  const index = accounts.findIndex((account) => account.email === email);
  if (index < 0) throw new Error('No pending demo account was found. Please create an account again.');
  accounts[index] = { ...accounts[index], verified: true };
  write(keys.accounts, accounts);
  write(keys.session, accounts[index].id);
  return profileOf(accounts[index]);
}

export async function signIn(emailInput: string, password: string): Promise<Profile> {
  const email = emailInput.trim().toLowerCase();
  const account = read<StoredAccount[]>(keys.accounts, []).find((item) => item.email === email);
  if (!account) throw new Error('No demo account was found for that email. Create one to explore the local flow.');
  if (!account.verified) throw new Error('Finish the simulated verification step first. The demo code is 123456.');
  if (await hashPassword(password, account.salt) !== account.passwordHash) throw new Error('The email and password do not match.');
  write(keys.session, account.id);
  return profileOf(account);
}

export function signOut() {
  localStorage.removeItem(keys.session);
}

export function updateProfile(userId: string, changes: Pick<Profile, 'fullName' | 'phone'>): Profile {
  const accounts = read<StoredAccount[]>(keys.accounts, []);
  const index = accounts.findIndex((account) => account.id === userId);
  if (index < 0) throw new Error('Demo account not found. Please sign in again.');
  accounts[index] = { ...accounts[index], fullName: changes.fullName.trim(), phone: changes.phone.trim() };
  write(keys.accounts, accounts);
  return profileOf(accounts[index]);
}

export async function changePassword(userId: string, currentPassword: string, nextPassword: string) {
  const accounts = read<StoredAccount[]>(keys.accounts, []);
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

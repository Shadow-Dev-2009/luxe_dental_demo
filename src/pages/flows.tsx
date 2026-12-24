import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { services, formatUSD, clinic } from '../data';
import { useApp } from '../context';
import type { Appointment, DemoTransaction } from '../lib/demoStore';
import {
  registerAccount,
  requestRegistrationOtp,
  resendRegistrationOtp,
  verifyRegistrationOtp,
  signIn,
  signOut,
  updateProfile,
  changePassword,
  listAppointments,
  createAppointment,
  updateAppointment,
  listTransactions,
  createTransaction,
  recordDeletionRequest,
} from '../lib/demoStore';

type NoticeKind = 'success' | 'error' | 'info';
type PaymentMethod = 'card' | 'upi' | 'bank_transfer';
type PaymentOutcome = 'success' | 'failed' | 'cancelled';

const DEMO_NOTE = 'Email verification codes are sent through Resend. Profile, bookings, and simulated payments remain local demo data; no clinic or payment service is contacted.';
const TIME_SLOTS = ['9:00 AM', '10:00 AM', '11:00 AM', '1:00 PM', '2:00 PM', '3:00 PM', '4:00 PM'];
const PAYMENT_METHOD_LABELS: Record<PaymentMethod, DemoTransaction['method']> = { card: 'Card (demo)', upi: 'UPI (demo)', bank_transfer: 'Bank transfer (demo)' };
const PAYMENT_STATUS_LABELS: Record<PaymentOutcome, DemoTransaction['status']> = { success: 'Successful Demo', failed: 'Failed Demo', cancelled: 'Cancelled Demo' };

function friendlyError(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function localDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function Shell({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`shell ${className}`.trim()}>{children}</div>;
}

function Notice({ message, kind = 'info' }: { message: string; kind?: NoticeKind }) {
  if (!message) return null;
  return <p className={`form-${kind === 'error' ? 'error' : 'note'}`} role={kind === 'error' ? 'alert' : 'status'}>{message}</p>;
}

function PageHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <header className="flow-heading"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p><span className="demo-tag">Demo</span></header>;
}

function AuthFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Shell className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-main"><p className="eyebrow">{clinic.name}</p><h1 id="auth-title">{title}</h1>{children}</div>
      </section>
      <aside className="auth-aside"><span className="demo-tag">Local demo</span><h2>Care, on your terms.</h2><p>Explore a fictional premium dental experience. Your registration email is sent to Resend for one-time verification; profile and activity data stay in this browser.</p><p className="form-note">{DEMO_NOTE}</p></aside>
    </Shell>
  );
}

function DemoDisclaimer() {
  return <p className="form-note">{DEMO_NOTE} Do not enter financial credentials or sensitive medical information.</p>;
}

export function SignInPage() {
  const { setProfile, notify } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as { returnTo?: unknown } | null;
  const destination = typeof state?.returnTo === 'string' && state.returnTo.startsWith('/') && !state.returnTo.startsWith('//') ? state.returnTo : '/account';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const normalizedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || !password) {
      setError('Enter a valid email address and password.');
      return;
    }
    setLoading(true);
    try {
      const user = await signIn(normalizedEmail, password);
      setProfile(user);
      notify('Signed in to your local demo account.', 'success');
      navigate(destination, { replace: true });
    } catch (reason) {
      setError(friendlyError(reason));
    } finally {
      setLoading(false);
    }
  }

  return <AuthFrame title="Welcome back"><form className="form-stack" onSubmit={submit} noValidate>
    <label className="form-field">Email address<input type="email" name="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></label>
    <label className="form-field">Password<input type="password" name="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></label>
    <Notice message={error} kind="error" /><DemoDisclaimer />
    <button className="button button-primary" type="submit" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</button>
  </form><p>New here? <a href="/create-account" onClick={event => { event.preventDefault(); navigate('/create-account'); }}>Create an account</a></p></AuthFrame>;
}

export function RegisterPage() {
  const navigate = useNavigate();
  const { notify } = useApp();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    if (cleanName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || phone.trim().length < 7 || password.length < 8) {
      setError('Enter your name, a valid email, a phone number, and a password of at least 8 characters.');
      return;
    }
    if (!consent) {
      setError('Please confirm the local-demo privacy notice to continue.');
      return;
    }
    setLoading(true);
    try {
      const registeredEmail = await registerAccount({ fullName: cleanName, email: cleanEmail, phone: phone.trim(), password });
      const result = await requestRegistrationOtp(registeredEmail);
      notify('A verification code was sent to your email address.', 'success');
      navigate(`/verify?email=${encodeURIComponent(registeredEmail)}`, { state: { resendAfterSeconds: result.resendAfterSeconds } });
    } catch (reason) {
      setError(friendlyError(reason));
    } finally {
      setLoading(false);
    }
  }

  return <AuthFrame title="Create your account"><form className="form-stack" onSubmit={submit} noValidate>
    <label className="form-field">Full name<input autoComplete="name" required value={fullName} onChange={event => setFullName(event.target.value)} /></label>
    <label className="form-field">Email address<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></label>
    <label className="form-field">Phone number<input type="tel" autoComplete="tel" required value={phone} onChange={event => setPhone(event.target.value)} /></label>
    <label className="form-field">Password<input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={event => setPassword(event.target.value)} /><small>Use at least 8 characters.</small></label>
    <label className="form-field consent-field"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} /> I understand this fictional demo sends my email address to Resend for one-time verification; other account details are stored in this browser.</label>
    <Notice message={error} kind="error" /><DemoDisclaimer />
    <button className="button button-primary" type="submit" disabled={loading}>{loading ? 'Creating account…' : 'Create account'}</button>
  </form><p>Already registered? <a href="/sign-in" onClick={event => { event.preventDefault(); navigate('/sign-in'); }}>Sign in</a></p></AuthFrame>;
}

export function VerifyPage() {
  const { setProfile, notify } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const email = searchParams.get('email')?.trim() ?? '';
  const routeState = location.state as { resendAfterSeconds?: unknown } | null;
  const initialCooldown = typeof routeState?.resendAfterSeconds === 'number' && Number.isFinite(routeState.resendAfterSeconds)
    ? Math.max(0, Math.ceil(routeState.resendAfterSeconds)) : 0;
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(initialCooldown);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown(value => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!email || !/^\d{6}$/.test(code)) {
      setError('Enter the email from registration and the 6-digit code sent to you.');
      return;
    }
    setLoading(true);
    try {
      const user = await verifyRegistrationOtp(email, code);
      setProfile(user);
      notify('Your email is verified. The rest of your demo profile remains stored locally.', 'success');
      navigate('/account', { replace: true });
    } catch (reason) {
      setError(friendlyError(reason));
    } finally {
      setLoading(false);
    }
  }

  async function resendCode() {
    if (!email) return;
    setError('');
    setResending(true);
    try {
      const result = await resendRegistrationOtp(email);
      setResendCooldown(result.resendAfterSeconds);
      notify('A new verification code was sent to your email.', 'success');
    } catch (reason) {
      setError(friendlyError(reason));
    } finally {
      setResending(false);
    }
  }

  return <AuthFrame title="Verify your email"><div className="form-stack"><p>Enter the 6-digit code sent to your email address. It expires in 10 minutes.</p>{email ? <p className="form-note">Account email: <strong>{email}</strong></p> : <p className="form-note">No account email was provided. <a href="/create-account" onClick={event => { event.preventDefault(); navigate('/create-account'); }}>Create an account</a> to receive a code.</p>}<form className="form-stack" onSubmit={submit} noValidate>
    <label className="form-field">6-digit email code<input className="otp-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} /></label>
    <Notice message={error} kind="error" /><DemoDisclaimer /><button className="button button-primary" type="submit" disabled={loading || !email}>{loading ? 'Verifying…' : 'Verify email'}</button>
  </form><button className="button button-ghost" type="button" onClick={resendCode} disabled={!email || resending || resendCooldown > 0}>{resending ? 'Sending…' : resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}</button></div></AuthFrame>;
}

export function BookingPage() {
  const { profile, notify } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialServiceId = searchParams.get('service') ?? '';
  const [serviceId, setServiceId] = useState(initialServiceId);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [step, setStep] = useState<'choose' | 'review' | 'done'>('choose');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const selectedService = services.find(service => service.id === serviceId);

  function reviewBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!profile) {
      navigate('/sign-in', { state: { returnTo: `/book${serviceId ? `?service=${encodeURIComponent(serviceId)}` : ''}` } });
      return;
    }
    if (!selectedService || !date || date < localDateString() || !time) {
      setError('Choose a service, a valid future date, and an available time.');
      return;
    }
    setStep('review');
  }

  async function confirmBooking() {
    if (!profile || !selectedService) return;
    setLoading(true);
    setError('');
    try {
      const created = createAppointment({ userId: profile.id, serviceId: selectedService.id, serviceName: selectedService.name, date, time });
      setAppointment(created);
      setStep('done');
      notify('Appointment saved in this browser’s local demo storage.', 'success');
    } catch (reason) {
      setError(friendlyError(reason));
    } finally {
      setLoading(false);
    }
  }

  return <Shell className="booking-page"><PageHeading eyebrow="Appointments" title="Book a visit" description="Choose a service and a time that works for you." />
    <div className="booking-layout"><section className="booking-card">
      {step === 'done' && appointment ? <div className="booking-success" role="status"><h2>Appointment saved</h2><p>Your simulated booking is stored only in this browser.</p><p>Demo reference: <strong>{appointment.id}</strong></p><p>{appointment.serviceName} · {appointment.date} · {appointment.time}</p><button className="button button-primary" type="button" onClick={() => navigate('/account')}>View account</button></div> : step === 'review' ? <div><h2>Review your booking</h2><p>{selectedService?.name}</p><p>{date} at {time}</p><p>Contact: {profile?.fullName} · {profile?.phone} · {profile?.email}</p><Notice message={error} kind="error" /><DemoDisclaimer /><div className="form-actions"><button className="button button-ghost" type="button" onClick={() => setStep('choose')}>Back</button><button className="button button-primary" type="button" onClick={confirmBooking} disabled={loading}>{loading ? 'Saving…' : 'Confirm demo booking'}</button></div></div> : <form className="form-stack" onSubmit={reviewBooking}>
        <h2>Choose your service</h2><fieldset className="service-options"><legend>Available services</legend>{services.map(service => <label className="service-option" key={service.id}><input type="radio" name="service" value={service.id} checked={serviceId === service.id} onChange={() => setServiceId(service.id)} required /><span><strong>{service.name}</strong><span>{formatUSD(service.price)}</span></span></label>)}</fieldset>
        <label className="form-field">Preferred date<input type="date" min={localDateString()} required value={date} onChange={event => setDate(event.target.value)} /></label>
        <fieldset className="slot-grid"><legend>Available time</legend>{TIME_SLOTS.map(slot => <label className="slot-option" key={slot}><input type="radio" name="time" value={slot} checked={time === slot} onChange={() => setTime(slot)} required /><span>{slot}</span></label>)}</fieldset>
        {profile ? <div className="summary-card"><h3>Contact confirmation</h3><p>{profile.fullName}</p><p>{profile.email} · {profile.phone}</p><p className="form-note">We use your local demo profile details for this simulated booking only.</p></div> : <p className="form-note">Sign in to confirm contact details. No appointment is sent to a real clinic.</p>}
        <Notice message={error} kind="error" /><DemoDisclaimer /><button className="button button-primary" type="submit">Review booking</button>
      </form>}
    </section><aside className="summary-card"><h2>Visit details</h2><p>{clinic.name}</p><p>{clinic.address}</p><p className="form-note">Fictional clinic for demonstration only. Booking is not a real appointment and is not medical advice.</p></aside></div>
  </Shell>;
}

export function AccountPage() {
  const { profile, setProfile, notify } = useApp();
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [transactions, setTransactions] = useState<DemoTransaction[]>([]);
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [deleteRequested, setDeleteRequested] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.fullName);
    setPhone(profile.phone);
    setAppointments(listAppointments(profile.id));
    setTransactions(listTransactions(profile.id));
  }, [profile]);

  const today = localDateString();
  const upcoming = appointments.filter(item => item.date >= today && item.status !== 'Cancelled Demo');
  const previous = appointments.filter(item => item.date < today || item.status === 'Cancelled Demo');

  if (!profile) return <Shell className="account-page"><PageHeading eyebrow="Your space" title="Sign in to your account" description="Account details and demo records are kept separate by local demo profile." /><div className="account-panel"><p className="form-note">Only the signed-in local profile’s records are shown.</p><button className="button button-primary" type="button" onClick={() => navigate('/sign-in', { state: { returnTo: '/account' } })}>Sign in</button></div></Shell>;
  const currentProfile = profile;

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(''); setMessage('');
    if (fullName.trim().length < 2 || phone.trim().length < 7) { setError('Enter a name and valid phone number.'); return; }
    setLoading(true);
    try {
      const updated = updateProfile(currentProfile.id, { fullName: fullName.trim(), phone: phone.trim() });
      setProfile(updated); setMessage('Profile updated in local demo storage.'); notify('Profile saved locally.', 'success');
    } catch (reason) { setError(friendlyError(reason)); } finally { setLoading(false); }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setMessage('');
    if (!currentPassword || nextPassword.length < 8) { setError('Enter your current password and a new password of at least 8 characters.'); return; }
    setLoading(true);
    try {
      await changePassword(currentProfile.id, currentPassword, nextPassword);
      setCurrentPassword(''); setNextPassword(''); setMessage('Password changed in this browser’s local demo store.');
    } catch (reason) { setError(friendlyError(reason)); } finally { setLoading(false); }
  }

  function alterAppointment(appointmentId: string, changes: { date?: string; time?: string; status?: Appointment['status'] }) {
    setError(''); setMessage('');
    try {
      updateAppointment(currentProfile.id, appointmentId, changes);
      setAppointments(listAppointments(currentProfile.id));
      setMessage('Appointment updated in local demo storage.');
    } catch (reason) { setError(friendlyError(reason)); }
  }

  function reschedule(item: Appointment) {
    const nextDate = window.prompt('Choose a new date (YYYY-MM-DD):', item.date);
    if (!nextDate) return;
    if (nextDate < today || !/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) { setError('Enter a valid date today or later.'); return; }
    const nextTime = window.prompt('Choose a new time (for example, 10:00 AM):', item.time);
    if (!nextTime?.trim()) return;
    alterAppointment(item.id, { date: nextDate, time: nextTime.trim() });
  }

  function requestDeletion() {
    const confirmed = window.confirm('Record a local demo request to delete this profile’s demo data? This records a request only; it does not erase your browser data automatically.');
    if (!confirmed) return;
    try { recordDeletionRequest(currentProfile.id); setDeleteRequested(true); setMessage('Deletion request recorded locally. This demo does not automatically erase stored browser data.'); }
    catch (reason) { setError(friendlyError(reason)); }
  }

  function doSignOut() { signOut(); setProfile(null); navigate('/sign-in', { replace: true }); }

  return <Shell className="account-page"><PageHeading eyebrow="Your space" title={`Hello, ${profile.fullName}`} description="Manage your demo profile, appointments, and simulated transactions." />
    <div className="account-layout"><nav className="account-nav" aria-label="Account sections"><a href="#profile">Profile</a><a href="#appointments">Appointments</a><a href="#transactions">Transactions</a><a href="#security">Security</a></nav>
      <div className="account-content"><Notice message={error} kind="error" /><Notice message={message} />
        <section className="account-panel" id="profile"><h2>Profile details</h2><form className="form-stack" onSubmit={saveProfile}><label className="form-field">Full name<input autoComplete="name" value={fullName} onChange={event => setFullName(event.target.value)} required /></label><label className="form-field">Email address<input type="email" value={profile.email} readOnly /></label><label className="form-field">Phone number<input type="tel" autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} required /></label><button className="button button-primary" type="submit" disabled={loading}>Save profile</button></form></section>
        <section className="account-panel" id="appointments"><h2>Appointments</h2>{upcoming.length ? upcoming.map(item => <article className="account-row" key={item.id}><div><h3>{item.serviceName}</h3><p>{item.date} · {item.time}</p><small>Demo reference: {item.id} · {item.status}</small></div><div className="form-actions"><button className="button button-ghost" type="button" onClick={() => reschedule(item)}>Reschedule</button><button className="button button-ghost" type="button" onClick={() => alterAppointment(item.id, { status: 'Cancelled Demo' })}>Cancel</button></div></article>) : <p>No upcoming demo appointments.</p>}{previous.length > 0 && <><h3>Previous / cancelled</h3>{previous.map(item => <article className="account-row" key={item.id}><div><strong>{item.serviceName}</strong><p>{item.date} · {item.time} · {item.status}</p></div></article>)}</>}</section>
        <section className="account-panel" id="transactions"><h2>Demo transactions</h2>{transactions.length ? transactions.map(item => <article className="account-row" key={item.id}><div><strong>{formatUSD(item.amount)}</strong><p>{item.method} · {item.status}</p><small>Demo transaction: {item.id}</small></div></article>) : <p>No saved demo transactions yet.</p>}<p className="form-note">Transactions are illustrative records only. No payment is collected.</p></section>
        <section className="account-panel" id="security"><h2>Security &amp; data</h2><form className="security-form form-stack" onSubmit={savePassword}><label className="form-field">Current password<input type="password" autoComplete="current-password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} required /></label><label className="form-field">New password<input type="password" autoComplete="new-password" minLength={8} value={nextPassword} onChange={event => setNextPassword(event.target.value)} required /></label><button className="button button-primary" type="submit" disabled={loading}>Change password locally</button></form><div className="account-row"><div><h3>Request deletion</h3><p>This records a request in local demo storage; it does not remove data automatically.</p></div><button className="button button-ghost" type="button" onClick={requestDeletion} disabled={deleteRequested}>{deleteRequested ? 'Request recorded' : 'Record request'}</button></div><DemoDisclaimer /></section>
        <button className="button button-ghost" type="button" onClick={doSignOut}>Sign out</button>
      </div>
    </div>
  </Shell>;
}

export function PaymentPage() {
  const { profile, notify } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedAppointmentId = searchParams.get('appointment') ?? '';
  const [appointments] = useState<Appointment[]>(() => profile ? listAppointments(profile.id).filter(item => item.status !== 'Cancelled Demo') : []);
  const [appointmentId, setAppointmentId] = useState(requestedAppointmentId || appointments[0]?.id || '');
  const [method, setMethod] = useState<PaymentMethod>('card');
  const [outcome, setOutcome] = useState<PaymentOutcome>('success');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const appointment = appointments.find(item => item.id === appointmentId);
  const service = services.find(item => item.id === appointment?.serviceId);
  const amount = service?.price ?? (services[0]?.price ?? 0);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('');
    if (!profile) { navigate('/sign-in', { state: { returnTo: `/payment${appointmentId ? `?appointment=${encodeURIComponent(appointmentId)}` : ''}` } }); return; }
    if (!appointment) { setError('Choose one of your own saved demo appointments before continuing.'); return; }
    setLoading(true);
    try {
      const transaction = createTransaction({ userId: profile.id, appointmentId: appointment.id, amount, method: PAYMENT_METHOD_LABELS[method], status: PAYMENT_STATUS_LABELS[outcome] });
      notify('Simulated transaction saved locally. No payment provider was contacted.', 'info');
      navigate(`/payment-result?transaction=${encodeURIComponent(transaction.id)}`);
    } catch (reason) { setError(friendlyError(reason)); } finally { setLoading(false); }
  }

  return <Shell className="payment-page"><PageHeading eyebrow="Secure checkout · simulated" title="Payment demo" description="Select a demo method and outcome to preview the local-only payment flow." />
    <div className="booking-layout"><form className="booking-card form-stack" onSubmit={submit}><fieldset className="payment-methods"><legend>Payment method</legend>{(['card', 'upi', 'bank_transfer'] as const).map(value => <label className="payment-method" key={value}><input type="radio" name="method" value={value} checked={method === value} onChange={() => setMethod(value)} /><span>{PAYMENT_METHOD_LABELS[value]}</span></label>)}</fieldset>
      {appointments.length > 1 && <label className="form-field">Appointment<select value={appointmentId} onChange={event => setAppointmentId(event.target.value)}>{appointments.map(item => <option value={item.id} key={item.id}>{item.serviceName} · {item.date}</option>)}</select></label>}
      <label className="form-field">Simulated result<select value={outcome} onChange={event => setOutcome(event.target.value as PaymentOutcome)}><option value="success">Success</option><option value="failed">Failure</option><option value="cancelled">Cancelled</option></select><small>This selector simulates the result; it does not contact a payment service.</small></label>
      <div className="payment-banner"><strong>No real payment</strong><p>Do not enter card numbers, CVV, UPI PIN, bank credentials, or other financial information. No credentials are requested or collected.</p></div>
      <Notice message={error} kind="error" /><button className="button button-primary" type="submit" disabled={loading}>{loading ? 'Saving demo…' : 'Continue with simulated payment'}</button>
    </form><aside className="summary-card"><h2>Order summary</h2>{appointment ? <><p>{appointment.serviceName}</p><p>{appointment.date} · {appointment.time}</p><p>Demo appointment: {appointment.id}</p></> : <p>No saved appointment selected. Create a demo appointment first.</p>}<p className="summary-amount">Illustrative amount <strong>{formatUSD(amount)}</strong></p><p className="form-note">Fictional estimate only—not a quote or charge.</p><DemoDisclaimer /></aside></div>
  </Shell>;
}

export function PaymentResultPage() {
  const { profile } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const transactionId = searchParams.get('transaction') ?? '';
  const transaction = useMemo(() => profile && transactionId ? listTransactions(profile.id).find(item => item.id === transactionId) ?? null : null, [profile, transactionId]);

  return <Shell className="payment-result"><PageHeading eyebrow="Payment demo" title="Transaction result" description="This page displays only a matching transaction saved for the signed-in local profile." />
    <section className="account-panel">{!profile ? <><p>Please sign in to view this browser-local transaction record.</p><button className="button button-primary" type="button" onClick={() => navigate('/sign-in', { state: { returnTo: `/payment-result?transaction=${encodeURIComponent(transactionId)}` } })}>Sign in</button></> : !transaction ? <><h2>Record not found</h2><p>No matching demo transaction was found for this account. Other profiles’ records are not displayed.</p></> : <><h2>{transaction.status === 'Successful Demo' ? 'Simulated success' : transaction.status === 'Failed Demo' ? 'Simulated failure' : 'Simulated cancellation'}</h2><p className="payment-banner">No money was collected and no payment provider was contacted.</p><dl className="summary-card"><div className="account-row"><dt>Demo reference</dt><dd>{transaction.id}</dd></div><div className="account-row"><dt>Amount</dt><dd>{formatUSD(transaction.amount)}</dd></div><div className="account-row"><dt>Method</dt><dd>{transaction.method}</dd></div><div className="account-row"><dt>Result</dt><dd>{transaction.status}</dd></div></dl></>}<button className="button button-ghost" type="button" onClick={() => navigate('/account')}>Back to account</button></section>
  </Shell>;
}

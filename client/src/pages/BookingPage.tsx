import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock3 } from "lucide-react";
import { supabase, type Appointment, type ClinicSettings, type Provider, type Service } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { formatDateLong, formatTime, todayISO, addDaysISO, newIdempotencyKey, type Slot } from "@/lib/utils";
import { bookingErrorMessage, getAvailableSlots, normalizeSlotRows, releaseHold } from "@/lib/scheduling";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LoginRequiredModal, BookingConfirmationModal } from "@/components/account-modals";
import { DisplayPrice } from "@/components/shared";
import PhoneInput from "@/components/PhoneInput";
import { formatPhoneDisplay, splitStoredPhone, isValidPhone } from "@/lib/international";

const STEPS = ["Service", "Date & Time", "Your Details", "Review"];

type Draft = {
  serviceId: string; providerId: string; date: string; slot: Slot | null;
  name: string; email: string; phone: string; notes: string;
};

export default function BookingPage({ preselectServiceId, onPreselectUsed, openAccount }: {
  preselectServiceId?: string; onPreselectUsed: () => void; openAccount: () => void;
}) {
  const { user, profile } = useAuth();
  const [, navigate] = useLocation();
  const [step, setStep] = useState(0);
  const [services, setServices] = useState<Service[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [holdId, setHoldId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({
    serviceId: "", providerId: "any", date: todayISO(), slot: null,
    name: "", email: "", phone: "", notes: "",
  });
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsNote, setSlotsNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<Appointment | null>(null);
  const [idemKey, setIdemKey] = useState(() => newIdempotencyKey());

  // Load catalogue + settings once.
  useEffect(() => {
    (async () => {
      const [s, p, st] = await Promise.all([
        supabase.from("services").select("*").eq("is_active", true).order("sort_order"),
        supabase.from("providers").select("*").eq("is_active", true).order("sort_order"),
        supabase.from("clinic_settings").select("*").eq("singleton_key", "main").maybeSingle(),
      ]);
      setServices((s.data ?? []) as Service[]);
      setProviders((p.data ?? []) as Provider[]);
      setSettings((st.data as ClinicSettings) ?? null);
      const saved = sessionStorage.getItem("dentalcare.booking.selection");
      if (saved) try { const v = JSON.parse(saved) as {serviceId?:string; providerId?:string; date?:string; start?:string}; setDraft(d => ({...d, serviceId:v.serviceId ?? d.serviceId, providerId:v.providerId ?? d.providerId, date:v.date ?? d.date})); if (v.serviceId) setStep(1); } catch { sessionStorage.removeItem("dentalcare.booking.selection"); }
    })();
  }, []);

  // Preselect from Services/Home cards + honour ?service= deep links.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("service");
    const wanted = preselectServiceId || fromUrl;
    if (wanted && services.length > 0) {
      if (services.some((s) => s.id === wanted)) {
        setDraft((d) => ({ ...d, serviceId: wanted, slot: null }));
        setStep(1);
      }
      if (preselectServiceId) onPreselectUsed();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectServiceId, services.length]);

  // Prefill identity from the signed-in profile.
  useEffect(() => {
    if (user) {
      setDraft((d) => ({
        ...d,
        name: d.name || profile?.full_name || "",
        email: d.email || user.email || "",
        phone: d.phone || profile?.phone || "",
      }));
    }
  }, [user?.id, profile?.full_name, profile?.phone]);

  const service = services.find((s) => s.id === draft.serviceId) ?? null;
  const duration = service?.duration_minutes ?? settings?.appointment_duration_minutes ?? 30;
  const maxDate = settings ? addDaysISO(todayISO(), settings.advance_booking_days) : undefined;

  // Load slots whenever date/service/provider changes (step 2).
  useEffect(() => {
    if (step !== 1 || !service) return;
    let cancelled = false;
    (async () => {
      setSlotsLoading(true); setSlotsNote(null);
      const providerId = draft.providerId === "any" ? null : draft.providerId;
      let computed: Slot[] = [];
      try { computed = normalizeSlotRows(await getAvailableSlots(service.id, draft.date, providerId), !providerId); }
      catch (e) { setSlotsNote(bookingErrorMessage(e as {message?:string; code?:string})); }
      if (cancelled) return;
      setSlots(computed);
      const saved = sessionStorage.getItem("dentalcare.booking.selection");
      if (saved) try { const v=JSON.parse(saved) as {start?:string}; const chosen=computed.find(x=>x.start===v.start); if(chosen) setDraft(d=>({...d,slot:chosen})); sessionStorage.removeItem("dentalcare.booking.selection"); } catch { sessionStorage.removeItem("dentalcare.booking.selection"); }
      if (computed.length === 0) setSlotsNote((n) => n ?? "No free slots on this date — try another day or provider.");
      setSlotsLoading(false);
    })();
    return () => { cancelled = true; };
  }, [step, draft.date, draft.serviceId, draft.providerId, duration]);

  const changeSelection = (patch: Partial<Draft>) => {
    if (holdId) { void releaseHold(holdId); setHoldId(null); }
    setDraft(d => ({...d, ...patch, slot: null}));
  };
  const proceedToDetails = async () => {
    if (!draft.slot || !service) return;
    if (user) {
      setBusy(true);
      const {data,error:err}=await supabase.rpc("create_appointment_hold", {p_service_id:service.id,p_provider_id:draft.slot.providerId,p_appointment_date:draft.date,p_start_time:draft.slot.start.slice(0,5),p_idempotency_key:idemKey});
      setBusy(false);
      if (err) { setError(bookingErrorMessage(err)); return; }
      const row=Array.isArray(data)?data[0]:data; setHoldId((row as {id:string}).id);
    }
    setError(null); setStep(2);
  };

  const validateDetails = (): boolean => {
    if (draft.name.trim().length < 2) { setError("Please enter your full name."); return false; }
    if (!/^\S+@\S+\.\S+$/.test(draft.email)) { setError("Please enter a valid email address."); return false; }
    if (draft.phone.trim()) { const sp = splitStoredPhone(draft.phone); if (!isValidPhone(sp.country.dial, sp.national)) { setError("Please enter a valid phone number for the selected country, or leave it blank."); return false; } }
    setError(null);
    return true;
  };

  const submit = async () => {
    setError(null);
    if (!user) {
      sessionStorage.setItem("dentalcare.booking.selection", JSON.stringify({serviceId:draft.serviceId,providerId:draft.slot?.providerId ?? draft.providerId,date:draft.date,start:draft.slot?.start ?? null}));
      setLoginOpen(true); return;
    }
    if (!service || !draft.slot) { setError("Please choose a service and time slot."); return; }
    if (!validateDetails()) { setStep(2); return; }
    setBusy(true);
    const { data, error: err } = await supabase.rpc("create_appointment", {
      p_service_id: service.id,
      p_provider_id: draft.slot.providerId,
      p_appointment_date: draft.date,
      p_start_time: draft.slot.start.slice(0, 5),
      p_end_time: draft.slot.end.slice(0, 5),
      p_notes: draft.notes.trim() || null,
      p_idempotency_key: idemKey,
    });
    setBusy(false);
    if (err) {
      const message = bookingErrorMessage(err); setError(message); toast.error(message);
      return;
    }
    const appt = data as Appointment;
    // Attach service name for the confirmation display.
    setConfirmation({ ...appt, services: { name: service.name, duration_minutes: service.duration_minutes } });
    toast.success("Appointment requested successfully.");
  };

  const providerName = useMemo(() => {
    if (draft.providerId === "any") return draft.slot?.providerName ?? "First available";
    return providers.find((p) => p.id === draft.providerId)?.full_name ?? "—";
  }, [draft.providerId, providers]);

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Book an appointment</p>
      <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight text-zinc-900">Book Appointment</h1>
      <p className="mt-2 text-sm text-zinc-500">Four quick steps. Your slot is checked again by our server when you confirm, so it can&apos;t be double-booked.</p>

      {/* Stepper */}
      <ol className="mt-8 flex items-center gap-2" aria-label="Booking progress">
        {STEPS.map((label, i) => (
          <li key={label} className="flex flex-1 items-center gap-2 last:flex-none">
            <button onClick={() => { if (i < step) setStep(i); }} className="flex items-center gap-2" aria-current={step === i ? "step" : undefined}>
              <span className={i < step ? "flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white" : i === step ? "flex h-8 w-8 items-center justify-center rounded-full bg-teal-800 text-sm font-bold text-white" : "flex h-8 w-8 items-center justify-center rounded-full border border-zinc-300 bg-white text-sm font-semibold text-zinc-500"}>
                {i < step ? "✓" : i + 1}
              </span>
              <span className={i === step ? "hidden text-sm font-semibold text-zinc-900 sm:block" : "hidden text-sm font-medium text-zinc-500 sm:block"}>{label}</span>
            </button>
            {i < STEPS.length - 1 && <span className={i < step ? "h-0.5 flex-1 bg-emerald-500" : "h-0.5 flex-1 bg-zinc-200"} aria-hidden />}
          </li>
        ))}
      </ol>

      <div className="mt-8 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        {error && <p role="alert" className="mb-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

        {step === 0 && (
          <div className="space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-zinc-900">1 · Choose a service</h2>
            {services.length === 0 ? <div className="space-y-2"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div> : (
              <div className="space-y-2" role="radiogroup" aria-label="Services">
                {services.map((s) => (
                  <button key={s.id} role="radio" aria-checked={draft.serviceId === s.id}
                    onClick={() => changeSelection({ serviceId: s.id })}
                    className={draft.serviceId === s.id ? "flex w-full items-center justify-between gap-3 rounded-2xl border-2 border-teal-700 bg-teal-50 px-4 py-3.5 text-left" : "flex w-full items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3.5 text-left hover:border-teal-400"}>
                    <span>
                      <span className="block font-semibold text-zinc-900">{s.name}</span>
                      <span className="mt-0.5 flex items-center gap-1 text-xs text-zinc-500"><Clock3 className="h-3.5 w-3.5" /> {s.duration_minutes} minutes{s.category ? ` · ${s.category}` : ""}</span>
                    </span>
                    <span className="text-right"><span className="block font-bold text-zinc-900"><DisplayPrice amount={s.price} fromCurrency={s.currency} /></span>{draft.serviceId === s.id && <span className="text-xs font-semibold text-teal-700">Selected</span>}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex justify-end pt-2">
              <Button disabled={!draft.serviceId} onClick={() => { setError(null); setStep(1); }}>Continue <ArrowRight className="ml-2 h-4 w-4" /></Button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-zinc-900">2 · Pick a date &amp; time</h2>
            <p className="text-sm text-zinc-500">{service?.name} · {duration} minutes · <DisplayPrice amount={service?.price} fromCurrency={service?.currency} /></p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="bk-date">Appointment date</Label>
                <Input id="bk-date" type="date" value={draft.date} min={todayISO()} max={maxDate} onChange={(e) => changeSelection({ date: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bk-provider">Preferred provider</Label>
                <Select value={draft.providerId} onValueChange={(v) => changeSelection({ providerId: v })}>
                  <SelectTrigger id="bk-provider"><SelectValue placeholder="First available" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">First available</SelectItem>
                    {providers.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name}{p.title ? ` — ${p.title}` : ""}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium text-zinc-900">{formatDateLong(draft.date)}</p>
              {slotsLoading ? (
                <div className="flex flex-wrap gap-2"><Skeleton className="h-10 w-24 rounded-full" /><Skeleton className="h-10 w-24 rounded-full" /><Skeleton className="h-10 w-24 rounded-full" /><Skeleton className="h-10 w-24 rounded-full" /></div>
              ) : slots.length === 0 ? (
                <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{slotsNote ?? "No slots available for this date."}</p>
              ) : (
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Available times">
                  {slots.map((s) => (
                    <button key={s.start} role="radio" aria-checked={draft.slot?.start === s.start} onClick={() => { if (holdId) { void releaseHold(holdId); setHoldId(null); } setDraft((d) => ({ ...d, slot: s })); }}
                      className={draft.slot?.start === s.start ? "rounded-full bg-teal-800 px-4 py-2 text-sm font-semibold text-white shadow-sm" : "rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:border-teal-600"}>
                      {s.label}{draft.providerId === "any" ? ` · ${s.providerName}` : ""}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex items-center justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(0)}><ArrowLeft className="mr-2 h-4 w-4" /> Back</Button>
              <Button disabled={!draft.slot || busy} onClick={() => void proceedToDetails()}>{busy ? "Reserving…" : "Continue"} <ArrowRight className="ml-2 h-4 w-4" /></Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-zinc-900">3 · Your details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="bk-name">Full name *</Label><Input id="bk-name" autoComplete="name" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} placeholder="Your full name" /></div>
              <div className="space-y-1.5"><Label htmlFor="bk-phone">Phone number</Label><PhoneInput id="bk-phone" value={draft.phone} onChange={(v) => setDraft((d) => ({ ...d, phone: v }))} /></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="bk-email">Email address *</Label><Input id="bk-email" type="email" autoComplete="email" value={draft.email} onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))} placeholder="you@example.com" /></div>
            <div className="space-y-1.5">
              <Label htmlFor="bk-notes">Notes for the clinic <span className="font-normal text-zinc-400">(optional)</span></Label>
              <Textarea id="bk-notes" rows={3} value={draft.notes} onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))} placeholder="Anything we should know before your visit?" />
            </div>
            {!user && <p className="rounded-xl bg-teal-50 px-4 py-3 text-sm text-teal-900">You’ll be asked to sign in on the next step — your selections stay saved.</p>}
            <div className="flex items-center justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(1)}><ArrowLeft className="mr-2 h-4 w-4" /> Back</Button>
              <Button onClick={() => { if (validateDetails()) { setError(null); setStep(3); } }}>Review booking <ArrowRight className="ml-2 h-4 w-4" /></Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-zinc-900">4 · Review &amp; confirm</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-2xl bg-zinc-50 p-4"><dt className="text-xs uppercase tracking-wide text-zinc-500">Service</dt><dd className="mt-1 font-semibold text-zinc-900">{service?.name}</dd></div>
              <div className="rounded-2xl bg-zinc-50 p-4"><dt className="text-xs uppercase tracking-wide text-zinc-500">Price</dt><dd className="mt-1 font-semibold text-zinc-900"><DisplayPrice amount={service?.price} fromCurrency={service?.currency} /> <span className="font-normal text-zinc-400">· {duration} min</span></dd></div>
              <div className="rounded-2xl bg-zinc-50 p-4"><dt className="text-xs uppercase tracking-wide text-zinc-500">Date</dt><dd className="mt-1 font-semibold text-zinc-900">{formatDateLong(draft.date)}</dd></div>
              <div className="rounded-2xl bg-zinc-50 p-4"><dt className="text-xs uppercase tracking-wide text-zinc-500">Time</dt><dd className="mt-1 font-semibold text-zinc-900">{draft.slot ? `${formatTime(draft.slot.start)} – ${formatTime(draft.slot.end)}` : "—"}</dd></div>
              <div className="rounded-2xl bg-zinc-50 p-4"><dt className="text-xs uppercase tracking-wide text-zinc-500">Provider</dt><dd className="mt-1 font-semibold text-zinc-900">{draft.slot?.providerName ?? providerName}</dd></div>
              <div className="rounded-2xl bg-zinc-50 p-4"><dt className="text-xs uppercase tracking-wide text-zinc-500">Patient</dt><dd className="mt-1 font-semibold text-zinc-900">{draft.name}<span className="block text-xs font-normal text-zinc-500">{draft.email}{draft.phone ? ` · ${formatPhoneDisplay(draft.phone)}` : ""}</span></dd></div>
            </dl>
            {draft.notes && <p className="text-sm text-zinc-600"><span className="font-medium text-zinc-900">Notes:</span> {draft.notes}</p>}
            <p className="flex items-start gap-2 rounded-xl bg-zinc-50 px-4 py-3 text-xs leading-relaxed text-zinc-500">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              Availability and price are verified on the server at confirmation. If this slot was just taken, we’ll tell you right away — nothing is charged or confirmed without your review. Converted prices are approximate; the clinic&rsquo;s listed price is final.
            </p>
            <div className="flex items-center justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(2)} disabled={busy}><ArrowLeft className="mr-2 h-4 w-4" /> Back</Button>
              <Button onClick={() => void submit()} disabled={busy}>{busy ? "Confirming…" : user ? "Confirm Appointment" : "Sign in to Confirm"}</Button>
            </div>
          </div>
        )}
      </div>

      <LoginRequiredModal open={loginOpen} onClose={() => setLoginOpen(false)} />
      <BookingConfirmationModal appt={confirmation} open={!!confirmation}
        onClose={() => { setConfirmation(null); navigate("/"); if (holdId) void releaseHold(holdId); }}
        onViewBookings={() => { setConfirmation(null); openAccount(); }} />
    </main>
  );
}

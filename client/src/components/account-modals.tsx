import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import { CalendarDays, Clock, IndianRupee, UserRound } from "lucide-react";
import { supabase, type Appointment, type Service } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { formatDateLong, formatDateShort, formatTime, todayISO, dayOfWeek, computeSlots, STATUS_LABEL } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusBadge, EmptyState, ConfirmDialog, DisplayPrice } from "./shared";
import PhoneInput from "./PhoneInput";
import { formatPhoneDisplay } from "@/lib/international";

const APPT_SELECT = "*, services(name, duration_minutes), providers(full_name)";

export function useMyAppointments(enabled: boolean) {
  const { user } = useAuth();
  const [items, setItems] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!user) return;
    setLoading(true); setError(null);
    const { data, error: err } = await supabase.from("appointments").select(APPT_SELECT)
      .eq("patient_id", user.id).order("appointment_date", { ascending: false }).limit(100);
    if (err) setError(err.message); else setItems((data ?? []) as Appointment[]);
    setLoading(false);
  };

  useEffect(() => { if (enabled && user) void load(); }, [enabled, user?.id]);
  return { items, loading, error, reload: load, setItems };
}

export function MyAccountModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, profile, signOut, refreshProfile } = useAuth();
  const [, navigate] = useLocation();
  const { items, loading, error, reload } = useMyAppointments(open);
  const [view, setView] = useState<"account" | "bookings" | "edit">("account");
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);

  // edit profile state
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  useEffect(() => {
    if (open) { setView("account"); setSelected(null); setRescheduleTarget(null); }
    if (profile) { setEditName(profile.full_name ?? ""); setEditPhone(profile.phone ?? ""); }
  }, [open, profile?.full_name, profile?.phone]);

  const filtered = useMemo(() => {
    if (filter === "all") return items;
    if (filter === "upcoming") return items.filter((a) => (a.status === "pending" || a.status === "confirmed") && a.appointment_date >= todayISO());
    return items.filter((a) => a.status === filter);
  }, [items, filter]);

  const saveProfile = async () => {
    if (!user) return;
    if (!editName.trim()) { toast.error("Full name is required."); return; }
    setBusy(true);
    const { error: err } = await supabase.from("profiles").update({ full_name: editName.trim(), phone: editPhone.trim() || null }).eq("id", user.id);
    setBusy(false);
    if (err) { toast.error(err.message); return; }
    toast.success("Profile updated."); await refreshProfile(); setView("account");
  };

  const doCancel = async () => {
    if (!cancelTarget) return;
    setBusy(true);
    const { error: err } = await supabase.from("appointments")
      .update({ status: "cancelled", cancellation_reason: cancelReason.trim() || null })
      .eq("id", cancelTarget.id).eq("patient_id", user!.id);
    setBusy(false);
    if (err) { toast.error(err.message); return; }
    toast.success("Appointment cancelled."); setCancelTarget(null); setCancelReason(""); setSelected(null); await reload();
  };

  const canCancel = (a: Appointment) => (a.status === "pending" || a.status === "confirmed") && a.appointment_date >= todayISO();
  const canReschedule = canCancel;

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{view === "edit" ? "Edit Profile" : view === "bookings" ? "My Bookings" : "My Account"}</DialogTitle>
            <DialogDescription>
              {view === "account" && "Your profile and appointments."}
              {view === "bookings" && "All your appointments. Tap one for details."}
              {view === "edit" && "Update your name and phone number. Your email comes from your sign-in account."}
            </DialogDescription>
          </DialogHeader>

          {view === "account" && (
            <div className="space-y-5">
              <div className="flex items-start gap-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-800 text-lg font-bold text-white">{(profile?.full_name || user?.email || "U").charAt(0).toUpperCase()}</span>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-zinc-900">{profile?.full_name || "—"}</p>
                  <p className="truncate text-sm text-zinc-500">{user?.email}</p>
                  <p className="text-sm text-zinc-500">{profile?.phone ? formatPhoneDisplay(profile.phone) : "No phone added"}</p>
                  <p className="mt-1 text-xs uppercase tracking-wide text-teal-700">{profile?.role === "admin" ? "Administrator" : "Patient account"}</p>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <Button variant="outline" onClick={() => setView("edit")}><UserRound className="mr-2 h-4 w-4" /> Edit Profile</Button>
                <Button variant="outline" onClick={() => setView("bookings")}><CalendarDays className="mr-2 h-4 w-4" /> My Bookings ({items.length})</Button>
                <Button variant="outline" onClick={async () => { await signOut(); onClose(); toast.success("Signed out."); navigate("/"); }}>Sign Out</Button>
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-zinc-900">Upcoming appointments</h3>
                {loading ? <div className="space-y-2"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>
                  : error ? <p className="text-sm text-rose-600">{error}</p>
                  : items.filter((a) => (a.status === "pending" || a.status === "confirmed") && a.appointment_date >= todayISO()).length === 0 ? (
                    <p className="text-sm text-zinc-500">No upcoming appointments. <Link href="/booking" onClick={onClose} className="font-medium text-teal-800 underline">Book one now</Link>.</p>
                  ) : (
                    <div className="space-y-2">
                      {items.filter((a) => (a.status === "pending" || a.status === "confirmed") && a.appointment_date >= todayISO()).slice(0, 3).map((a) => (
                        <button key={a.id} onClick={() => { setSelected(a); }} className="flex w-full items-center justify-between rounded-xl border border-zinc-200 bg-white px-4 py-3 text-left hover:border-teal-300">
                          <span><span className="block text-sm font-semibold">{a.services?.name}</span><span className="text-xs text-zinc-500">{formatDateShort(a.appointment_date)} · {formatTime(a.start_time)}</span></span>
                          <StatusBadge status={a.status} />
                        </button>
                      ))}
                    </div>
                  )}
              </div>
            </div>
          )}

          {view === "edit" && (
            <div className="space-y-4">
              <div className="space-y-1.5"><Label htmlFor="edit-name">Full name</Label><Input id="edit-name" value={editName} onChange={(e) => setEditName(e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="edit-email">Email</Label><Input id="edit-email" value={user?.email ?? ""} disabled /></div>
              <div className="space-y-1.5"><Label htmlFor="edit-phone">Phone number</Label><PhoneInput id="edit-phone" value={editPhone} onChange={setEditPhone} /></div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setView("account")} disabled={busy}>Cancel</Button>
                <Button onClick={() => void saveProfile()} disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button>
              </DialogFooter>
            </div>
          )}

          {view === "bookings" && !selected && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter bookings">
                {["all", "upcoming", "pending", "confirmed", "completed", "cancelled", "rejected"].map((f) => (
                  <button key={f} onClick={() => setFilter(f)} className={filter === f ? "rounded-full bg-teal-800 px-3.5 py-1.5 text-xs font-semibold text-white" : "rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"}>
                    {f === "all" ? "All" : f === "upcoming" ? "Upcoming" : STATUS_LABEL[f]}
                  </button>
                ))}
              </div>
              {loading ? <div className="space-y-2"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>
                : error ? <p className="text-sm text-rose-600">{error}</p>
                : filtered.length === 0 ? (
                  <EmptyState title="No bookings here" body="You have no appointments matching this filter yet." action={<Link href="/booking" onClick={onClose}><Button>Book an appointment</Button></Link>} />
                ) : (
                  <div className="space-y-2">
                    {filtered.map((a) => (
                      <button key={a.id} onClick={() => setSelected(a)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-left hover:border-teal-300">
                        <span><span className="block text-sm font-semibold text-zinc-900">{a.services?.name ?? "Appointment"}</span><span className="text-xs text-zinc-500">{formatDateShort(a.appointment_date)} · {formatTime(a.start_time)} – {formatTime(a.end_time)}</span></span>
                        <StatusBadge status={a.status} />
                      </button>
                    ))}
                  </div>
                )}
            </div>
          )}

          {selected && view === "bookings" && (
            <div className="space-y-4">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">Booking ID</dt><dd className="mt-1 break-all font-mono text-xs">{selected.id}</dd></div>
                <div className="rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">Status</dt><dd className="mt-1"><StatusBadge status={selected.status} /></dd></div>
                <div className="rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">Service</dt><dd className="mt-1 font-medium">{selected.services?.name ?? "—"}</dd></div>
                <div className="rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">Price</dt><dd className="mt-1 font-medium"><DisplayPrice amount={selected.price_snapshot} fromCurrency={selected.currency} /></dd></div>
                <div className="rounded-xl bg-zinc-50 p-3"><dt className="flex items-center gap-1 text-xs uppercase tracking-wide text-zinc-500"><CalendarDays className="h-3.5 w-3.5" /> Date</dt><dd className="mt-1 font-medium">{formatDateLong(selected.appointment_date)}</dd></div>
                <div className="rounded-xl bg-zinc-50 p-3"><dt className="flex items-center gap-1 text-xs uppercase tracking-wide text-zinc-500"><Clock className="h-3.5 w-3.5" /> Time</dt><dd className="mt-1 font-medium">{formatTime(selected.start_time)} – {formatTime(selected.end_time)}</dd></div>
              </dl>
              {selected.notes && <p className="text-sm text-zinc-600"><span className="font-medium text-zinc-900">Your notes:</span> {selected.notes}</p>}
              {selected.cancellation_reason && <p className="text-sm text-zinc-600"><span className="font-medium text-zinc-900">Cancellation reason:</span> {selected.cancellation_reason}</p>}
              <DialogFooter className="flex-wrap gap-2">
                <Button variant="outline" onClick={() => setSelected(null)}>Back to bookings</Button>
                {canReschedule(selected) && <Button variant="outline" onClick={() => setRescheduleTarget(selected)}>Reschedule</Button>}
                {canCancel(selected) && <Button variant="destructive" onClick={() => setCancelTarget(selected)}>Cancel booking</Button>}
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!cancelTarget} onOpenChange={(v) => { if (!v) setCancelTarget(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel this appointment?</DialogTitle>
            <DialogDescription>{cancelTarget ? `${cancelTarget.services?.name} on ${formatDateLong(cancelTarget.appointment_date)} at ${formatTime(cancelTarget.start_time)}.` : ""} This cannot be undone.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="cancel-reason">Reason (optional)</Label>
            <Textarea id="cancel-reason" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="e.g. Plans changed" rows={3} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelTarget(null)} disabled={busy}>Keep appointment</Button>
            <Button variant="destructive" onClick={() => void doCancel()} disabled={busy}>{busy ? "Cancelling…" : "Yes, cancel"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {rescheduleTarget && (
        <RescheduleModal appt={rescheduleTarget} open={!!rescheduleTarget}
          onClose={() => setRescheduleTarget(null)}
          onDone={async () => { setRescheduleTarget(null); setSelected(null); await reload(); }} />
      )}
    </>
  );
}

export function RescheduleModal({ appt, open, onClose, onDone }: { appt: Appointment; open: boolean; onClose: () => void; onDone: () => Promise<void> }) {
  const [date, setDate] = useState(todayISO());
  const [slot, setSlot] = useState<string>("");
  const [slots, setSlots] = useState<{ start: string; end: string; label: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [service, setService] = useState<Service | null>(null);
  const duration = service?.duration_minutes ?? appt.services?.duration_minutes ?? 30;

  useEffect(() => {
    if (!open) return;
    supabase.from("services").select("*").eq("id", appt.service_id).maybeSingle().then(({ data }) => setService((data as Service) ?? null));
  }, [open, appt.service_id]);

  useEffect(() => {
    if (!open || !service) return;
    let cancelled = false;
    (async () => {
      setLoading(true); setSlot("");
      const dow = dayOfWeek(date);
      const [{ data: rules }, { data: settings }, { data: blocked }, { data: taken }] = await Promise.all([
        supabase.from("availability_rules").select("*").eq("day_of_week", dow),
        supabase.from("clinic_settings").select("*").eq("singleton_key", "main").maybeSingle(),
        supabase.from("blocked_times").select("*").eq("blocked_date", date),
        supabase.from("appointments").select("start_time,end_time").eq("appointment_date", date).in("status", ["pending", "confirmed"]).neq("id", appt.id),
      ]);
      if (cancelled) return;
      const ruleList = (rules ?? []) as { provider_id: string | null; start_time: string | null; end_time: string | null; break_start: string | null; break_end: string | null; is_closed: boolean }[];
      const rule = ruleList.find((r) => r.provider_id === appt.provider_id) ?? ruleList.find((r) => r.provider_id === null) ?? ruleList[0];
      const blockedFor = ((blocked ?? []) as { provider_id: string | null; start_time: string | null; end_time: string | null }[]).filter((b) => b.provider_id === null || b.provider_id === appt.provider_id);
      setSlots(computeSlots({ date, durationMinutes: duration, rule, blocked: blockedFor, taken: (taken ?? []) as { start_time: string; end_time: string }[], minNoticeHours: Number((settings as { min_notice_hours?: number } | null)?.min_notice_hours ?? 2) }));
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [open, date, service, duration, appt.id, appt.provider_id]);

  const submit = async () => {
    const chosen = slots.find((s) => s.start === slot);
    if (!chosen) { toast.error("Please choose a new time slot."); return; }
    setBusy(true);
    const { error } = await supabase.rpc("reschedule_appointment", {
      p_appointment_id: appt.id, p_new_date: date, p_new_start: chosen.start.slice(0, 5), p_new_end: chosen.end.slice(0, 5),
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Appointment rescheduled."); await onDone();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Reschedule appointment</DialogTitle>
          <DialogDescription>Pick a new date and time for {appt.services?.name}. Availability is re-checked by the server when you confirm.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="resched-date">New date</Label>
            <Input id="resched-date" type="date" value={date} min={todayISO()} onChange={(e) => setDate(e.target.value)} />
          </div>
          {loading ? <div className="space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
            : slots.length === 0 ? <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">No slots available on {formatDateLong(date)}. Please try another date.</p>
            : (
              <div className="space-y-1.5">
                <Label>Available times</Label>
                <div className="flex flex-wrap gap-2">
                  {slots.map((s) => (
                    <button key={s.start} onClick={() => setSlot(s.start)} className={slot === s.start ? "rounded-full bg-teal-800 px-4 py-2 text-sm font-semibold text-white" : "rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:border-teal-600"}>{s.label}</button>
                  ))}
                </div>
              </div>
            )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Back</Button>
          <Button onClick={() => void submit()} disabled={busy || !slot}>{busy ? "Rescheduling…" : "Confirm new time"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ForgotPasswordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const submit = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email)) { toast.error("Enter a valid email address."); return; }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/sign-in` });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setSent(true);
  };
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) { onClose(); setSent(false); } }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Forgot password</DialogTitle>
          <DialogDescription>We&apos;ll email you a secure link to reset your password.</DialogDescription>
        </DialogHeader>
        {sent ? (
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">If an account exists for {email}, a reset link is on its way. Check your inbox (and spam folder).</p>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="fp-email">Email address</Label>
            <Input id="fp-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          {!sent && <Button onClick={() => void submit()} disabled={busy}>{busy ? "Sending…" : "Send reset link"}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function LoginRequiredModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [, navigate] = useLocation();
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Sign in to continue</DialogTitle>
          <DialogDescription>Your booking selections are saved — sign in or create an account and you&apos;ll return right here to finish.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Button onClick={() => { onClose(); navigate("/sign-in"); }}>Sign In</Button>
          <Button variant="outline" onClick={() => { onClose(); navigate("/register"); }}>Create Account</Button>
          <Button variant="ghost" onClick={onClose}>Return to Booking</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function BookingConfirmationModal({ appt, open, onClose, onViewBookings }: {
  appt: Appointment | null; open: boolean; onClose: () => void; onViewBookings: () => void;
}) {
  const [, navigate] = useLocation();
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Appointment requested</DialogTitle>
          <DialogDescription>Your booking is saved in our system. The clinic will confirm it shortly — you can track the status in My Bookings.</DialogDescription>
        </DialogHeader>
        {appt && (
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">Booking ID</dt><dd className="mt-1 break-all font-mono text-xs">{appt.id}</dd></div>
            <div className="rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">Status</dt><dd className="mt-1"><StatusBadge status={appt.status} /></dd></div>
            <div className="rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">Service</dt><dd className="mt-1 font-medium">{appt.services?.name ?? "—"}</dd></div>
            <div className="rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">Price</dt><dd className="mt-1 font-medium"><DisplayPrice amount={appt.price_snapshot} fromCurrency={appt.currency} /></dd></div>
            <div className="col-span-2 rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">When</dt><dd className="mt-1 font-medium">{formatDateLong(appt.appointment_date)} · {formatTime(appt.start_time)} – {formatTime(appt.end_time)}</dd></div>
          </dl>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => { onClose(); navigate("/"); }}>Return Home</Button>
          <Button onClick={onViewBookings}>View My Bookings</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

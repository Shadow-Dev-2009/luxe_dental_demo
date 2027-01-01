import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Ban, Plus, Trash2 } from "lucide-react";
import { supabase, type AvailabilityRule, type BlockedTime, type ClinicSettings, type Provider } from "@/lib/supabase";
import { formatDateShort, todayISO } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import PhoneInput from "@/components/PhoneInput";
import { splitStoredPhone, isValidPhone } from "@/lib/international";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [rules, setRules] = useState<AvailabilityRule[]>([]);
  const [blocked, setBlocked] = useState<BlockedTime[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingInfo, setSavingInfo] = useState(false);
  const [savingHours, setSavingHours] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [blockDraft, setBlockDraft] = useState({ date: todayISO(), provider_id: "all", start_time: "", end_time: "", reason: "" });
  const [busyBlock, setBusyBlock] = useState(false);

  const load = async () => {
    setLoading(true); setError(null);
    const [st, r, b, p] = await Promise.all([
      supabase.from("clinic_settings").select("*").eq("singleton_key", "main").maybeSingle(),
      supabase.from("availability_rules").select("*").order("day_of_week"),
      supabase.from("blocked_times").select("*").order("blocked_date", { ascending: true }).limit(200),
      supabase.from("providers").select("*").eq("is_active", true).order("sort_order"),
    ]);
    if (st.error) setError(st.error.message);
    setSettings((st.data as ClinicSettings) ?? null);
    setRules((r.data ?? []) as AvailabilityRule[]);
    setBlocked((b.data ?? []) as BlockedTime[]);
    setProviders((p.data ?? []) as Provider[]);
    setLoading(false);
  };

  useEffect(() => { void load(); }, []);

  const set = (patch: Partial<ClinicSettings>) => setSettings((s) => (s ? { ...s, ...patch } : s));

  const saveInfo = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    if (settings.clinic_name.trim().length < 2) { toast.error("Clinic name is required."); return; }
    if (Number(settings.appointment_duration_minutes) < 5) { toast.error("Default appointment duration must be at least 5 minutes."); return; }
    if (Number(settings.advance_booking_days) < 0) { toast.error("Advance booking days can’t be negative."); return; }
    if (Number(settings.min_notice_hours) < 0) { toast.error("Minimum notice can’t be negative."); return; }
    if (settings.phone?.trim()) { const sp = splitStoredPhone(settings.phone); if (!isValidPhone(sp.country.dial, sp.national)) { toast.error("Please enter a valid clinic phone number for the selected country, or leave it blank."); return; } }
    setSavingInfo(true);
    const { error: err } = await supabase.from("clinic_settings").update({
      clinic_name: settings.clinic_name.trim(),
      tagline: settings.tagline?.trim() || null,
      description: settings.description?.trim() || null,
      address: settings.address?.trim() || null,
      phone: settings.phone?.trim() || null,
      email: settings.email?.trim() || null,
      website: settings.website?.trim() || null,
      logo_url: settings.logo_url?.trim() || null,
      timezone: settings.timezone || "Asia/Kolkata",
      appointment_duration_minutes: Number(settings.appointment_duration_minutes),
      advance_booking_days: Number(settings.advance_booking_days),
      min_notice_hours: Number(settings.min_notice_hours),
      hold_duration_minutes: Number(settings.hold_duration_minutes),
      currency: (settings.currency || "INR").toUpperCase(),
    }).eq("id", settings.id);
    setSavingInfo(false);
    if (err) { toast.error(err.message); return; }
    toast.success("Business settings saved.");
  };

  const updateRule = (id: string, patch: Partial<AvailabilityRule>) =>
    setRules((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const saveHours = async () => {
    for (const r of rules) {
      if (!r.is_closed && r.start_time && r.end_time && r.end_time <= r.start_time) { toast.error(`${DAYS[r.day_of_week]}: closing time must be after opening time.`); return; }
      if (r.break_start && r.break_end && r.break_end <= r.break_start) { toast.error(`${DAYS[r.day_of_week]}: break end must be after break start.`); return; }
    }
    setSavingHours(true);
    for (const r of rules) {
      const { error: err } = await supabase.from("availability_rules").update({
        start_time: r.is_closed ? null : r.start_time,
        end_time: r.is_closed ? null : r.end_time,
        break_start: r.is_closed ? null : r.break_start || null,
        break_end: r.is_closed ? null : r.break_end || null,
        is_closed: r.is_closed,
      }).eq("id", r.id);
      if (err) { setSavingHours(false); toast.error(err.message); return; }
    }
    setSavingHours(false);
    toast.success("Working hours saved.");
  };

  const addBlocked = async (e: FormEvent) => {
    e.preventDefault();
    if (!blockDraft.date) { toast.error("Pick a date to block."); return; }
    if ((blockDraft.start_time && !blockDraft.end_time) || (!blockDraft.start_time && blockDraft.end_time)) { toast.error("Set both start and end times, or leave both blank for a full-day block."); return; }
    if (blockDraft.start_time && blockDraft.end_time && blockDraft.end_time <= blockDraft.start_time) { toast.error("End time must be after start time."); return; }
    setBusyBlock(true);
    const { error: err } = await supabase.from("blocked_times").insert({
      blocked_date: blockDraft.date,
      provider_id: blockDraft.provider_id === "all" ? null : blockDraft.provider_id,
      start_time: blockDraft.start_time || null,
      end_time: blockDraft.end_time || null,
      reason: blockDraft.reason.trim() || null,
    });
    setBusyBlock(false);
    if (err) { toast.error(err.message); return; }
    toast.success("Date blocked — no bookings can be made for that time.");
    setBlockOpen(false);
    setBlockDraft({ date: todayISO(), provider_id: "all", start_time: "", end_time: "", reason: "" });
    await load();
  };

  const removeBlocked = async (b: BlockedTime) => {
    const { error: err } = await supabase.from("blocked_times").delete().eq("id", b.id);
    if (err) { toast.error(err.message); return; }
    toast.success("Block removed — that time is bookable again.");
    await load();
  };

  if (loading) {
    return <main className="mx-auto max-w-5xl px-4 py-8"><Skeleton className="h-64 w-full rounded-2xl" /><Skeleton className="mt-4 h-64 w-full rounded-2xl" /></main>;
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-zinc-900">Business Settings</h1>
      <p className="mt-1 text-sm text-zinc-500">Clinic identity, working hours and booking rules. Changes re-validate instantly — the booking server enforces them on every request.</p>
      {error && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      {/* Business information */}
      {settings && (
        <form onSubmit={saveInfo} className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <h2 className="font-serif text-xl font-semibold text-zinc-900">Business information</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="bs-name">Clinic name *</Label><Input id="bs-name" value={settings.clinic_name} onChange={(e) => set({ clinic_name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="bs-tag">Tagline</Label><Input id="bs-tag" value={settings.tagline ?? ""} onChange={(e) => set({ tagline: e.target.value })} /></div>
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="bs-desc">Description</Label><Textarea id="bs-desc" rows={3} value={settings.description ?? ""} onChange={(e) => set({ description: e.target.value })} /></div>
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="bs-addr">Address</Label><Input id="bs-addr" value={settings.address ?? ""} onChange={(e) => set({ address: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="bs-phone">Phone</Label><PhoneInput id="bs-phone" value={settings.phone ?? ""} onChange={(v) => set({ phone: v })} /></div>
            <div className="space-y-1.5"><Label htmlFor="bs-email">Email</Label><Input id="bs-email" type="email" value={settings.email ?? ""} onChange={(e) => set({ email: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="bs-web">Website</Label><Input id="bs-web" value={settings.website ?? ""} onChange={(e) => set({ website: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="bs-logo">Logo URL</Label><Input id="bs-logo" value={settings.logo_url ?? ""} onChange={(e) => set({ logo_url: e.target.value })} placeholder="https://…" /></div>
          </div>

          <h2 className="mt-8 font-serif text-xl font-semibold text-zinc-900">Appointment rules</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5"><Label htmlFor="bs-dur">Default duration (min)</Label><Input id="bs-dur" type="number" min="5" step="5" value={settings.appointment_duration_minutes} onChange={(e) => set({ appointment_duration_minutes: Number(e.target.value) })} /></div>
            <div className="space-y-1.5"><Label htmlFor="bs-adv">Advance booking (days)</Label><Input id="bs-adv" type="number" min="0" value={settings.advance_booking_days} onChange={(e) => set({ advance_booking_days: Number(e.target.value) })} /></div>
            <div className="space-y-1.5"><Label htmlFor="bs-notice">Min. notice (hours)</Label><Input id="bs-notice" type="number" min="0" step="0.5" value={settings.min_notice_hours} onChange={(e) => set({ min_notice_hours: Number(e.target.value) })} /></div>
            <div className="space-y-1.5"><Label htmlFor="bs-hold">Hold duration (minutes)</Label><Input id="bs-hold" type="number" min="1" max="60" value={settings.hold_duration_minutes ?? 10} onChange={(e) => set({ hold_duration_minutes: Number(e.target.value) })} /></div>
            <div className="space-y-1.5"><Label htmlFor="bs-cur">Currency</Label><Input id="bs-cur" value={settings.currency} onChange={(e) => set({ currency: e.target.value })} /></div>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="bs-tz">Timezone</Label><Input id="bs-tz" value={settings.timezone} onChange={(e) => set({ timezone: e.target.value })} /></div>
          </div>
          <div className="mt-6 flex justify-end">
            <Button type="submit" disabled={savingInfo}>{savingInfo ? "Saving…" : "Save business settings"}</Button>
          </div>
        </form>
      )}

      {/* Working hours */}
      <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-semibold text-zinc-900">Working hours</h2>
            <p className="text-sm text-zinc-500">Clinic-wide schedule. Provider-specific rules (if added) take precedence in booking checks.</p>
          </div>
          <Button onClick={() => void saveHours()} disabled={savingHours}>{savingHours ? "Saving…" : "Save working hours"}</Button>
        </div>
        <div className="mt-4 space-y-3">
          {DAYS.map((day, dow) => {
            const rule = rules.find((r) => r.day_of_week === dow && r.provider_id === null);
            if (!rule) return null;
            return (
              <div key={dow} className="grid items-end gap-3 rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4 sm:grid-cols-[130px_1fr_1fr_1fr_1fr_auto]">
                <div>
                  <p className="text-sm font-semibold text-zinc-900">{day}</p>
                  <label className="mt-1 flex items-center gap-2 text-xs font-medium text-zinc-600">
                    <Switch checked={!rule.is_closed} onCheckedChange={(v) => updateRule(rule.id, { is_closed: !v })} aria-label={`${day} open`} /> Open
                  </label>
                </div>
                <div className="space-y-1"><Label htmlFor={`open-${dow}`} className="text-xs">Opens</Label><Input id={`open-${dow}`} type="time" disabled={rule.is_closed} value={(rule.start_time ?? "").slice(0, 5)} onChange={(e) => updateRule(rule.id, { start_time: e.target.value || null })} /></div>
                <div className="space-y-1"><Label htmlFor={`close-${dow}`} className="text-xs">Closes</Label><Input id={`close-${dow}`} type="time" disabled={rule.is_closed} value={(rule.end_time ?? "").slice(0, 5)} onChange={(e) => updateRule(rule.id, { end_time: e.target.value || null })} /></div>
                <div className="space-y-1"><Label htmlFor={`bs-${dow}`} className="text-xs">Break from</Label><Input id={`bs-${dow}`} type="time" disabled={rule.is_closed} value={(rule.break_start ?? "").slice(0, 5)} onChange={(e) => updateRule(rule.id, { break_start: e.target.value || null })} /></div>
                <div className="space-y-1"><Label htmlFor={`be-${dow}`} className="text-xs">Break to</Label><Input id={`be-${dow}`} type="time" disabled={rule.is_closed} value={(rule.break_end ?? "").slice(0, 5)} onChange={(e) => updateRule(rule.id, { break_end: e.target.value || null })} /></div>
                <p className="pb-2 text-xs font-medium text-zinc-400">{rule.is_closed ? "Closed" : ""}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Blocked dates */}
      <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-semibold text-zinc-900">Blocked dates &amp; times</h2>
            <p className="text-sm text-zinc-500">Holidays, leave or closures. Blocked times can never be booked — enforced by the server.</p>
          </div>
          <Button variant="outline" onClick={() => setBlockOpen(true)}><Ban className="mr-2 h-4 w-4" /> Block a date</Button>
        </div>
        <div className="mt-4">
          {blocked.length === 0 ? <p className="text-sm text-zinc-500">Nothing blocked. The clinic is bookable every open day.</p> : (
            <ul className="divide-y divide-zinc-100">
              {blocked.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-semibold text-zinc-900">{formatDateShort(b.blocked_date)}{b.start_time ? ` · ${b.start_time.slice(0, 5)} – ${(b.end_time ?? "").slice(0, 5)}` : " · Full day"}</p>
                    <p className="text-xs text-zinc-500">{b.reason ?? "No reason given"}{b.provider_id ? ` · ${providers.find((p) => p.id === b.provider_id)?.full_name ?? "Provider"}` : " · Whole clinic"}</p>
                  </div>
                  <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" onClick={() => void removeBlocked(b)}><Trash2 className="mr-1.5 h-3.5 w-3.5" /> Remove</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <Dialog open={blockOpen} onOpenChange={(v) => { if (!v) setBlockOpen(false); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Block date / time</DialogTitle>
            <DialogDescription>Leave times empty to block the full day.</DialogDescription>
          </DialogHeader>
          <form onSubmit={addBlocked} className="space-y-4">
            <div className="space-y-1.5"><Label htmlFor="bl-date">Date *</Label><Input id="bl-date" type="date" value={blockDraft.date} onChange={(e) => setBlockDraft((d) => ({ ...d, date: e.target.value }))} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="bl-start">From (optional)</Label><Input id="bl-start" type="time" value={blockDraft.start_time} onChange={(e) => setBlockDraft((d) => ({ ...d, start_time: e.target.value }))} /></div>
              <div className="space-y-1.5"><Label htmlFor="bl-end">To (optional)</Label><Input id="bl-end" type="time" value={blockDraft.end_time} onChange={(e) => setBlockDraft((d) => ({ ...d, end_time: e.target.value }))} /></div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bl-provider">Applies to</Label>
              <Select value={blockDraft.provider_id} onValueChange={(v) => setBlockDraft((d) => ({ ...d, provider_id: v }))}>
                <SelectTrigger id="bl-provider"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Whole clinic</SelectItem>
                  {providers.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="bl-reason">Reason</Label><Input id="bl-reason" value={blockDraft.reason} onChange={(e) => setBlockDraft((d) => ({ ...d, reason: e.target.value }))} placeholder="e.g. Clinic holiday" /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBlockOpen(false)} disabled={busyBlock}>Cancel</Button>
              <Button type="submit" disabled={busyBlock}><Plus className="mr-1.5 h-4 w-4" /> {busyBlock ? "Blocking…" : "Block this time"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}

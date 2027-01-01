import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { supabase, type Appointment, type Service } from "@/lib/supabase";
import { formatDateLong, formatDateShort, formatTime, STATUS_LABEL } from "@/lib/utils";
import { StatusBadge, DisplayPrice } from "@/components/shared";
import { formatPhoneDisplay } from "@/lib/international";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const APPT_SELECT = "*, services(name, duration_minutes), profiles!appointments_patient_id_fkey(full_name, email, phone), providers(full_name)";
const PAGE_SIZE = 10;

type Action = "approve" | "reject" | "cancel" | "complete";

const ACTION_META: Record<Action, { title: string; body: string; cta: string; to: string; reasonLabel?: string }> = {
  approve: { title: "Approve this booking?", body: "The patient will see this appointment as Confirmed in My Bookings.", cta: "Approve booking", to: "confirmed" },
  reject: { title: "Reject this booking?", body: "The appointment will be marked Rejected. The patient keeps their record with this status.", cta: "Reject booking", to: "rejected", reasonLabel: "Reason shown to patient (optional)" },
  cancel: { title: "Cancel this appointment?", body: "The slot becomes available for other patients immediately.", cta: "Cancel appointment", to: "cancelled", reasonLabel: "Reason (optional)" },
  complete: { title: "Mark as completed?", body: "Use this after the appointment has taken place.", cta: "Mark completed", to: "completed" },
};

export default function AdminBookingsPage() {
  const [location] = useLocation();
  const [items, setItems] = useState<Appointment[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(() => {
    const p = new URLSearchParams(window.location.search);
    const s = p.get("status");
    return s && STATUS_LABEL[s] ? s : "all";
  });
  const [serviceFilter, setServiceFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest" | "soonest">("soonest");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [action, setAction] = useState<{ appt: Appointment; kind: Action } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true); setError(null);
    const [{ data, error: err }, { data: svc }] = await Promise.all([
      supabase.from("appointments").select(APPT_SELECT).order("appointment_date", { ascending: true }).order("start_time", { ascending: true }).limit(1000),
      supabase.from("services").select("*").order("sort_order"),
    ]);
    if (err) setError(err.message);
    setItems((data ?? []) as Appointment[]);
    setServices((svc ?? []) as Service[]);
    setLoading(false);
  };

  useEffect(() => { void load(); }, []);
  useEffect(() => { setPage(1); }, [search, statusFilter, serviceFilter, fromDate, toDate, sort]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = items.filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (serviceFilter !== "all" && a.service_id !== serviceFilter) return false;
      if (fromDate && a.appointment_date < fromDate) return false;
      if (toDate && a.appointment_date > toDate) return false;
      if (q) {
        const hay = `${a.profiles?.full_name ?? ""} ${a.profiles?.email ?? ""} ${a.services?.name ?? ""} ${a.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list = [...list].sort((a, b) => {
      if (sort === "newest") return b.created_at.localeCompare(a.created_at);
      if (sort === "oldest") return a.created_at.localeCompare(b.created_at);
      return `${a.appointment_date}${a.start_time}`.localeCompare(`${b.appointment_date}${b.start_time}`);
    });
    return list;
  }, [items, search, statusFilter, serviceFilter, fromDate, toDate, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const doAction = async () => {
    if (!action) return;
    const meta = ACTION_META[action.kind];
    setBusy(true);
    const patch: Record<string, string | null> = { status: meta.to };
    if (action.kind === "cancel" || action.kind === "reject") patch.cancellation_reason = reason.trim() || null;
    const { error: err } = await supabase.rpc("admin_transition_appointment", { p_appointment_id: action.appt.id, p_status: meta.to, p_reason: reason.trim() || null });
    setBusy(false);
    if (err) { toast.error(err.message); return; }
    toast.success(`Booking ${meta.to}.`);
    const done = action;
    setAction(null); setReason("");
    setSelected((s) => (s && s.id === done.appt.id ? { ...s, status: meta.to as Appointment["status"], cancellation_reason: patch.cancellation_reason ?? s.cancellation_reason } : s));
    await load();
  };

  const canAct = (a: Appointment, kind: Action) => {
    if (kind === "approve") return a.status === "pending";
    if (kind === "reject") return a.status === "pending";
    if (kind === "cancel") return a.status === "pending" || a.status === "confirmed";
    if (kind === "complete") return a.status === "confirmed";
    return false;
  };

  const openAction = (appt: Appointment, kind: Action) => { setReason(""); setAction({ appt, kind }); };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-zinc-900">Booking Management</h1>
      <p className="mt-1 text-sm text-zinc-500">Search, filter and action every appointment. Statuses change instantly for the patient&apos;s account view.</p>
      <p className="hidden">{location}</p>

      <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search patient, service, ID…" className="pl-9" aria-label="Search bookings" />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger aria-label="Status filter"><SelectValue placeholder="All statuses" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={serviceFilter} onValueChange={setServiceFilter}>
            <SelectTrigger aria-label="Service filter"><SelectValue placeholder="All services" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All services</SelectItem>
              {services.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2">
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="From date" />
            <span className="text-xs text-zinc-400">to</span>
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="To date" />
          </div>
          <Select value={sort} onValueChange={(v) => setSort(v as typeof sort)}>
            <SelectTrigger aria-label="Sort"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="soonest">Appointment soonest</SelectItem>
              <SelectItem value="newest">Booked newest</SelectItem>
              <SelectItem value="oldest">Booked oldest</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {error && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      <div className="mt-4 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        {loading ? (
          <div className="space-y-2 p-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
        ) : filtered.length === 0 ? (
          <p className="px-6 py-14 text-center text-sm text-zinc-500">No bookings match these filters.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Patient</TableHead><TableHead>Service</TableHead><TableHead>Date</TableHead><TableHead>Time</TableHead><TableHead>Price</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageItems.map((a) => (
                    <TableRow key={a.id} className="cursor-pointer" onClick={() => setSelected(a)}>
                      <TableCell>
                        <span className="block font-medium text-zinc-900">{a.profiles?.full_name ?? "Patient"}</span>
                        <span className="block text-xs text-zinc-500">{a.profiles?.email ?? ""}</span>
                      </TableCell>
                      <TableCell className="max-w-44 truncate">{a.services?.name ?? "—"}</TableCell>
                      <TableCell className="whitespace-nowrap">{formatDateShort(a.appointment_date)}</TableCell>
                      <TableCell className="whitespace-nowrap">{formatTime(a.start_time)}</TableCell>
                      <TableCell className="whitespace-nowrap"><DisplayPrice amount={a.price_snapshot} fromCurrency={a.currency} /></TableCell>
                      <TableCell><StatusBadge status={a.status} /></TableCell>
                      <TableCell className="whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-end gap-1.5">
                          {canAct(a, "approve") && <Button size="sm" variant="outline" className="border-emerald-300 text-emerald-700 hover:bg-emerald-50" onClick={() => openAction(a, "approve")}>Approve</Button>}
                          {canAct(a, "reject") && <Button size="sm" variant="outline" className="border-rose-300 text-rose-700 hover:bg-rose-50" onClick={() => openAction(a, "reject")}>Reject</Button>}
                          {canAct(a, "complete") && <Button size="sm" variant="outline" className="border-sky-300 text-sky-700 hover:bg-sky-50" onClick={() => openAction(a, "complete")}>Complete</Button>}
                          {canAct(a, "cancel") && <Button size="sm" variant="ghost" className="text-zinc-500 hover:text-rose-700" onClick={() => openAction(a, "cancel")}>Cancel</Button>}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex items-center justify-between border-t border-zinc-100 px-4 py-3 text-sm text-zinc-500">
              <span>Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}</span>
              <span className="flex items-center gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="h-4 w-4" /> Prev</Button>
                <span>Page {page} / {pageCount}</span>
                <Button size="sm" variant="outline" disabled={page >= pageCount} onClick={() => setPage((p) => Math.min(pageCount, p + 1))}>Next <ChevronRight className="h-4 w-4" /></Button>
              </span>
            </div>
          </>
        )}
      </div>

      {/* Booking / customer details */}
      <Dialog open={!!selected} onOpenChange={(v) => { if (!v) setSelected(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Booking details</DialogTitle>
            <DialogDescription>Full record for this appointment.</DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="space-y-4">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">Booking ID</dt><dd className="mt-1 break-all font-mono text-xs">{selected.id}</dd></div>
                <div className="rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">Status</dt><dd className="mt-1"><StatusBadge status={selected.status} /></dd></div>
                <div className="rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">Patient</dt><dd className="mt-1 font-medium">{selected.profiles?.full_name ?? "—"}<span className="block text-xs font-normal text-zinc-500">{selected.profiles?.email ?? ""}{selected.profiles?.phone ? ` · ${formatPhoneDisplay(selected.profiles.phone)}` : ""}</span></dd></div>
                <div className="rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">Service</dt><dd className="mt-1 font-medium">{selected.services?.name ?? "—"}<span className="block text-xs font-normal text-zinc-500"><DisplayPrice amount={selected.price_snapshot} fromCurrency={selected.currency} /> snapshot</span></dd></div>
                <div className="rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">When</dt><dd className="mt-1 font-medium">{formatDateLong(selected.appointment_date)}</dd></div>
                <div className="rounded-xl bg-zinc-50 p-3"><dt className="text-xs uppercase tracking-wide text-zinc-500">Time / provider</dt><dd className="mt-1 font-medium">{formatTime(selected.start_time)} – {formatTime(selected.end_time)}<span className="block text-xs font-normal text-zinc-500">{selected.providers?.full_name ?? "First available"}</span></dd></div>
              </dl>
              {selected.notes && <p className="text-sm text-zinc-600"><span className="font-medium text-zinc-900">Patient notes:</span> {selected.notes}</p>}
              {selected.cancellation_reason && <p className="text-sm text-zinc-600"><span className="font-medium text-zinc-900">Reason:</span> {selected.cancellation_reason}</p>}
              <DialogFooter className="flex-wrap gap-2">
                <Button variant="outline" onClick={() => setSelected(null)}>Close</Button>
                {canAct(selected, "approve") && <Button onClick={() => openAction(selected, "approve")}>Approve</Button>}
                {canAct(selected, "reject") && <Button variant="outline" className="border-rose-300 text-rose-700 hover:bg-rose-50" onClick={() => openAction(selected, "reject")}>Reject</Button>}
                {canAct(selected, "complete") && <Button variant="outline" className="border-sky-300 text-sky-700 hover:bg-sky-50" onClick={() => openAction(selected, "complete")}>Mark completed</Button>}
                {canAct(selected, "cancel") && <Button variant="destructive" onClick={() => openAction(selected, "cancel")}>Cancel booking</Button>}
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!action} onOpenChange={(v) => { if (!v) setAction(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{action ? ACTION_META[action.kind].title : ""}</DialogTitle>
            <DialogDescription>
              {action ? `${ACTION_META[action.kind].body} (${action.appt.profiles?.full_name ?? "Patient"} · ${action.appt.services?.name ?? ""} · ${formatDateShort(action.appt.appointment_date)} ${formatTime(action.appt.start_time)})` : ""}
            </DialogDescription>
          </DialogHeader>
          {action && ACTION_META[action.kind].reasonLabel && (
            <div className="space-y-1.5">
              <Label htmlFor="adm-reason">{ACTION_META[action.kind].reasonLabel}</Label>
              <Textarea id="adm-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Optional note…" />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAction(null)} disabled={busy}>Go back</Button>
            <Button variant={action?.kind === "reject" || action?.kind === "cancel" ? "destructive" : "default"} onClick={() => void doAction()} disabled={busy}>
              {busy ? "Working…" : action ? ACTION_META[action.kind].cta : ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { CalendarDays, CalendarClock, CalendarX2, CheckCircle2, Clock3, Sparkles, Settings2, XCircle } from "lucide-react";
import { supabase, type Appointment } from "@/lib/supabase";
import { formatDateShort, formatTime, todayISO, STATUS_LABEL } from "@/lib/utils";
import { StatusBadge } from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

const APPT_SELECT = "*, services(name), profiles!appointments_patient_id_fkey(full_name, email), providers(full_name)";

export default function AdminDashboardPage() {
  const [items, setItems] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data, error: err } = await supabase.from("appointments").select(APPT_SELECT)
        .order("appointment_date", { ascending: false }).limit(500);
      if (err) setError(err.message);
      setItems((data ?? []) as Appointment[]);
      setLoading(false);
    })();
  }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { total: items.length, pending: 0, confirmed: 0, rejected: 0, cancelled: 0, completed: 0 };
    items.forEach((a) => { if (c[a.status] != null) c[a.status] += 1; });
    return c;
  }, [items]);

  const upcoming = useMemo(() => items
    .filter((a) => (a.status === "pending" || a.status === "confirmed") && a.appointment_date >= todayISO())
    .sort((a, b) => `${a.appointment_date}${a.start_time}`.localeCompare(`${b.appointment_date}${b.start_time}`))
    .slice(0, 6), [items]);

  const recent = items.slice(0, 6);

  const serviceStats = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((a) => { const n = a.services?.name ?? "Unknown"; map.set(n, (map.get(n) ?? 0) + 1); });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [items]);

  const maxService = Math.max(1, ...serviceStats.map((s) => s[1]));
  const statusBars = ["pending", "confirmed", "completed", "cancelled", "rejected"].map((s) => ({ status: s, count: counts[s] ?? 0 }));
  const maxStatus = Math.max(1, ...statusBars.map((s) => s.count));

  const cards = [
    { label: "Total bookings", value: counts.total, icon: CalendarDays, tint: "bg-teal-50 text-teal-800" },
    { label: "Pending", value: counts.pending, icon: Clock3, tint: "bg-amber-50 text-amber-700" },
    { label: "Confirmed", value: counts.confirmed, icon: CalendarClock, tint: "bg-emerald-50 text-emerald-700" },
    { label: "Completed", value: counts.completed, icon: CheckCircle2, tint: "bg-sky-50 text-sky-700" },
    { label: "Rejected", value: counts.rejected, icon: XCircle, tint: "bg-rose-50 text-rose-700" },
    { label: "Cancelled", value: counts.cancelled, icon: CalendarX2, tint: "bg-zinc-100 text-zinc-600" },
  ];

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-zinc-900">Dashboard</h1>
          <p className="mt-1 text-sm text-zinc-500">Live clinic operations from the database — nothing here is sample data.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/bookings" className="rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-900">Manage bookings</Link>
          <Link href="/admin/services" className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50">Services</Link>
        </div>
      </div>

      {error && <p className="mt-6 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {loading ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />) : cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
            <span className={`inline-flex rounded-xl p-2 ${c.tint}`}><c.icon className="h-5 w-5" /></span>
            <p className="mt-3 font-serif text-3xl font-semibold text-zinc-900">{c.value}</p>
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{c.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="font-semibold text-zinc-900">Upcoming appointments</h2>
          {loading ? <div className="mt-4 space-y-2"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div>
            : upcoming.length === 0 ? <p className="mt-3 text-sm text-zinc-500">Nothing scheduled ahead yet. New bookings will appear here.</p>
            : (
              <ul className="mt-4 divide-y divide-zinc-100">
                {upcoming.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-zinc-900">{a.services?.name} <span className="font-normal text-zinc-400">· {a.profiles?.full_name ?? "Patient"}</span></p>
                      <p className="text-xs text-zinc-500">{formatDateShort(a.appointment_date)} · {formatTime(a.start_time)} – {formatTime(a.end_time)}{a.providers?.full_name ? ` · ${a.providers.full_name}` : ""}</p>
                    </div>
                    <StatusBadge status={a.status} />
                  </li>
                ))}
              </ul>
            )}
          <h2 className="mt-6 font-semibold text-zinc-900">Recent bookings</h2>
          {loading ? <Skeleton className="mt-3 h-24 w-full" /> : recent.length === 0 ? <p className="mt-2 text-sm text-zinc-500">No bookings yet.</p> : (
            <ul className="mt-3 divide-y divide-zinc-100">
              {recent.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                  <p className="min-w-0 truncate text-sm text-zinc-700"><span className="font-medium text-zinc-900">{a.profiles?.full_name ?? "Patient"}</span> — {a.services?.name}</p>
                  <span className="flex shrink-0 items-center gap-2"><span className="text-xs text-zinc-400">{formatDateShort(a.appointment_date)}</span><StatusBadge status={a.status} /></span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-zinc-900">Appointments by status</h2>
            <div className="mt-4 space-y-3">
              {statusBars.map((b) => (
                <div key={b.status}>
                  <div className="flex justify-between text-xs"><span className="font-medium text-zinc-600">{STATUS_LABEL[b.status]}</span><span className="font-semibold text-zinc-900">{b.count}</span></div>
                  <div className="mt-1 h-2 rounded-full bg-zinc-100"><div className="h-2 rounded-full bg-teal-700" style={{ width: `${Math.round((b.count / maxStatus) * 100)}%` }} /></div>
                </div>
              ))}
            </div>
          </section>
          <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-zinc-900">Top services</h2>
            {serviceStats.length === 0 ? <p className="mt-3 text-sm text-zinc-500">No booking data yet.</p> : (
              <div className="mt-4 space-y-3">
                {serviceStats.map(([name, count]) => (
                  <div key={name}>
                    <div className="flex justify-between text-xs"><span className="font-medium text-zinc-600">{name}</span><span className="font-semibold text-zinc-900">{count}</span></div>
                    <div className="mt-1 h-2 rounded-full bg-zinc-100"><div className="h-2 rounded-full bg-amber-500" style={{ width: `${Math.round((count / maxService) * 100)}%` }} /></div>
                  </div>
                ))}
              </div>
            )}
          </section>
          <section className="rounded-2xl border border-teal-900 bg-teal-950 p-5 text-teal-100 shadow-sm">
            <h2 className="font-semibold text-white">Quick actions</h2>
            <div className="mt-3 grid gap-2 text-sm">
              <Link href="/admin/bookings?status=pending" className="flex items-center gap-2 rounded-lg bg-teal-900 px-3 py-2 hover:bg-teal-800"><Clock3 className="h-4 w-4" /> Review pending bookings</Link>
              <Link href="/admin/services" className="flex items-center gap-2 rounded-lg bg-teal-900 px-3 py-2 hover:bg-teal-800"><Sparkles className="h-4 w-4" /> Add or edit a service</Link>
              <Link href="/admin/settings" className="flex items-center gap-2 rounded-lg bg-teal-900 px-3 py-2 hover:bg-teal-800"><Settings2 className="h-4 w-4" /> Clinic hours &amp; settings</Link>
            </div>
            <p className="mt-3 text-xs text-teal-300">Demo clinic — stats reflect demo bookings only.</p>
            <Badge variant="outline" className="mt-2 border-teal-700 text-teal-200">Supabase · RLS protected</Badge>
          </section>
        </div>
      </div>
    </main>
  );
}

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatPrice(price: number | null | undefined, currency = "INR"): string {
  if (price == null) return "Price on consultation";
  const sym = currency === "INR" ? "₹" : currency === "USD" ? "$" : currency === "EUR" ? "€" : `${currency} `;
  return `${sym}${Number(price).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export function formatDateLong(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function formatDateShort(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatTime(t: string): string {
  const [hRaw, mRaw] = t.split(":");
  const h = Number(hRaw); const m = Number(mRaw ?? 0);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function minutesToTime(mins: number): string {
  const h = Math.floor(mins / 60); const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`;
}

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function dayOfWeek(iso: string): number {
  return new Date(`${iso}T00:00:00`).getDay();
}

export type Slot = { start: string; end: string; label: string; providerId?: string; providerName?: string; startAt?: string; endAt?: string; durationMinutes?: number };

export function computeSlots(opts: {
  date: string;
  durationMinutes: number;
  rule: { start_time: string | null; end_time: string | null; break_start: string | null; break_end: string | null; is_closed: boolean } | undefined;
  blocked: { start_time: string | null; end_time: string | null }[];
  taken: { start_time: string; end_time: string }[];
  minNoticeHours: number;
}): Slot[] {
  const { date, durationMinutes, rule, blocked, taken, minNoticeHours } = opts;
  if (!rule || rule.is_closed || !rule.start_time || !rule.end_time) return [];
  const open = toMinutes(rule.start_time);
  const close = toMinutes(rule.end_time);
  const slots: Slot[] = [];
  const now = new Date();
  const isToday = date === todayISO();
  for (let s = open; s + durationMinutes <= close; s += durationMinutes) {
    const e = s + durationMinutes;
    if (rule.break_start && rule.break_end) {
      const bs = toMinutes(rule.break_start), be = toMinutes(rule.break_end);
      if (s < be && e > bs) continue;
    }
    if (blocked.some((b) => {
      if (!b.start_time || !b.end_time) return true;
      return s < toMinutes(b.end_time) && e > toMinutes(b.start_time);
    })) continue;
    if (taken.some((t) => s < toMinutes(t.end_time) && e > toMinutes(t.start_time))) continue;
    if (isToday) {
      const slotDate = new Date(`${date}T${minutesToTime(s)}`);
      const earliest = new Date(now.getTime() + minNoticeHours * 3600_000);
      if (slotDate < earliest) continue;
    }
    slots.push({ start: minutesToTime(s), end: minutesToTime(e), label: formatTime(minutesToTime(s)) });
  }
  return slots;
}

export const STATUS_LABEL: Record<string, string> = {
  held: "Held", expired: "Expired", pending: "Pending", confirmed: "Confirmed", rejected: "Rejected", cancelled: "Cancelled", completed: "Completed",
};

export function statusClasses(status: string): string {
  switch (status) {
    case "held": return "bg-violet-100 text-violet-800 border-violet-200";
    case "expired": return "bg-zinc-100 text-zinc-500 border-zinc-200";
    case "confirmed": return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "pending": return "bg-amber-100 text-amber-800 border-amber-200";
    case "completed": return "bg-sky-100 text-sky-800 border-sky-200";
    case "rejected": return "bg-rose-100 text-rose-800 border-rose-200";
    case "cancelled": return "bg-zinc-200 text-zinc-700 border-zinc-300";
    default: return "bg-zinc-100 text-zinc-700 border-zinc-200";
  }
}

export function slugify(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "service";
}

export function newIdempotencyKey(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

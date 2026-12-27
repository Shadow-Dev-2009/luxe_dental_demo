import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Menu, X, User, LogOut, CalendarDays, ChevronDown, AlertCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase, type ClinicSettings, type Appointment } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { formatDateShort, formatTime, STATUS_LABEL, statusClasses, cn } from "@/lib/utils";
import { CURRENCIES, formatConvertedPrice, formatPhoneDisplay, useCurrency, type CurrencyCode } from "@/lib/international";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function useClinicSettings() {
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  useEffect(() => {
    supabase.from("clinic_settings").select("*").eq("singleton_key", "main").maybeSingle()
      .then(({ data }) => setSettings((data as ClinicSettings) ?? null));
  }, []);
  return settings;
}

export function Logo({ settings, light = false }: { settings: ClinicSettings | null; light?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5 shrink-0" aria-label="Luxe Dental Studio home">
      {settings?.logo_url ? (
        <img src={settings.logo_url} alt="" className="h-9 w-9 rounded-lg object-contain" />
      ) : (
        <span className={cn("flex h-9 w-9 items-center justify-center rounded-lg font-serif text-lg font-bold", light ? "bg-white text-teal-900" : "bg-teal-800 text-white")}>L</span>
      )}
      <span className="leading-tight">
        <span className={cn("block font-serif text-lg font-semibold tracking-tight", light ? "text-white" : "text-zinc-900")}>{settings?.clinic_name ?? "Luxe Dental Studio"}</span>
        <span className={cn("block text-[11px] uppercase tracking-[0.18em]", light ? "text-teal-200" : "text-teal-700")}>Demo Portfolio</span>
      </span>
    </Link>
  );
}


export function CurrencySelector({ className }: { className?: string }) {
  const { currency, setCurrency } = useCurrency();
  return (
    <Select value={currency} onValueChange={(v) => setCurrency(v as CurrencyCode)}>
      <SelectTrigger className={cn("h-9 w-[104px] border-zinc-200 bg-white text-xs font-semibold shadow-sm", className)} aria-label="Display currency">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {CURRENCIES.map((c) => (
          <SelectItem key={c.code} value={c.code}>{c.symbol} {c.code}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function DisplayPrice({ amount, fromCurrency, className }: { amount: number | null | undefined; fromCurrency?: string; className?: string }) {
  const { currency, rates } = useCurrency();
  return <span className={className}>{formatConvertedPrice(amount, fromCurrency ?? "INR", currency, rates)}</span>;
}

const NAV = [
  { href: "/", label: "Home" },
  { href: "/services", label: "Services" },
  { href: "/booking", label: "Book Appointment" },
];

export function CustomerNavbar({ onAccount, onLoginRequired }: { onAccount: () => void; onLoginRequired: () => void }) {
  const [settings] = [useClinicSettings()];
  const { user, profile, signOut } = useAuth();
  const [location, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = async () => { await signOut(); toast.success("Signed out."); navigate("/"); };

  return (
    <header className="sticky top-0 z-40 border-b border-teal-900/10 bg-[#fdfcfa]/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Logo settings={settings} />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href}
              className={cn("rounded-md px-3 py-2 text-sm font-medium transition-colors", location === item.href ? "bg-teal-50 text-teal-900" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900")}>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <CurrencySelector className="hidden sm:flex" />
          {user ? (
            <div className="relative">
              <button onClick={() => setMenuOpen((v) => !v)} className="flex items-center gap-2 rounded-full border border-zinc-200 bg-white py-1.5 pl-1.5 pr-3 text-sm font-medium text-zinc-800 shadow-sm hover:bg-zinc-50" aria-haspopup="menu" aria-expanded={menuOpen}>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-800 text-xs font-bold text-white">{(profile?.full_name || user.email || "U").charAt(0).toUpperCase()}</span>
                <span className="hidden max-w-32 truncate sm:block">{profile?.full_name || user.email}</span>
                <ChevronDown className="h-4 w-4 text-zinc-500" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 z-50 mt-2 w-52 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg" role="menu">
                  <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-100" onClick={() => { setMenuOpen(false); onAccount(); }}><User className="h-4 w-4" /> My Account</button>
                  <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-100" onClick={() => { setMenuOpen(false); navigate("/booking"); }}><CalendarDays className="h-4 w-4" /> Book Appointment</button>
                  {profile?.role === "admin" && (
                    <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-100" onClick={() => { setMenuOpen(false); navigate("/admin"); }}><Sparkles className="h-4 w-4" /> Admin Panel</button>
                  )}
                  <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-700 hover:bg-rose-50" onClick={() => { setMenuOpen(false); void handleLogout(); }}><LogOut className="h-4 w-4" /> Sign Out</button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link href="/sign-in" className="hidden rounded-md px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 sm:block">Sign In</Link>
              <Link href="/register" className="hidden rounded-md bg-teal-800 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-900 sm:block">Create Account</Link>
            </>
          )}
          <button className="rounded-md p-2 text-zinc-700 hover:bg-zinc-100 md:hidden" onClick={() => setOpen((v) => !v)} aria-label="Toggle menu" aria-expanded={open}>
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-zinc-100 bg-white px-4 py-3 md:hidden" aria-label="Mobile">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="block rounded-md px-3 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-100">{item.label}</Link>
          ))}
          {!user && (
            <>
              <Link href="/sign-in" onClick={() => setOpen(false)} className="block rounded-md px-3 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-100">Sign In</Link>
              <Link href="/register" onClick={() => setOpen(false)} className="block rounded-md px-3 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-100">Create Account</Link>
            </>
          )}
          {user && (
            <button onClick={() => { setOpen(false); onAccount(); }} className="block w-full rounded-md px-3 py-2.5 text-left text-sm font-medium text-zinc-800 hover:bg-zinc-100">My Account</button>
          )}
        </nav>
      )}
    </header>
  );
}

export function CustomerFooter() {
  const settings = useClinicSettings();
  return (
    <footer className="border-t border-teal-900/20 bg-teal-950 text-teal-100">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4 lg:px-8">
        <div className="md:col-span-2">
          <Logo settings={settings} light />
          <p className="mt-4 max-w-md text-sm leading-relaxed text-teal-200/90">
            {settings?.description ?? "Portfolio demonstration project. Not a real dental clinic — appointments here are fictional demo bookings only."}
          </p>
          <p className="mt-3 inline-flex rounded-full border border-teal-700 bg-teal-900 px-3 py-1 text-xs font-medium text-teal-200">Demo only — no real patient appointments</p>
        </div>
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Explore</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link href="/" className="hover:text-white">Home</Link></li>
            <li><Link href="/services" className="hover:text-white">Services</Link></li>
            <li><Link href="/booking" className="hover:text-white">Book Appointment</Link></li>
            <li><Link href="/admin/login" className="hover:text-white">Admin Login</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Contact</h3>
          <ul className="mt-3 space-y-2 text-sm text-teal-200/90">
            <li>{settings?.address ?? "Demo address"}</li>
            <li>{formatPhoneDisplay(settings?.phone)}</li>
            <li>{settings?.email ?? ""}</li>
            <li>Mon–Sat · 10:00 AM – 7:00 PM</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-teal-900 py-4 text-center text-xs text-teal-300/80">
        © {new Date().getFullYear()} {settings?.clinic_name ?? "Luxe Dental Studio"} — demonstration portfolio project.
      </div>
    </footer>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge variant="outline" className={cn("font-semibold", statusClasses(status))}>{STATUS_LABEL[status] ?? status}</Badge>;
}

export function BookingRow({ appt, onClick }: { appt: Appointment; onClick?: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-left shadow-sm transition hover:border-teal-300 hover:shadow">
      <span>
        <span className="block text-sm font-semibold text-zinc-900">{appt.services?.name ?? "Dental service"}</span>
        <span className="mt-0.5 block text-xs text-zinc-500">{formatDateShort(appt.appointment_date)} · {formatTime(appt.start_time)} – {formatTime(appt.end_time)} · <DisplayPrice amount={appt.price_snapshot} fromCurrency={appt.currency} /></span>
      </span>
      <StatusBadge status={appt.status} />
    </button>
  );
}

export function LoadingGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-2xl border border-zinc-200 bg-white p-5">
          <Skeleton className="h-6 w-2/3" /><Skeleton className="mt-3 h-4 w-full" /><Skeleton className="mt-2 h-4 w-4/5" /><Skeleton className="mt-4 h-9 w-full" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center">
      <AlertCircle className="mx-auto h-8 w-8 text-zinc-400" />
      <h3 className="mt-3 font-semibold text-zinc-900">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ConfirmDialog({ open, title, body, confirmLabel, danger = false, busy, onCancel, onConfirm }: {
  open: boolean; title: string; body: string; confirmLabel: string; danger?: boolean; busy?: boolean;
  onCancel: () => void; onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onCancel(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={busy}>Keep appointment</Button>
          <Button variant={danger ? "destructive" : "default"} onClick={onConfirm} disabled={busy}>{busy ? "Working…" : confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function Field({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-zinc-500">{hint}</p>}
    </div>
  );
}

export function reasonDialogText(kind: "cancel" | "reject"): string {
  return kind === "cancel" ? "cancel" : "reject";
}

export { Input, Textarea };

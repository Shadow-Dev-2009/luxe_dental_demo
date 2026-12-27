import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { CalendarDays, LayoutDashboard, LogOut, Menu, Settings, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { useClinicSettings, CurrencySelector } from "./shared";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const ITEMS = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/bookings", label: "Bookings", icon: CalendarDays },
  { href: "/admin/services", label: "Services", icon: Sparkles },
  { href: "/admin/settings", label: "Business Settings", icon: Settings },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, profile, loading, signOut } = useAuth();
  const settings = useClinicSettings();
  const [location, navigate] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) navigate("/admin/login");
  }, [loading, user?.id]);

  useEffect(() => { setMobileOpen(false); }, [location]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16">
        <Skeleton className="h-8 w-56" /><Skeleton className="mt-4 h-40 w-full rounded-2xl" />
      </div>
    );
  }

  if (!user) return null;

  if (profile?.role !== "admin") {
    return (
      <main className="mx-auto flex max-w-md flex-col px-4 py-16 text-center">
        <div className="rounded-3xl border border-zinc-200 bg-white p-8 shadow-sm">
          <h1 className="font-serif text-2xl font-semibold text-zinc-900">Admin access required</h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600">
            You&apos;re signed in as <span className="font-semibold">{user.email}</span>, but this account doesn&apos;t have administrator rights.
            Admin roles are granted by the clinic owner in Supabase — accounts can&apos;t promote themselves.
          </p>
          <div className="mt-6 grid gap-2">
            <Button onClick={() => navigate("/")}>Return to website</Button>
            <Button variant="outline" onClick={async () => { await signOut(); navigate("/admin/login"); }}>Sign out &amp; switch account</Button>
          </div>
        </div>
      </main>
    );
  }

  const logout = async () => { await signOut(); toast.success("Signed out of admin."); navigate("/admin/login"); };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-800 font-serif text-lg font-bold text-white">L</span>
        <span className="leading-tight">
          <span className="block font-serif text-base font-semibold text-zinc-900">{settings?.clinic_name ?? "Luxe Dental Studio"}</span>
          <span className="block text-[11px] uppercase tracking-[0.18em] text-teal-700">Admin Portal</span>
        </span>
      </div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Admin">
        {ITEMS.map((item) => (
          <Link key={item.href} href={item.href}
            className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors", location === item.href ? "bg-teal-800 text-white shadow-sm" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900")}>
            <item.icon className="h-4.5 w-4.5" /> {item.label}
          </Link>
        ))}
      </nav>
      <div className="border-t border-zinc-200 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-zinc-500">Display currency</span>
          <CurrencySelector />
        </div>
        <div className="mb-3 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-800 text-sm font-bold text-white">{(profile.full_name || user.email || "A").charAt(0).toUpperCase()}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-zinc-900">{profile.full_name || "Administrator"}</span>
            <span className="block truncate text-xs text-zinc-500">{user.email}</span>
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate("/")} className="w-full">View site</Button>
          <Button variant="outline" size="sm" onClick={() => void logout()} className="w-full text-rose-700 hover:text-rose-800"><LogOut className="mr-1.5 h-3.5 w-3.5" /> Sign out</Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-zinc-100 lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-zinc-200 bg-white lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <button className="absolute inset-0 bg-zinc-900/50" onClick={() => setMobileOpen(false)} aria-label="Close menu" />
          <aside className="absolute left-0 top-0 h-full w-72 bg-white shadow-xl">
            <button className="absolute right-3 top-3 rounded-md p-2 text-zinc-600 hover:bg-zinc-100" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-zinc-200 bg-white px-4 lg:hidden">
          <button className="rounded-md p-2 text-zinc-700 hover:bg-zinc-100" onClick={() => setMobileOpen(true)} aria-label="Open admin menu"><Menu className="h-5 w-5" /></button>
          <span className="font-serif font-semibold text-zinc-900">{settings?.clinic_name ?? "Luxe Dental Studio"}</span>
          <span className="text-[11px] uppercase tracking-wider text-teal-700">Admin</span>
        </header>
        {children}
      </div>
    </div>
  );
}

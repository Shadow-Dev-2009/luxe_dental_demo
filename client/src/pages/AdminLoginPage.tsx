import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ForgotPasswordModal } from "@/components/account-modals";

export default function AdminLoginPage() {
  const { user, profile, loading } = useAuth();
  const [, navigate] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);

  useEffect(() => {
    if (!loading && user && profile?.role === "admin") navigate("/admin");
  }, [loading, user?.id, profile?.role]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email)) { setError("Enter a valid email address."); return; }
    if (password.length < 6) { setError("Password must be at least 6 characters."); return; }
    setBusy(true);
    const { data, error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (err) { setBusy(false); setError("Email or password is incorrect."); return; }
    const { data: prof } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
    setBusy(false);
    if ((prof as { role?: string } | null)?.role !== "admin") {
      await supabase.auth.signOut();
      setError("This account does not have administrator access. Ask the clinic owner to grant the admin role.");
      return;
    }
    toast.success("Welcome to the admin portal.");
    navigate("/admin");
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-teal-950 px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-teal-900 bg-white p-8 shadow-2xl">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-800 text-white"><ShieldCheck className="h-6 w-6" /></span>
        <h1 className="mt-5 font-serif text-3xl font-semibold tracking-tight text-zinc-900">Admin Login</h1>
        <p className="mt-2 text-sm text-zinc-500">Restricted to verified clinic administrators. Customer accounts can&apos;t access this portal.</p>
        <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="ad-email">Admin email</Label>
            <Input id="ad-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@clinic.demo" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ad-password">Password</Label>
            <div className="relative">
              <Input id="ad-password" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pr-10" placeholder="Your password" />
              <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-500 hover:text-zinc-800" aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Verifying…" : "Sign In to Admin"}</Button>
        </form>
        <div className="mt-4 flex items-center justify-between text-sm">
          <button onClick={() => setForgotOpen(true)} className="font-medium text-teal-800 hover:underline">Forgot password?</button>
          <Link href="/" className="text-zinc-500 hover:text-zinc-800">Back to website</Link>
        </div>
        <p className="mt-6 rounded-xl bg-zinc-50 px-4 py-3 text-xs leading-relaxed text-zinc-500">
          First time? Create a patient account on the website, then grant it the admin role in Supabase (Dashboard → SQL Editor):
          <code className="mt-1 block break-all rounded bg-white px-2 py-1 font-mono text-[11px] text-zinc-700">update public.profiles set role = &apos;admin&apos; where email = &apos;you@example.com&apos;;</code>
        </p>
      </div>
      <ForgotPasswordModal open={forgotOpen} onClose={() => setForgotOpen(false)} />
    </main>
  );
}

import { useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import PhoneInput from "@/components/PhoneInput";
import { splitStoredPhone, isValidPhone } from "@/lib/international";

export default function RegisterPage({ onSignedIn }: { onSignedIn: () => void }) {
  const [, navigate] = useLocation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) { setError("Please enter your full name."); return; }
    if (!/^\S+@\S+\.\S+$/.test(email)) { setError("Please enter a valid email address."); return; }
    if (phone.trim()) { const sp = splitStoredPhone(phone); if (!isValidPhone(sp.country.dial, sp.national)) { setError("Please enter a valid phone number for the selected country, or leave it blank."); return; } }
    if (password.length < 6) { setError("Password must be at least 6 characters."); return; }
    if (password !== confirm) { setError("Passwords do not match."); return; }
    setBusy(true);
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: name.trim(), phone: phone.trim() || undefined },
        emailRedirectTo: `${window.location.origin}/sign-in${new URLSearchParams(window.location.search).get("next") === "/booking" ? "?next=%2Fbooking" : ""}`,
      },
    });
    setBusy(false);
    if (err) {
      setError(/already/i.test(err.message) ? "An account with this email already exists. Try signing in instead." : err.message);
      return;
    }
    if (data.session) {
      toast.success("Account created — welcome!");
      onSignedIn();
      const next = new URLSearchParams(window.location.search).get("next");
      navigate(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
    } else {
      setCheckEmail(true);
    }
  };

  if (checkEmail) {
    return (
      <main className="mx-auto flex max-w-md flex-col px-4 py-14 sm:px-6">
        <div className="rounded-3xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-zinc-900">Check your email</h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600">
            We sent a verification link to <span className="font-semibold text-zinc-900">{email}</span>. Click it to verify your account, then sign in.
          </p>
          <Button className="mt-6 w-full" onClick={() => navigate("/sign-in")}>Go to Sign In</Button>
          <p className="mt-3 text-xs text-zinc-400">No email? Check spam, or wait a minute and try again.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex max-w-md flex-col px-4 py-14 sm:px-6">
      <div className="rounded-3xl border border-zinc-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Join Luxe Dental Studio</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-zinc-900">Create Account</h1>
        <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="rg-name">Full name</Label>
            <Input id="rg-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rg-email">Email address</Label>
            <Input id="rg-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rg-phone">Phone number <span className="font-normal text-zinc-400">(optional)</span></Label>
            <PhoneInput id="rg-phone" value={phone} onChange={setPhone} />
            <p className="text-xs text-zinc-400">For appointment reminders. Not verified unless confirmed.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rg-password">Password</Label>
            <div className="relative">
              <Input id="rg-password" type={show ? "text" : "password"} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pr-10" placeholder="At least 6 characters" />
              <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-500 hover:text-zinc-800" aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rg-confirm">Confirm password</Label>
            <Input id="rg-confirm" type={show ? "text" : "password"} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repeat your password" />
          </div>
          {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Creating account…" : "Create Account"}</Button>
        </form>
        <p className="mt-4 text-center text-sm text-zinc-500">
          Already have an account? <Link href="/sign-in" className="font-semibold text-teal-800 hover:underline">Sign In</Link>
        </p>
      </div>
    </main>
  );
}

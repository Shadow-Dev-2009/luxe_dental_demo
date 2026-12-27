import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ArrowRight, CalendarCheck2, Clock3, HeartPulse, MapPin, Phone, ShieldCheck, Sparkles, Star } from "lucide-react";
import { supabase, type Service, type Testimonial, type Provider } from "@/lib/supabase";
import { formatPhoneDisplay } from "@/lib/international";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useClinicSettings, LoadingGrid, EmptyState, DisplayPrice } from "@/components/shared";

const SERVICE_ICONS = [Sparkles, ShieldCheck, HeartPulse, CalendarCheck2];

export default function HomePage({ onBook }: { onBook: (serviceId?: string) => void }) {
  const settings = useClinicSettings();
  const [services, setServices] = useState<Service[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [s, t, p] = await Promise.all([
        supabase.from("services").select("*").eq("is_active", true).order("sort_order").limit(6),
        supabase.from("testimonials").select("*").eq("is_published", true).order("created_at", { ascending: false }).limit(3),
        supabase.from("providers").select("*").eq("is_active", true).order("sort_order").limit(4),
      ]);
      if (s.error) setError(s.error.message);
      setServices((s.data ?? []) as Service[]);
      setTestimonials((t.data ?? []) as Testimonial[]);
      setProviders((p.data ?? []) as Provider[]);
      setLoading(false);
    })();
  }, []);

  return (
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden bg-teal-950 text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-teal-800/50 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">
          <div>
            <Badge className="border-teal-700 bg-teal-900 text-teal-200">Demo portfolio project</Badge>
            <h1 className="mt-5 font-serif text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
              {settings?.tagline ?? "Gentle, modern dentistry"}
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-teal-100/90 sm:text-lg">
              {settings?.description ?? "A calm, professional clinic experience — browse services, pick a time that suits you, and book in under a minute."}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" className="bg-white text-teal-950 hover:bg-teal-50" onClick={() => onBook()}>
                <CalendarCheck2 className="mr-2 h-5 w-5" /> Book Appointment
              </Button>
              <Link href="/services"><Button size="lg" variant="outline" className="border-teal-600 bg-transparent text-white hover:bg-teal-900 hover:text-white">View Services <ArrowRight className="ml-2 h-4 w-4" /></Button></Link>
            </div>
            <p className="mt-4 text-xs text-teal-300">Demonstration site — bookings are fictional and no real appointments are made.</p>
            <div className="mt-10 grid max-w-lg grid-cols-3 gap-4 text-center sm:text-left">
              {[
                { k: "Mon–Sat", v: "10 AM – 7 PM" },
                { k: "30–60 min", v: "Typical visits" },
                { k: "Same-week", v: "Easy booking" },
              ].map((x) => (
                <div key={x.k} className="rounded-2xl border border-teal-800 bg-teal-900/60 px-3 py-3">
                  <p className="font-serif text-base font-semibold sm:text-lg">{x.k}</p>
                  <p className="text-[11px] uppercase tracking-wide text-teal-300">{x.v}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="hidden items-end lg:flex" aria-hidden>
            <div className="w-full rounded-3xl border border-teal-800 bg-teal-900/70 p-6 backdrop-blur">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-300">How booking works</p>
              <ol className="mt-4 space-y-4">
                {["Choose your service", "Pick a date and a free time slot", "Confirm your details — we’ll hold your request", "The clinic confirms your appointment"].map((step, i) => (
                  <li key={step} className="flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white font-serif text-sm font-bold text-teal-950">{i + 1}</span>
                    <span className="pt-0.5 text-sm text-teal-50">{step}</span>
                  </li>
                ))}
              </ol>
              <div className="mt-6 rounded-2xl bg-teal-950/70 p-4 text-sm text-teal-200">
                <Clock3 className="mr-2 inline h-4 w-4 text-amber-300" />
                Slots respect working hours, breaks and blocked dates — checked again by the server when you book.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured services */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Our services</p>
            <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-zinc-900">Featured treatments</h2>
          </div>
          <Link href="/services" className="inline-flex items-center gap-1 text-sm font-semibold text-teal-800 hover:underline">See all services <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {loading ? <div className="mt-8"><LoadingGrid count={6} /></div>
          : error ? <div className="mt-8"><EmptyState title="Services unavailable" body={error} /></div>
          : services.length === 0 ? <div className="mt-8"><EmptyState title="No services listed yet" body="Please check back soon — services will appear here once the clinic adds them." /></div>
          : (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((svc, i) => {
                const Icon = SERVICE_ICONS[i % SERVICE_ICONS.length];
                return (
                  <article key={svc.id} className="group flex flex-col rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md">
                    {svc.image_url ? (
                      <img src={svc.image_url} alt="" className="mb-4 h-36 w-full rounded-xl object-cover" loading="lazy" />
                    ) : (
                      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><Icon className="h-6 w-6" /></span>
                    )}
                    <h3 className="font-serif text-xl font-semibold text-zinc-900">{svc.name}</h3>
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-zinc-600">{svc.short_description ?? svc.description}</p>
                    <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-4">
                      <span className="text-sm"><span className="font-bold text-zinc-900"><DisplayPrice amount={svc.price} fromCurrency={svc.currency} /></span> <span className="text-zinc-400">· {svc.duration_minutes} min</span></span>
                      <Button size="sm" onClick={() => onBook(svc.id)}>Book Now</Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
      </section>

      {/* Why choose us + team */}
      <section className="bg-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Why choose us</p>
            <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-zinc-900">Care that feels calm, not clinical</h2>
            <ul className="mt-6 space-y-4">
              {[
                { icon: ShieldCheck, t: "Honest, upfront pricing", d: "Prices are shown before you book. Any treatment-dependent changes are confirmed with you first." },
                { icon: Clock3, t: "On-time appointments", d: "Structured scheduling with breaks built in, so visits start close to their booked time." },
                { icon: HeartPulse, t: "Gentle-first approach", d: "We explain every step, check in often, and never rush a nervous patient." },
              ].map((f) => (
                <li key={f.t} className="flex gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><f.icon className="h-5 w-5" /></span>
                  <span><span className="block font-semibold text-zinc-900">{f.t}</span><span className="text-sm text-zinc-600">{f.d}</span></span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Meet the team</p>
            <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-zinc-900">Friendly faces, demo profiles</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {providers.length === 0 ? <p className="text-sm text-zinc-500">Team profiles coming soon.</p> : providers.map((p) => (
                <div key={p.id} className="rounded-2xl border border-zinc-200 bg-[#fdfcfa] p-5">
                  {p.avatar_url ? <img src={p.avatar_url} alt="" className="mb-3 h-14 w-14 rounded-full object-cover" loading="lazy" /> : (
                    <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-teal-800 font-serif text-xl font-bold text-white">{p.full_name.charAt(0)}</span>
                  )}
                  <h3 className="font-semibold text-zinc-900">{p.full_name}</h3>
                  {p.title && <p className="text-xs font-medium uppercase tracking-wide text-teal-700">{p.title}</p>}
                  {p.bio && <p className="mt-2 text-sm text-zinc-600">{p.bio}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Patient stories</p>
        <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-zinc-900">What patients say</h2>
        {testimonials.length === 0 ? (
          <p className="mt-6 text-sm text-zinc-500">No published testimonials yet.</p>
        ) : (
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {testimonials.map((t) => (
              <figure key={t.id} className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
                <div className="flex gap-0.5" aria-label={`${t.rating} out of 5 stars`}>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className={i < t.rating ? "h-4 w-4 fill-amber-400 text-amber-400" : "h-4 w-4 text-zinc-300"} />
                  ))}
                </div>
                <blockquote className="mt-3 text-sm leading-relaxed text-zinc-700">“{t.content}”</blockquote>
                <figcaption className="mt-4 text-sm">
                  <span className="font-semibold text-zinc-900">{t.patient_name}</span>
                  {t.service_name && <span className="text-zinc-500"> · {t.service_name}</span>}
                  {t.is_sample && <span className="mt-1 block text-[11px] font-medium uppercase tracking-wide text-teal-700">Sample testimonial — demo content</span>}
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>

      {/* Contact / location */}
      <section className="border-t border-zinc-200 bg-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-3 lg:px-8">
          <div>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><MapPin className="h-5 w-5" /></span>
            <h3 className="mt-3 font-semibold text-zinc-900">Visit us</h3>
            <p className="mt-1 text-sm text-zinc-600">{settings?.address ?? "Demo address — replace in Admin Settings"}</p>
            <a className="mt-2 inline-block text-sm font-semibold text-teal-800 hover:underline" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings?.address ?? "dental clinic")}`} target="_blank" rel="noreferrer">Get directions</a>
          </div>
          <div>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><Phone className="h-5 w-5" /></span>
            <h3 className="mt-3 font-semibold text-zinc-900">Contact</h3>
            <p className="mt-1 text-sm text-zinc-600">{formatPhoneDisplay(settings?.phone)}<br />{settings?.email ?? ""}</p>
          </div>
          <div>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><Clock3 className="h-5 w-5" /></span>
            <h3 className="mt-3 font-semibold text-zinc-900">Opening hours</h3>
            <p className="mt-1 text-sm text-zinc-600">Monday – Saturday<br />10:00 AM – 7:00 PM<br />Sunday closed</p>
          </div>
        </div>
      </section>
    </main>
  );
}

import { useEffect, useMemo, useState } from "react";
import { Clock3, Search } from "lucide-react";
import { supabase, type Service } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { LoadingGrid, EmptyState, DisplayPrice } from "@/components/shared";

export default function ServicesPage({ onBook }: { onBook: (serviceId?: string) => void }) {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data, error: err } = await supabase.from("services").select("*").order("sort_order").limit(100);
      if (err) setError(err.message);
      setServices((data ?? []) as Service[]);
      setLoading(false);
    })();
  }, []);

  const categories = useMemo(() => ["All", ...Array.from(new Set(services.map((s) => s.category).filter(Boolean) as string[]))], [services]);
  const visible = services.filter((s) => {
    const matchesCat = category === "All" || s.category === category;
    const q = query.trim().toLowerCase();
    const matchesQ = !q || s.name.toLowerCase().includes(q) || (s.short_description ?? "").toLowerCase().includes(q) || (s.description ?? "").toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });

  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Treatments & pricing</p>
      <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight text-zinc-900">Our Services</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-600">
        Transparent starting prices before you book. Where a final price depends on your treatment, the clinic confirms it with you before any work begins.
      </p>
      <p className="mt-2 text-xs text-zinc-400">Prices are shown in your selected currency using approximate exchange rates. The clinic&rsquo;s listed price remains the final price.</p>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search services…" className="pl-9" aria-label="Search services" />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
          {categories.map((c) => (
            <button key={c} onClick={() => setCategory(c)} className={category === c ? "rounded-full bg-teal-800 px-4 py-2 text-sm font-semibold text-white" : "rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"}>{c}</button>
          ))}
        </div>
      </div>

      <div className="mt-8">
        {loading ? <LoadingGrid count={6} />
          : error ? <EmptyState title="Couldn’t load services" body={error} action={<Button variant="outline" onClick={() => window.location.reload()}>Try again</Button>} />
          : visible.length === 0 ? <EmptyState title="No services found" body="Try a different search or category." />
          : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((svc) => (
                <article key={svc.id} className={svc.is_active ? "flex flex-col rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm" : "flex flex-col rounded-2xl border border-zinc-200 bg-zinc-50 p-6 opacity-70"}>
                  {svc.image_url && <img src={svc.image_url} alt="" className="mb-4 h-36 w-full rounded-xl object-cover" loading="lazy" />}
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-serif text-xl font-semibold text-zinc-900">{svc.name}</h2>
                    {svc.is_active ? <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">Available</Badge> : <Badge variant="secondary">Unavailable</Badge>}
                  </div>
                  {svc.category && <p className="mt-1 text-xs font-medium uppercase tracking-wide text-teal-700">{svc.category}</p>}
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-zinc-600">{svc.description ?? svc.short_description}</p>
                  <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-4">
                    <span className="text-sm">
                      <span className="font-bold text-zinc-900"><DisplayPrice amount={svc.price} fromCurrency={svc.currency} /></span>
                      <span className="ml-2 inline-flex items-center gap-1 text-zinc-500"><Clock3 className="h-3.5 w-3.5" /> {svc.duration_minutes} min</span>
                    </span>
                    <Button size="sm" disabled={!svc.is_active} onClick={() => onBook(svc.id)}>{svc.is_active ? "Book Now" : "Unavailable"}</Button>
                  </div>
                </article>
              ))}
            </div>
          )}
      </div>
    </main>
  );
}

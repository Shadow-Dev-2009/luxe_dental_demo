import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, Upload } from "lucide-react";
import { supabase, type Service } from "@/lib/supabase";
import { slugify } from "@/lib/utils";
import { DisplayPrice } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Draft = {
  name: string; slug: string; category: string; short_description: string; description: string;
  price: string; currency: string; duration_minutes: string; image_url: string; is_active: boolean; sort_order: string;
};

const EMPTY: Draft = { name: "", slug: "", category: "", short_description: "", description: "", price: "", currency: "INR", duration_minutes: "30", image_url: "", is_active: true, sort_order: "0" };

export default function AdminServicesPage() {
  const [items, setItems] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Service | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Service | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    setLoading(true); setError(null);
    const { data, error: err } = await supabase.from("services").select("*").order("sort_order").limit(200);
    if (err) setError(err.message);
    setItems((data ?? []) as Service[]);
    setLoading(false);
  };

  useEffect(() => { void load(); }, []);

  const openCreate = () => { setDraft(EMPTY); setFormError(null); setCreating(true); };
  const openEdit = (s: Service) => {
    setDraft({
      name: s.name, slug: s.slug, category: s.category ?? "", short_description: s.short_description ?? "",
      description: s.description ?? "", price: s.price != null ? String(s.price) : "", currency: s.currency,
      duration_minutes: String(s.duration_minutes), image_url: s.image_url ?? "", is_active: s.is_active, sort_order: String(s.sort_order),
    });
    setFormError(null); setEditing(s);
  };

  const uploadImage = async (file: File) => {
    if (!file.type.startsWith("image/")) { toast.error("Please choose an image file."); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error("Image must be under 5 MB."); return; }
    setUploading(true);
    const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `services/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: err } = await supabase.storage.from("service-images").upload(path, file, { contentType: file.type, upsert: false });
    if (err) { setUploading(false); toast.error(err.message); return; }
    const { data } = supabase.storage.from("service-images").getPublicUrl(path);
    setDraft((d) => ({ ...d, image_url: data.publicUrl }));
    setUploading(false);
    toast.success("Image uploaded.");
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (draft.name.trim().length < 2) { setFormError("Service name is required."); return; }
    const price = draft.price.trim() === "" ? null : Number(draft.price);
    if (price != null && (!Number.isFinite(price) || price < 0)) { setFormError("Enter a valid price, or leave it blank for “price on consultation”."); return; }
    const duration = Number(draft.duration_minutes);
    if (!Number.isInteger(duration) || duration < 5 || duration > 480) { setFormError("Duration must be a whole number between 5 and 480 minutes."); return; }
    const payload = {
      name: draft.name.trim(),
      slug: slugify(draft.slug.trim() || draft.name),
      category: draft.category.trim() || null,
      short_description: draft.short_description.trim() || null,
      description: draft.description.trim() || null,
      price,
      currency: draft.currency.trim().toUpperCase() || "INR",
      duration_minutes: duration,
      image_url: draft.image_url.trim() || null,
      is_active: draft.is_active,
      sort_order: Number(draft.sort_order) || 0,
    };
    setBusy(true);
    const { error: err } = editing
      ? await supabase.from("services").update(payload).eq("id", editing.id)
      : await supabase.from("services").insert(payload);
    setBusy(false);
    if (err) { setFormError(/slug|duplicate|unique/i.test(err.message) ? "That slug is already in use — try a different one." : err.message); return; }
    toast.success(editing ? "Service updated." : "Service created.");
    setEditing(null); setCreating(false);
    await load();
  };

  const toggleActive = async (s: Service) => {
    const { error: err } = await supabase.from("services").update({ is_active: !s.is_active }).eq("id", s.id);
    if (err) { toast.error(err.message); return; }
    toast.success(s.is_active ? "Service deactivated — hidden from booking." : "Service activated.");
    await load();
  };

  const doDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    const { error: err } = await supabase.from("services").delete().eq("id", deleting.id);
    setBusy(false);
    if (err) {
      toast.error("Can’t delete: this service has booking history. Deactivate it instead so past appointments stay intact.");
      setDeleting(null); return;
    }
    toast.success("Service deleted.");
    setDeleting(null);
    await load();
  };

  const formOpen = creating || !!editing;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-zinc-900">Services Management</h1>
          <p className="mt-1 text-sm text-zinc-500">Prices, durations and availability shown to patients. Deactivating a service never deletes its booking history.</p>
        </div>
        <Button onClick={openCreate}><Plus className="mr-2 h-4 w-4" /> Add Service</Button>
      </div>

      {error && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {loading ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-48 rounded-2xl" />)
          : items.length === 0 ? <p className="text-sm text-zinc-500">No services yet — add your first one.</p>
          : items.map((s) => (
            <article key={s.id} className="flex flex-col rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              {s.image_url && <img src={s.image_url} alt="" className="mb-3 h-32 w-full rounded-xl object-cover" loading="lazy" />}
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-serif text-lg font-semibold text-zinc-900">{s.name}</h2>
                <Badge className={s.is_active ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100" : "bg-zinc-200 text-zinc-600 hover:bg-zinc-200"}>{s.is_active ? "Active" : "Inactive"}</Badge>
              </div>
              <p className="mt-1 text-xs text-zinc-400">/{s.slug}{s.category ? ` · ${s.category}` : ""}</p>
              <p className="mt-2 line-clamp-2 flex-1 text-sm text-zinc-600">{s.short_description ?? s.description}</p>
              <p className="mt-3 text-sm"><span className="font-bold text-zinc-900"><DisplayPrice amount={s.price} fromCurrency={s.currency} /></span> <span className="text-zinc-400">· {s.duration_minutes} min</span></p>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-4">
                <Button size="sm" variant="outline" onClick={() => openEdit(s)}><Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit</Button>
                <label className="flex items-center gap-2 text-xs font-medium text-zinc-600">
                  <Switch checked={s.is_active} onCheckedChange={() => void toggleActive(s)} aria-label={`Toggle ${s.name}`} /> {s.is_active ? "Bookable" : "Hidden"}
                </label>
                <Button size="sm" variant="ghost" className="ml-auto text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => setDeleting(s)}><Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete</Button>
              </div>
            </article>
          ))}
      </div>

      <Dialog open={formOpen} onOpenChange={(v) => { if (!v) { setCreating(false); setEditing(null); } }}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Service" : "Add Service"}</DialogTitle>
            <DialogDescription>Changes apply to new bookings immediately. Existing appointments keep their original price.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            {formError && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{formError}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="sv-name">Service name *</Label><Input id="sv-name" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} /></div>
              <div className="space-y-1.5"><Label htmlFor="sv-slug">Slug</Label><Input id="sv-slug" value={draft.slug} onChange={(e) => setDraft((d) => ({ ...d, slug: e.target.value }))} placeholder="auto from name" /></div>
              <div className="space-y-1.5"><Label htmlFor="sv-cat">Category</Label><Input id="sv-cat" value={draft.category} onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))} placeholder="e.g. Hygiene" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="sv-price">Price</Label><Input id="sv-price" type="number" min="0" step="1" value={draft.price} onChange={(e) => setDraft((d) => ({ ...d, price: e.target.value }))} placeholder="Blank = on consultation" /></div>
                <div className="space-y-1.5"><Label htmlFor="sv-cur">Currency</Label><Input id="sv-cur" value={draft.currency} onChange={(e) => setDraft((d) => ({ ...d, currency: e.target.value }))} /></div>
              </div>
              <div className="space-y-1.5"><Label htmlFor="sv-dur">Duration (minutes) *</Label><Input id="sv-dur" type="number" min="5" max="480" step="5" value={draft.duration_minutes} onChange={(e) => setDraft((d) => ({ ...d, duration_minutes: e.target.value }))} /></div>
              <div className="space-y-1.5"><Label htmlFor="sv-sort">Sort order</Label><Input id="sv-sort" type="number" value={draft.sort_order} onChange={(e) => setDraft((d) => ({ ...d, sort_order: e.target.value }))} /></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="sv-short">Short description</Label><Input id="sv-short" value={draft.short_description} onChange={(e) => setDraft((d) => ({ ...d, short_description: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label htmlFor="sv-desc">Full description</Label><Textarea id="sv-desc" rows={4} value={draft.description} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} /></div>
            <div className="space-y-1.5">
              <Label htmlFor="sv-img">Image URL or upload</Label>
              <div className="flex gap-2">
                <Input id="sv-img" value={draft.image_url} onChange={(e) => setDraft((d) => ({ ...d, image_url: e.target.value }))} placeholder="https://…" className="flex-1" />
                <label className="inline-flex cursor-pointer items-center rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
                  <Upload className="mr-1.5 h-4 w-4" /> {uploading ? "Uploading…" : "Upload"}
                  <input type="file" accept="image/*" className="sr-only" disabled={uploading} onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadImage(f); e.target.value = ""; }} />
                </label>
              </div>
              {draft.image_url && <img src={draft.image_url} alt="" className="mt-2 h-28 w-full rounded-xl object-cover" />}
              <p className="text-xs text-zinc-400">Images up to 5 MB. Stored in the public <code>service-images</code> bucket.</p>
            </div>
            <label className="flex items-center gap-3 rounded-xl bg-zinc-50 px-4 py-3 text-sm font-medium text-zinc-800">
              <Switch checked={draft.is_active} onCheckedChange={(v) => setDraft((d) => ({ ...d, is_active: v }))} />
              Active — visible and bookable by patients
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => { setCreating(false); setEditing(null); }} disabled={busy}>Cancel</Button>
              <Button type="submit" disabled={busy || uploading}>{busy ? "Saving…" : editing ? "Save changes" : "Create service"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(v) => { if (!v) setDeleting(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete “{deleting?.name}”?</DialogTitle>
            <DialogDescription>Permanently removes this service. If it has any bookings, deletion will be blocked — deactivate it instead to preserve history.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={busy}>Keep service</Button>
            <Button variant="destructive" onClick={() => void doDelete()} disabled={busy}>{busy ? "Deleting…" : "Delete service"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

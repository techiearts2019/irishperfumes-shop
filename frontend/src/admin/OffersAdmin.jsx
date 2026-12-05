import { useState } from "react";
import { Plus, Pencil, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useAdmin, PageHead, Card, Field, inputCls, Btn } from "@/admin/ui";
import { useSettings } from "@/admin/Discounts";
import { BannersManager } from "@/admin/BannersAdmin";
import { CATEGORIES, errMsg, fmtDay, imgSrc } from "@/lib/api";

const blank = { title: "", text: "", image: "", link_type: "sale", link_value: "", end_date: "", show_home: true, active: true, sort: 0 };

const OfferForm = ({ offer, call, products, onClose, onSaved }) => {
  const [f, setF] = useState({ ...blank, ...offer, end_date: offer.end_date || "" });
  const [uploading, setUploading] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const upload = async (file) => {
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    try { const { data } = await call("post", "/admin/upload", fd); set("image", data.url); } catch (e) { toast.error(errMsg(e, "Upload failed")); }
    setUploading(false);
  };
  const save = async () => {
    const body = { title: f.title, text: f.text, image: f.image, link_type: f.link_type, link_value: f.link_value, end_date: f.end_date || null, show_home: f.show_home, active: f.active, sort: Number(f.sort) || 0 };
    try {
      if (offer.id) await call("put", `/admin/offers/${offer.id}`, body);
      else await call("post", "/admin/offers", body);
      toast.success("Offer saved");
      onSaved();
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg bg-[#FAF8F5] max-h-[90vh] overflow-y-auto" data-testid="offer-form" data-lenis-prevent>
        <DialogTitle className="font-display text-3xl font-normal text-[#012967]">{offer.id ? "Edit offer" : "New offer"}</DialogTitle>
        <Field label="Title"><input data-testid="of-title" className={inputCls} value={f.title} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Short text"><input data-testid="of-text" className={inputCls} value={f.text} onChange={(e) => set("text", e.target.value)} /></Field>
        <div className="flex gap-3 items-center">
          {f.image && <img src={imgSrc(f.image)} alt="" className="w-24 h-16 rounded-lg object-cover" />}
          <label className="inline-flex items-center gap-2 text-sm border border-dashed border-[#6F7F96]/50 rounded-full px-4 py-2 cursor-pointer" data-testid="of-upload">
            <Upload className="w-4 h-4" /> {uploading ? "Uploading…" : "Upload banner image"}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Links to"><select data-testid="of-link-type" className={inputCls} value={f.link_type} onChange={(e) => { set("link_type", e.target.value); set("link_value", ""); }}>
            <option value="sale">Sale grid</option><option value="category">A category</option><option value="product">A product</option><option value="shop">Whole shop</option></select></Field>
          {f.link_type === "category" && <Field label="Category"><select data-testid="of-link-value" className={inputCls} value={f.link_value} onChange={(e) => set("link_value", e.target.value)}><option value="">Choose…</option>{CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></Field>}
          {f.link_type === "product" && <Field label="Product"><select data-testid="of-link-value" className={inputCls} value={f.link_value} onChange={(e) => set("link_value", e.target.value)}><option value="">Choose…</option>{products.map((p) => <option key={p.id} value={p.slug}>{p.name}</option>)}</select></Field>}
          <Field label="Ends on"><input data-testid="of-end" type="date" className={inputCls} value={f.end_date} onChange={(e) => set("end_date", e.target.value)} /></Field>
          <Field label="Order (lower first)"><input type="number" className={inputCls} value={f.sort} onChange={(e) => set("sort", e.target.value)} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><Switch data-testid="of-home" checked={f.show_home} onCheckedChange={(v) => set("show_home", v)} /> Show on home page</label>
        <label className="flex items-center gap-2 text-sm"><Switch data-testid="of-active" checked={f.active} onCheckedChange={(v) => set("active", v)} /> Active</label>
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn data-testid="of-save" disabled={uploading} onClick={save}>Save offer</Btn></div>
      </DialogContent>
    </Dialog>
  );
};

const LINKS = [["none", "No link"], ["offer", "An offer"], ["category", "A category"], ["product", "A product"], ["sale", "Sale grid"], ["shop", "Whole shop"]];

const AnnLink = ({ m, k, onChange, offers, products }) => {
  const t = m.link_type || "none";
  const opts = { offer: offers.map((o) => [o.id, o.title]), category: CATEGORIES.map((c) => [c.value, c.label]), product: products.map((p) => [p.slug, p.name]) }[t];
  return (
    <div className="grid sm:grid-cols-2 gap-3 sm:col-span-2">
      <Field label="Tapping opens"><select data-testid={`announcement-link-type-${k}`} className={inputCls} value={t} onChange={(e) => onChange({ link_type: e.target.value, link_value: "" })}>
        {LINKS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      {opts && <Field label="Choose"><select data-testid={`announcement-link-value-${k}`} className={inputCls} value={m.link_value || ""} onChange={(e) => onChange({ link_value: e.target.value })}>
        <option value="">Choose…</option>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>}
    </div>
  );
};

const StoreSettings = ({ offers, products }) => {
  const { s, setS, save } = useSettings();
  if (!s) return null;
  const msgs = s.announcements || [];
  const setMsg = (k, patch) => setS({ ...s, announcements: msgs.map((m, j) => (j === k ? { ...m, ...patch } : m)) });
  const submit = () => {
    const bad = msgs.findIndex((m) => ["offer", "category", "product"].includes(m.link_type) && !m.link_value);
    if (bad >= 0) return toast.error(`Message ${bad + 1}: choose where it links to.`);
    save(s);
  };
  return (
    <Card className="p-6 mb-6" data-testid="store-settings">
      <p className="eyebrow mb-1">Announcement bar</p>
      <p className="text-xs text-[#6E645E] mb-4">Messages rotate every 5 seconds. With an end date, a message shows a live countdown in its final 48 hours and disappears once it ends (11:59 pm India time). Pick a link to make a message tappable.</p>
      <div className="space-y-5">
        {msgs.map((m, k) => (
          <div key={k} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_180px_auto] gap-3 items-end pb-5 border-b border-[#E8E0D6] last:border-0" data-testid={`announcement-row-${k}`}>
            <Field label={`Message ${k + 1}`} className="col-span-2 sm:col-span-1"><input data-testid={`announcement-text-${k}`} maxLength={200} className={inputCls} value={m.text || ""} onChange={(e) => setMsg(k, { text: e.target.value })} /></Field>
            <Field label="Ends on (optional)"><input data-testid={`announcement-end-${k}`} type="date" className={inputCls} value={m.end || ""} onChange={(e) => setMsg(k, { end: e.target.value })} /></Field>
            <button data-testid={`announcement-remove-${k}`} onClick={() => setS({ ...s, announcements: msgs.filter((_, j) => j !== k) })} className="p-3 mb-0.5" aria-label="Remove message"><Trash2 className="w-4 h-4 text-[#6E645E]" /></button>
            <AnnLink m={m} k={k} offers={offers} products={products} onChange={(p) => setMsg(k, p)} />
          </div>
        ))}
      </div>
      {msgs.length < 10 && (
        <button data-testid="announcement-add" onClick={() => setS({ ...s, announcements: [...msgs, { text: "", end: "", link_type: "none", link_value: "" }] })} className="text-sm mt-3 inline-flex items-center gap-1 text-[#012967]"><Plus className="w-4 h-4" /> Add message</button>
      )}
      <p className="eyebrow mt-8 mb-3">Shipping</p>
      <div className="grid sm:grid-cols-4 gap-4 items-end">
        <Field label="Shipping fee ₹"><input data-testid="settings-shipping-fee" type="number" className={inputCls} value={s.shipping_fee ?? 0} onChange={(e) => setS({ ...s, shipping_fee: e.target.value })} /></Field>
        <Field label="Free shipping above ₹"><input data-testid="settings-free-threshold" type="number" className={inputCls} value={s.free_shipping_threshold ?? 0} onChange={(e) => setS({ ...s, free_shipping_threshold: e.target.value })} /></Field>
      </div>
      <Btn className="mt-5" data-testid="save-settings" onClick={submit}>Save</Btn>
    </Card>
  );
};

export default function OffersAdmin() {
  const { data, reload, call } = useAdmin("/admin/offers");
  const { data: prods } = useAdmin("/admin/products");
  const [editing, setEditing] = useState(null);
  const items = Array.isArray(data) ? data : [];
  const remove = async (o) => {
    if (!window.confirm(`Delete the offer “${o.title}”?`)) return;
    try { await call("delete", `/admin/offers/${o.id}`); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div data-testid="admin-offers">
      <PageHead title="Offers & banners" sub="Home page slider, offer cards and the announcement bar"><Btn data-testid="add-offer-btn" onClick={() => setEditing({})}><Plus className="w-4 h-4" /> New offer</Btn></PageHead>
      <BannersManager />
      <StoreSettings offers={items} products={Array.isArray(prods) ? prods : []} />
      <p className="font-display text-3xl text-[#012967] mb-4">Offer cards</p>
      <Card className="divide-y divide-[#F0EAE2]">
        {!items.length && <p className="p-6 text-sm text-[#6E645E]">No offers yet.</p>}
        {items.map((o) => {
          const expired = o.end_date && o.end_date < new Date().toISOString().slice(0, 10);
          return (
            <div key={o.id} className="flex items-center gap-4 p-4" data-testid={`offer-row-${o.id}`}>
              <img src={imgSrc(o.image)} alt="" className="w-20 h-14 rounded-lg object-cover bg-[#F5EFE6]" />
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{o.title}</p>
                <p className="text-xs text-[#6E645E]">{o.end_date ? `Ends ${fmtDay(o.end_date)}` : "No end date"} · {o.show_home ? "On home page" : "Offers page only"}{!o.active ? " · Off" : ""}{expired ? " · Expired" : ""}</p>
              </div>
              <Btn variant="ghost" className="!px-3" onClick={() => setEditing(o)} data-testid={`edit-offer-${o.id}`}><Pencil className="w-4 h-4" /></Btn>
              <Btn variant="ghost" className="!px-3" onClick={() => remove(o)} data-testid={`delete-offer-${o.id}`}><Trash2 className="w-4 h-4" /></Btn>
            </div>
          );
        })}
      </Card>
      {editing && <OfferForm offer={editing} call={call} products={Array.isArray(prods) ? prods : []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

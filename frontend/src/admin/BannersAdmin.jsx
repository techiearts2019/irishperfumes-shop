import { useState } from "react";
import { Plus, Pencil, Trash2, Upload, Smartphone, Monitor } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useAdmin, PageHead, Card, Field, inputCls, Btn } from "@/admin/ui";
import { CATEGORIES, errMsg, fmtDay, imgSrc } from "@/lib/api";

const blank = { image: "", mobile_image: "", alt: "", link_type: "offer", link_value: "", start_date: "", end_date: "", active: true, sort: 0 };
const today = () => new Date().toISOString().slice(0, 10);
const schedule = (b) => {
  if (b.end_date && b.end_date < today()) return "Ended";
  if (b.start_date && b.start_date > today()) return `Starts ${fmtDay(b.start_date)}`;
  return b.end_date ? `Live until ${fmtDay(b.end_date)}` : "Always on";
};

const ImagePick = ({ label, hint, value, onChange, call, testid, tall }) => {
  const [busy, setBusy] = useState(false);
  const upload = async (file) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) return toast.error("Image is over 8 MB");
    setBusy(true);
    const fd = new FormData();
    fd.append("file", file);
    try { const { data } = await call("post", "/admin/upload", fd); onChange(data.url); } catch (e) { toast.error(errMsg(e, "Upload failed")); }
    setBusy(false);
  };
  return (
    <div>
      <p className="text-xs text-[#6E645E]">{label}</p>
      <p className="text-[11px] text-[#6E645E] mb-2">{hint}</p>
      <div className="flex items-end gap-3">
        {value ? <img src={imgSrc(value)} alt="" className={`${tall ? "w-20 h-24" : "w-40 h-16"} rounded-lg object-cover bg-[#F5EFE6]`} /> : null}
        <label className="inline-flex items-center gap-2 text-sm border border-dashed border-[#6F7F96]/60 rounded-full px-4 py-2 cursor-pointer" data-testid={testid}>
          <Upload className="w-4 h-4" /> {busy ? "Uploading…" : value ? "Replace" : "Upload"}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {value && !tall ? null : value ? <button className="text-xs underline" onClick={() => onChange("")}>Remove</button> : null}
      </div>
    </div>
  );
};

const BannerForm = ({ banner, call, offers, products, onClose, onSaved }) => {
  const [f, setF] = useState({ ...blank, ...banner, start_date: banner.start_date || "", end_date: banner.end_date || "" });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    if (!f.image) return toast.error("Please upload the desktop banner image.");
    if (["offer", "category", "product"].includes(f.link_type) && !f.link_value) return toast.error("Please choose where the banner links to.");
    if (f.start_date && f.end_date && f.end_date < f.start_date) return toast.error("The end date must be after the start date.");
    const body = { image: f.image, mobile_image: f.mobile_image || "", alt: f.alt, link_type: f.link_type, link_value: f.link_value, start_date: f.start_date || null, end_date: f.end_date || null, active: f.active, sort: Number(f.sort) || 0 };
    try {
      if (banner.id) await call("put", `/admin/banners/${banner.id}`, body);
      else await call("post", "/admin/banners", body);
      toast.success("Banner saved");
      onSaved();
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg bg-[#FAF8F5] max-h-[90vh] overflow-y-auto" data-testid="banner-form" data-lenis-prevent>
        <DialogTitle className="font-display text-3xl font-normal text-[#012967]">{banner.id ? "Edit banner" : "New banner"}</DialogTitle>
        <ImagePick label="Desktop & tablet image (required)" hint="Wide image, about 2.4 : 1 — e.g. 1945 × 808 px" value={f.image} onChange={(v) => set("image", v)} call={call} testid="bf-upload-desktop" />
        <ImagePick label="Phone image (optional)" hint="Tall image, 4 : 5 — e.g. 1080 × 1350 px. Without it, phones show the desktop image, cropped or fitted." value={f.mobile_image} onChange={(v) => set("mobile_image", v)} call={call} testid="bf-upload-mobile" tall />
        <Field label="Description for screen readers"><input data-testid="bf-alt" className={inputCls} value={f.alt} onChange={(e) => set("alt", e.target.value)} placeholder="e.g. Festive sale — up to 20% off" /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Links to"><select data-testid="bf-link-type" className={inputCls} value={f.link_type} onChange={(e) => { set("link_type", e.target.value); set("link_value", ""); }}>
            <option value="offer">An offer</option><option value="sale">Sale grid</option><option value="category">A category</option><option value="product">A product</option><option value="shop">Whole shop</option></select></Field>
          {f.link_type === "offer" && <Field label="Offer"><select data-testid="bf-link-value" className={inputCls} value={f.link_value} onChange={(e) => set("link_value", e.target.value)}><option value="">Choose…</option>{offers.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}</select></Field>}
          {f.link_type === "category" && <Field label="Category"><select data-testid="bf-link-value" className={inputCls} value={f.link_value} onChange={(e) => set("link_value", e.target.value)}><option value="">Choose…</option>{CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></Field>}
          {f.link_type === "product" && <Field label="Product"><select data-testid="bf-link-value" className={inputCls} value={f.link_value} onChange={(e) => set("link_value", e.target.value)}><option value="">Choose…</option>{products.map((p) => <option key={p.id} value={p.slug}>{p.name}</option>)}</select></Field>}
          <Field label="Order (lower first)"><input data-testid="bf-sort" type="number" className={inputCls} value={f.sort} onChange={(e) => set("sort", e.target.value)} /></Field>
          <Field label="Show from (optional)"><input data-testid="bf-start" type="date" className={inputCls} value={f.start_date} onChange={(e) => set("start_date", e.target.value)} /></Field>
          <Field label="Show until (optional)"><input data-testid="bf-end" type="date" className={inputCls} value={f.end_date} onChange={(e) => set("end_date", e.target.value)} /></Field>
        </div>
        <p className="text-[11px] text-[#6E645E] -mt-2">Leave dates empty to show the banner until you switch it off. It appears on the start date and disappears after the end date.</p>
        <label className="flex items-center gap-2 text-sm"><Switch data-testid="bf-active" checked={f.active} onCheckedChange={(v) => set("active", v)} /> Show on home page</label>
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn data-testid="bf-save" onClick={save}>Save banner</Btn></div>
      </DialogContent>
    </Dialog>
  );
};

export const BannersManager = () => {
  const { data, reload, call } = useAdmin("/admin/banners");
  const { data: offers } = useAdmin("/admin/offers");
  const { data: prods } = useAdmin("/admin/products");
  const [editing, setEditing] = useState(null);
  const items = Array.isArray(data) ? data : [];
  const offerList = Array.isArray(offers) ? offers : [];
  const linkLabel = (b) => b.link_type === "offer" ? `Offer: ${offerList.find((o) => o.id === b.link_value)?.title || "—"}` : ({ sale: "Sale grid", category: `Category: ${b.link_value}`, product: `Product: ${b.link_value}`, shop: "Whole shop" })[b.link_type];
  const remove = async (b) => {
    if (!window.confirm("Delete this banner?")) return;
    try { await call("delete", `/admin/banners/${b.id}`); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  const toggle = async (b, active) => {
    try { await call("put", `/admin/banners/${b.id}`, { ...b, active }); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="mb-10" data-testid="admin-banners">
      <div className="flex items-end justify-between mb-4">
        <div><p className="font-display text-3xl text-[#012967]">Home banners</p><p className="text-xs text-[#6E645E]">Slide automatically every 6 seconds on the home page.</p></div>
        <Btn data-testid="add-banner-btn" onClick={() => setEditing({ sort: items.length })}><Plus className="w-4 h-4" /> New banner</Btn>
      </div>
      <Card className="divide-y divide-[#F0EAE2]">
        {!items.length && <p className="p-6 text-sm text-[#6E645E]">No banners yet — the home page shows the default banner.</p>}
        {items.map((b) => (
          <div key={b.id} className="flex flex-wrap items-center gap-4 p-4" data-testid={`banner-row-${b.id}`}>
            <img src={imgSrc(b.image)} alt="" className="w-36 h-14 rounded-lg object-cover bg-[#F5EFE6]" />
            <div className="flex-1 min-w-[180px]">
              <p className="text-sm font-medium">{b.alt || "Banner"}</p>
              <p className="text-xs text-[#6E645E] flex items-center gap-2 mt-0.5">
                <Monitor className="w-3.5 h-3.5" /> Desktop <span>·</span>
                <Smartphone className="w-3.5 h-3.5" /> {b.mobile_image ? "Phone image" : "Centre crop on phones"} <span>·</span> {linkLabel(b)}
              </p>
              <p className="text-xs text-[#012967] mt-0.5" data-testid={`banner-schedule-${b.id}`}>{schedule(b)}</p>
            </div>
            <Switch data-testid={`banner-toggle-${b.id}`} checked={b.active} onCheckedChange={(v) => toggle(b, v)} />
            <Btn variant="ghost" className="!px-3" onClick={() => setEditing(b)} data-testid={`edit-banner-${b.id}`}><Pencil className="w-4 h-4" /></Btn>
            <Btn variant="ghost" className="!px-3" onClick={() => remove(b)} data-testid={`delete-banner-${b.id}`}><Trash2 className="w-4 h-4" /></Btn>
          </div>
        ))}
      </Card>
      {editing && <BannerForm banner={editing} call={call} offers={offerList} products={Array.isArray(prods) ? prods : []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
};

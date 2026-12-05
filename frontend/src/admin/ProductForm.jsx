import { useState } from "react";
import { Plus, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Field, inputCls, Btn } from "@/admin/ui";
import { CATEGORIES, FAMILIES, errMsg, imgSrc } from "@/lib/api";

const toList = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);
const num = (v) => (v === "" || v === null || v === undefined ? null : Number(v));

const blank = { name: "", category: "women", family: "floral", description: "", images: [], featured: false, bestseller_pick: false, hidden: false,
  discount_percent: 0, sale_start: "", sale_end: "", sizes: [{ ml: 50, price: "", sale_price: "", stock: 10 }, { ml: 100, price: "", sale_price: "", stock: 10 }] };

export const ProductForm = ({ product, call, onClose, onSaved }) => {
  const [f, setF] = useState(() => ({
    ...blank, ...product,
    sale_start: product.sale_start || "", sale_end: product.sale_end || "",
    top: (product.notes?.top || []).join(", "), heart: (product.notes?.heart || []).join(", "), base: (product.notes?.base || []).join(", "),
    sizes: (product.sizes || blank.sizes).map((s) => ({ ml: s.ml, price: s.price, sale_price: s.sale_price ?? "", stock: s.stock })),
  }));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setSize = (i, k, v) => setF((x) => ({ ...x, sizes: x.sizes.map((s, j) => (j === i ? { ...s, [k]: v } : s)) }));

  const upload = async (files) => {
    setUploading(true);
    for (const file of [...files]) {
      if (file.size > 8 * 1024 * 1024) { toast.error(`${file.name} is over 8 MB`); continue; }
      const fd = new FormData();
      fd.append("file", file);
      try {
        const { data } = await call("post", "/admin/upload", fd);
        setF((x) => ({ ...x, images: [...x.images, data.url] }));
      } catch (e) { toast.error(errMsg(e, "Upload failed")); }
    }
    setUploading(false);
  };

  const save = async () => {
    setBusy(true);
    const body = {
      name: f.name, category: f.category, family: f.family, description: f.description, images: f.images,
      notes: { top: toList(f.top), heart: toList(f.heart), base: toList(f.base) },
      sizes: f.sizes.map((s) => ({ ml: Number(s.ml), price: Number(s.price), sale_price: num(s.sale_price), stock: Number(s.stock) })),
      featured: f.featured, bestseller_pick: !!f.bestseller_pick, hidden: f.hidden, discount_percent: Number(f.discount_percent) || 0,
      sale_start: f.sale_start || null, sale_end: f.sale_end || null,
    };
    try {
      if (product.id) await call("put", `/admin/products/${product.id}`, body);
      else await call("post", "/admin/products", body);
      toast.success("Product saved");
      onSaved();
    } catch (e) { toast.error(errMsg(e)); }
    setBusy(false);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-[#FAF8F5]" data-testid="product-form" data-lenis-prevent>
        <DialogTitle className="font-display text-3xl font-medium text-[#012967]">{product.id ? "Edit perfume" : "Add perfume"}</DialogTitle>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Name" className="sm:col-span-2"><input data-testid="pf-name" className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
          <Field label="Category"><select data-testid="pf-category" className={inputCls} value={f.category} onChange={(e) => set("category", e.target.value)}>{CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></Field>
          <Field label="Fragrance family"><select data-testid="pf-family" className={`${inputCls} capitalize`} value={f.family} onChange={(e) => set("family", e.target.value)}>{FAMILIES.map((x) => <option key={x} value={x}>{x}</option>)}</select></Field>
          <Field label="Description" className="sm:col-span-2"><textarea data-testid="pf-description" rows={3} className={inputCls} value={f.description} onChange={(e) => set("description", e.target.value)} /></Field>
          <Field label="Top notes (comma separated)"><input data-testid="pf-top" className={inputCls} value={f.top} onChange={(e) => set("top", e.target.value)} /></Field>
          <Field label="Heart notes"><input data-testid="pf-heart" className={inputCls} value={f.heart} onChange={(e) => set("heart", e.target.value)} /></Field>
          <Field label="Base notes" className="sm:col-span-2"><input data-testid="pf-base" className={inputCls} value={f.base} onChange={(e) => set("base", e.target.value)} /></Field>
        </div>
        <div>
          <p className="eyebrow mb-2">Bottle sizes</p>
          <div className="space-y-2">
            {f.sizes.map((s, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] gap-2 items-end">
                <Field label="ml"><input data-testid={`pf-size-ml-${i}`} type="number" className={inputCls} value={s.ml} onChange={(e) => setSize(i, "ml", e.target.value)} /></Field>
                <Field label="Price ₹"><input data-testid={`pf-size-price-${i}`} type="number" className={inputCls} value={s.price} onChange={(e) => setSize(i, "price", e.target.value)} /></Field>
                <Field label="Sale price ₹"><input data-testid={`pf-size-sale-${i}`} type="number" className={inputCls} value={s.sale_price} onChange={(e) => setSize(i, "sale_price", e.target.value)} /></Field>
                <Field label="Stock"><input data-testid={`pf-size-stock-${i}`} type="number" className={inputCls} value={s.stock} onChange={(e) => setSize(i, "stock", e.target.value)} /></Field>
                <button className="p-2.5 mb-0.5" onClick={() => set("sizes", f.sizes.filter((_, j) => j !== i))} aria-label="Remove size" disabled={f.sizes.length === 1}><Trash2 className="w-4 h-4 text-[#6E645E]" /></button>
              </div>
            ))}
          </div>
          <button data-testid="pf-add-size" className="text-sm mt-2 inline-flex items-center gap-1 text-[#012967]" onClick={() => set("sizes", [...f.sizes, { ml: "", price: "", sale_price: "", stock: 0 }])}><Plus className="w-4 h-4" /> Add size</button>
        </div>
        <div>
          <p className="eyebrow mb-2">Photos</p>
          <div className="flex flex-wrap gap-3">
            {f.images.map((u, i) => (
              <div key={u + i} className="relative w-20 h-24 rounded-xl overflow-hidden bg-[#F5EFE6]">
                <img src={imgSrc(u)} alt="" className="w-full h-full object-cover" />
                <button onClick={() => set("images", f.images.filter((_, j) => j !== i))} className="absolute top-1 right-1 bg-white/90 rounded-full p-0.5" aria-label="Remove photo"><X className="w-3.5 h-3.5" /></button>
                {i === 0 && <span className="absolute bottom-1 left-1 text-[9px] bg-white/90 rounded px-1">Main</span>}
              </div>
            ))}
            <label className="w-20 h-24 rounded-xl border border-dashed border-[#6F7F96]/50 grid place-items-center cursor-pointer text-[#6E645E] text-xs text-center" data-testid="pf-upload">
              <span><Upload className="w-4 h-4 mx-auto mb-1" />{uploading ? "Uploading…" : "Upload"}</span>
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple className="hidden" onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
            </label>
          </div>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <Field label="Discount % on all sizes"><input data-testid="pf-discount" type="number" min={0} max={90} className={inputCls} value={f.discount_percent} onChange={(e) => set("discount_percent", e.target.value)} /></Field>
          <Field label="Sale starts (optional)"><input data-testid="pf-sale-start" type="date" className={inputCls} value={f.sale_start} onChange={(e) => set("sale_start", e.target.value)} /></Field>
          <Field label="Sale ends (optional)"><input data-testid="pf-sale-end" type="date" className={inputCls} value={f.sale_end} onChange={(e) => set("sale_end", e.target.value)} /></Field>
        </div>
        <p className="text-xs text-[#6E645E] -mt-2">Sale dates apply to both the discount % and size sale prices. If a category discount is bigger, that one applies.</p>
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm"><Switch data-testid="pf-featured" checked={f.featured} onCheckedChange={(v) => set("featured", v)} /> Featured</label>
          <label className="flex items-center gap-2 text-sm"><Switch data-testid="pf-bestseller" checked={!!f.bestseller_pick} onCheckedChange={(v) => set("bestseller_pick", v)} /> Show Bestseller tag</label>
          <label className="flex items-center gap-2 text-sm"><Switch data-testid="pf-hidden" checked={f.hidden} onCheckedChange={(v) => set("hidden", v)} /> Hidden from store</label>
        </div>
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn data-testid="pf-save" disabled={busy || uploading} onClick={save}>{busy ? "Saving…" : "Save perfume"}</Btn>
        </div>
      </DialogContent>
    </Dialog>
  );
};

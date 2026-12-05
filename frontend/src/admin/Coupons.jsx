import { useState } from "react";
import { Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useAdmin, PageHead, Card, Field, inputCls, Btn } from "@/admin/ui";
import { errMsg, fmtDay, inr } from "@/lib/api";

const blank = { code: "", type: "percent", value: 10, min_order: "", expires_at: "", usage_limit: "", once_per_user: false, exclude_sale: false, active: true };
const toBody = (f) => ({ ...f, value: Number(f.value), min_order: f.min_order === "" || f.min_order === null ? null : Number(f.min_order),
  usage_limit: f.usage_limit === "" || f.usage_limit === null ? null : Number(f.usage_limit), expires_at: f.expires_at || null });

const CouponForm = ({ coupon, call, onClose, onSaved }) => {
  const [f, setF] = useState({ ...blank, ...coupon, min_order: coupon.min_order ?? "", usage_limit: coupon.usage_limit ?? "", expires_at: coupon.expires_at || "" });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    try {
      const body = toBody({ code: f.code, type: f.type, value: f.value, min_order: f.min_order, expires_at: f.expires_at, usage_limit: f.usage_limit, once_per_user: f.once_per_user, exclude_sale: f.exclude_sale, active: f.active });
      if (coupon.id) await call("put", `/admin/coupons/${coupon.id}`, body);
      else await call("post", "/admin/coupons", body);
      toast.success("Coupon saved");
      onSaved();
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg bg-[#FAF8F5]" data-testid="coupon-form">
        <DialogTitle className="font-display text-3xl font-normal text-[#012967]">{coupon.id ? "Edit coupon" : "New coupon"}</DialogTitle>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Code" className="col-span-2"><input data-testid="cf-code" className={`${inputCls} uppercase`} value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase())} /></Field>
          <Field label="Type"><select data-testid="cf-type" className={inputCls} value={f.type} onChange={(e) => set("type", e.target.value)}><option value="percent">% off</option><option value="flat">Flat ₹ off</option></select></Field>
          <Field label={f.type === "percent" ? "Percent" : "Amount ₹"}><input data-testid="cf-value" type="number" className={inputCls} value={f.value} onChange={(e) => set("value", e.target.value)} /></Field>
          <Field label="Minimum order ₹ (optional)"><input data-testid="cf-min" type="number" className={inputCls} value={f.min_order} onChange={(e) => set("min_order", e.target.value)} /></Field>
          <Field label="Expires on (optional)"><input data-testid="cf-expires" type="date" className={inputCls} value={f.expires_at} onChange={(e) => set("expires_at", e.target.value)} /></Field>
          <Field label="Total usage limit (optional)" className="col-span-2"><input data-testid="cf-limit" type="number" className={inputCls} value={f.usage_limit} onChange={(e) => set("usage_limit", e.target.value)} /></Field>
        </div>
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm"><Switch data-testid="cf-once" checked={f.once_per_user} onCheckedChange={(v) => set("once_per_user", v)} /> One use per shopper</label>
          <label className="flex items-center gap-2 text-sm"><Switch data-testid="cf-exclude-sale" checked={f.exclude_sale} onCheckedChange={(v) => set("exclude_sale", v)} /> Not valid on sale items</label>
          <label className="flex items-center gap-2 text-sm"><Switch data-testid="cf-active" checked={f.active} onCheckedChange={(v) => set("active", v)} /> Active</label>
        </div>
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn data-testid="cf-save" onClick={save}>Save coupon</Btn></div>
      </DialogContent>
    </Dialog>
  );
};

export default function Coupons() {
  const { data, reload, call } = useAdmin("/admin/coupons");
  const [editing, setEditing] = useState(null);
  const items = Array.isArray(data) ? data : [];
  const toggle = async (c, active) => {
    try { await call("put", `/admin/coupons/${c.id}`, toBody({ ...c, active })); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div data-testid="admin-coupons">
      <PageHead title="Coupons" sub="Codes shoppers enter in the bag or at checkout"><Btn data-testid="add-coupon-btn" onClick={() => setEditing({})}><Plus className="w-4 h-4" /> New coupon</Btn></PageHead>
      <Card className="divide-y divide-[#F0EAE2]">
        {!items.length && <p className="p-6 text-sm text-[#6E645E]">No coupons yet.</p>}
        {items.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-4 p-4" data-testid={`coupon-row-${c.code}`}>
            <div className="flex-1 min-w-[180px]">
              <p className="font-mono font-semibold tracking-wider text-[#012967]">{c.code}</p>
              <p className="text-xs text-[#6E645E] mt-0.5">
                {c.type === "percent" ? `${c.value}% off` : `${inr(c.value)} off`}
                {c.min_order ? ` · min ${inr(c.min_order)}` : ""}{c.expires_at ? ` · expires ${fmtDay(c.expires_at)}` : ""}
                {c.once_per_user ? " · once per shopper" : ""}{c.exclude_sale ? " · not on sale items" : ""}
              </p>
            </div>
            <p className="text-sm text-[#5A524C]" data-testid={`coupon-used-${c.code}`}>Used {c.used_count || 0}{c.usage_limit ? ` / ${c.usage_limit}` : ""}</p>
            <Switch data-testid={`coupon-toggle-${c.code}`} checked={c.active} onCheckedChange={(v) => toggle(c, v)} />
            <Btn variant="ghost" className="!px-3" onClick={() => setEditing(c)} data-testid={`edit-coupon-${c.code}`}><Pencil className="w-4 h-4" /></Btn>
          </div>
        ))}
      </Card>
      {editing && <CouponForm coupon={editing} call={call} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useAdmin, PageHead, Card, Field, inputCls, Btn } from "@/admin/ui";
import { CATEGORIES, errMsg, inr } from "@/lib/api";

export const useSettings = () => {
  const { data, call } = useAdmin("/admin/settings");
  const [s, setS] = useState(null);
  useEffect(() => {
    if (data && !Array.isArray(data)) {
      const legacy = data.announcement ? [{ text: data.announcement, end: data.announcement_end || "" }] : [];
      setS({ ...data, announcements: data.announcements?.length ? data.announcements : legacy });
    }
  }, [data]);
  const save = async (next) => {
    try {
      const { data: saved } = await call("put", "/admin/settings", {
        announcement: "", announcement_end: null,
        announcements: (next.announcements || []).filter((m) => m.text?.trim()).map((m) => ({ text: m.text.trim(), end: m.end || null, link_type: m.link_type || "none", link_value: m.link_value || "" })),
        shipping_fee: Number(next.shipping_fee) || 0,
        free_shipping_threshold: Number(next.free_shipping_threshold) || 0,
        category_discounts: Object.fromEntries(CATEGORIES.map(({ value }) => {
          const c = next.category_discounts?.[value] || {};
          return [value, { percent: Number(c.percent) || 0, start: c.start || null, end: c.end || null }];
        })),
      });
      setS({ ...saved, announcements: saved.announcements || [] });
      toast.success("Saved");
    } catch (e) { toast.error(errMsg(e)); }
  };
  return { s, setS, save };
};

export default function Discounts() {
  const { s, setS, save } = useSettings();
  const { data } = useAdmin("/admin/products");
  const onSale = (Array.isArray(data) ? data : []).filter((p) => p.max_off > 0);
  const setCat = (c, k, v) => setS({ ...s, category_discounts: { ...s.category_discounts, [c]: { ...(s.category_discounts?.[c] || {}), [k]: v } } });

  return (
    <div data-testid="admin-discounts">
      <PageHead title="Discounts" sub="Category-wide discounts and perfumes on sale" />
      <Card className="p-6">
        <p className="eyebrow mb-4">Category discounts</p>
        {!s ? <p className="text-sm text-[#6E645E]">Loading…</p> : (
          <div className="space-y-4">
            {CATEGORIES.map(({ value, label }) => {
              const c = s.category_discounts?.[value] || {};
              return (
                <div key={value} className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                  <p className="font-display text-2xl text-[#012967] col-span-2 sm:col-span-1">{label}</p>
                  <Field label="% off"><input data-testid={`cat-disc-${value}`} type="number" min={0} max={90} className={inputCls} value={c.percent ?? 0} onChange={(e) => setCat(value, "percent", e.target.value)} /></Field>
                  <Field label="Starts"><input type="date" className={inputCls} value={c.start || ""} onChange={(e) => setCat(value, "start", e.target.value)} /></Field>
                  <Field label="Ends"><input type="date" className={inputCls} value={c.end || ""} onChange={(e) => setCat(value, "end", e.target.value)} /></Field>
                </div>
              );
            })}
            <p className="text-xs text-[#6E645E]">When a perfume has its own discount too, the bigger one applies. Leave dates empty to run until you switch it off (set 0%).</p>
            <Btn data-testid="save-cat-discounts" onClick={() => save(s)}>Save category discounts</Btn>
          </div>
        )}
      </Card>
      <Card className="p-6 mt-6">
        <div className="flex justify-between mb-4"><p className="eyebrow">On sale now ({onSale.length})</p><Link to="/admin/products" className="text-xs underline">Edit product discounts</Link></div>
        {!onSale.length ? <p className="text-sm text-[#6E645E]">No perfumes on sale. Set a discount % or sale price from Products.</p> : (
          <ul className="divide-y divide-[#F0EAE2]">
            {onSale.map((p) => (
              <li key={p.id} className="flex justify-between py-2.5 text-sm">
                <span>{p.name} <span className="text-xs text-[#6E645E] capitalize">· {p.category}</span></span>
                <span>{inr(p.min_final)} <span className="line-through text-[#6E645E] ml-1">{inr(p.min_price)}</span> <span className="text-[#012967] ml-1">{p.max_off}% off</span></span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

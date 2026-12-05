import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { useAdmin, PageHead, Card, Stat } from "@/admin/ui";
import { StatusPill } from "@/components/StatusPill";
import { errMsg, fmtDate, inr } from "@/lib/api";

const Restock = ({ s, call, reload }) => {
  const [val, setVal] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    if (!/^\d+$/.test(val)) return toast.error("Type a whole number of bottles");
    setBusy(true);
    try {
      await call("put", `/admin/products/${s.id}/stock`, { ml: s.ml, stock: Number(val) });
      toast.success(`${s.name} ${s.ml} ml now has ${Number(val)} in stock`);
      setVal("");
      reload();
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} className="flex items-center gap-1.5 shrink-0">
      <input data-testid={`restock-input-${s.slug}-${s.ml}`} aria-label={`New stock for ${s.name} ${s.ml} ml`} inputMode="numeric" placeholder="New qty"
        value={val} onChange={(e) => setVal(e.target.value.replace(/\D/g, "").slice(0, 5))}
        className="w-20 rounded-full border border-[#E8E0D6] bg-white px-3 py-1.5 text-sm outline-none focus:border-[#012967]" />
      <button data-testid={`restock-save-${s.slug}-${s.ml}`} disabled={busy || val === ""}
        className="rounded-full bg-[#012967] text-white px-3.5 py-1.5 text-xs transition-colors hover:bg-[#001A45] disabled:opacity-40">Save</button>
    </form>
  );
};

export default function Dashboard() {
  const { data, call, reload } = useAdmin("/admin/dashboard");
  const d = data && !Array.isArray(data) ? data : null;
  return (
    <div data-testid="admin-dashboard">
      <PageHead title="Dashboard" sub="Your store at a glance" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Total sales" value={inr(d?.total_sales ?? 0)} testid="stat-total-sales" />
        <Stat label="Paid orders" value={d?.orders ?? 0} testid="stat-orders" />
        <Stat label="Awaiting payment" value={d?.pending ?? 0} testid="stat-pending" />
        <Stat label="Products" value={d?.products ?? 0} testid="stat-products" />
      </div>
      <div className="grid lg:grid-cols-2 gap-6 mt-8">
        <Card className="p-6">
          <div className="flex justify-between mb-4"><p className="eyebrow flex items-center gap-2"><AlertTriangle className="w-3.5 h-3.5" /> Low stock (5 or fewer){d?.low_stock?.length ? ` · ${d.low_stock.length}` : ""}</p><Link to="/admin/products" data-testid="low-stock-restock-link" className="text-xs underline">Restock in Products</Link></div>
          {!d?.low_stock?.length ? <p className="text-sm text-[#6E645E]">All sizes are well stocked.</p> : (
            <ul className="space-y-2" data-testid="low-stock-list">
              {d.low_stock.map((s) => (
                <li key={s.id + s.ml} data-testid={`low-stock-row-${s.slug}-${s.ml}`} className="flex items-center justify-between gap-3 text-sm"><span>{s.name} · {s.ml} ml{s.hidden ? " (hidden)" : ""}</span><span className={`text-right ${s.stock <= 0 ? "text-[#B3261E] font-semibold" : "text-[#7A5A1E]"}`}>{s.stock <= 0 ? "Sold out" : `${s.stock} left`}{s.waiting > 0 ? ` · ${s.waiting} waiting for restock` : ""}</span><Restock s={s} call={call} reload={reload} /></li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-6">
          <div className="flex justify-between mb-4"><p className="eyebrow">Recent orders</p><Link to="/admin/orders" className="text-xs underline">All orders</Link></div>
          {!d?.recent?.length ? <p className="text-sm text-[#6E645E]">No orders yet.</p> : (
            <ul className="space-y-3">
              {d.recent.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 text-sm">
                  <div><p className="font-medium">{o.order_number}</p><p className="text-xs text-[#6E645E]">{fmtDate(o.created_at)}</p></div>
                  <div className="flex items-center gap-3"><span>{inr(o.total)}</span><StatusPill status={o.status} /></div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

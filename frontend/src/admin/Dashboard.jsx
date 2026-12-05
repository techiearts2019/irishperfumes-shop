import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { useAdmin, PageHead, Card, Stat } from "@/admin/ui";
import { StatusPill } from "@/components/StatusPill";
import { fmtDate, inr } from "@/lib/api";

export default function Dashboard() {
  const { data } = useAdmin("/admin/dashboard");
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
                <li key={s.id + s.ml} data-testid={`low-stock-row-${s.slug}-${s.ml}`} className="flex justify-between gap-3 text-sm"><span>{s.name} · {s.ml} ml{s.hidden ? " (hidden)" : ""}</span><span className={`text-right ${s.stock <= 0 ? "text-[#B3261E] font-semibold" : "text-[#7A5A1E]"}`}>{s.stock <= 0 ? "Sold out" : `${s.stock} left`}{s.waiting > 0 ? ` · ${s.waiting} waiting for restock` : ""}</span></li>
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

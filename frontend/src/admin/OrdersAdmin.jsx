import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useAdmin, PageHead, Card, inputCls } from "@/admin/ui";
import { StatusPill } from "@/components/StatusPill";
import { PaymentDetails } from "@/pages/OrderDetail";
import { ORDER_STATUS, errMsg, fmtDate, inr } from "@/lib/api";

const NEXT = ["paid", "shipped", "delivered", "cancelled"];

export const OrderView = ({ o }) => (
  <div className="space-y-5 text-sm">
    <div>
      <p className="eyebrow mb-2">Items</p>
      {o.items.map((l) => <div key={l.product_id + l.ml} className="flex justify-between py-1"><span>{l.name} · {l.ml} ml × {l.qty}</span><span>{inr(l.line_total)}</span></div>)}
    </div>
    <div>
      <p className="eyebrow mb-2">Shopper</p>
      <p>{o.address.name} · {o.address.phone} · {o.email}</p>
      <p className="text-[#6E645E]">{[o.address.line1, o.address.line2, o.address.city, o.address.state, o.address.pincode].filter(Boolean).join(", ")}</p>
    </div>
    <div><p className="eyebrow mb-2">Payment</p><PaymentDetails o={o} /></div>
  </div>
);

export default function OrdersAdmin() {
  const [filter, setFilter] = useState("");
  const { data, reload, call } = useAdmin(`/admin/orders${filter ? `?status=${filter}` : ""}`);
  const [view, setView] = useState(null);
  const items = Array.isArray(data) ? data : [];
  const update = async (o, status) => {
    try { await call("patch", `/admin/orders/${o.id}/status`, { status }); toast.success(`${o.order_number} → ${ORDER_STATUS[status]}`); reload(); }
    catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div data-testid="admin-orders">
      <PageHead title="Orders" sub={`${items.length} orders`}>
        <select data-testid="orders-filter" className={`${inputCls} !w-auto`} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All statuses</option>
          {Object.entries(ORDER_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </PageHead>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm min-w-[760px]">
          <thead className="text-left text-xs text-[#6E645E] border-b border-[#F0EAE2]">
            <tr><th className="p-4 font-medium">Order</th><th className="p-4 font-medium">Shopper</th><th className="p-4 font-medium">Total</th><th className="p-4 font-medium">Coupon</th><th className="p-4 font-medium">Payment</th><th className="p-4 font-medium">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-[#F0EAE2]">
            {!items.length && <tr><td colSpan={6} className="p-6 text-[#6E645E]">No orders yet.</td></tr>}
            {items.map((o) => (
              <tr key={o.id} data-testid={`admin-order-${o.order_number}`}>
                <td className="p-4"><button className="font-medium underline-offset-4 hover:underline" onClick={() => setView(o)} data-testid={`view-order-${o.order_number}`}>{o.order_number}</button><p className="text-xs text-[#6E645E]">{fmtDate(o.created_at)}</p></td>
                <td className="p-4">{o.address?.name}<p className="text-xs text-[#6E645E]">{o.email}</p></td>
                <td className="p-4">{inr(o.total)}</td>
                <td className="p-4">{o.coupon_code || "—"}</td>
                <td className="p-4"><StatusPill kind="payment" status={o.payment_status} /></td>
                <td className="p-4">
                  {o.payment_status === "paid" || o.status !== "cancelled" ? (
                    <select data-testid={`order-status-${o.order_number}`} className={`${inputCls} !w-auto !py-1.5`} value={o.status} onChange={(e) => update(o, e.target.value)}>
                      {!NEXT.includes(o.status) && <option value={o.status}>{ORDER_STATUS[o.status]}</option>}
                      {(o.payment_status === "paid" ? NEXT : ["cancelled"]).map((s) => <option key={s} value={s}>{ORDER_STATUS[s]}</option>)}
                    </select>
                  ) : <StatusPill status={o.status} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Dialog open={!!view} onOpenChange={(o) => !o && setView(null)}>
        <DialogContent className="max-w-lg bg-[#FAF8F5] max-h-[90vh] overflow-y-auto" data-testid="order-view" data-lenis-prevent>
          <DialogTitle className="font-display text-3xl font-normal text-[#012967]">{view?.order_number}</DialogTitle>
          {view && <OrderView o={view} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

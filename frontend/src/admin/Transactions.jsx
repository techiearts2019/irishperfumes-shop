import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useAdmin, PageHead, Card, Stat, inputCls, Btn } from "@/admin/ui";
import { OrderView } from "@/admin/OrdersAdmin";
import { StatusPill } from "@/components/StatusPill";
import { errMsg, fmtDate, inr } from "@/lib/api";

const D = ({ k, v }) => <div className="flex justify-between gap-4 py-2 border-b border-[#F0EAE2] text-sm"><dt className="text-[#6E645E]">{k}</dt><dd className="text-right break-all">{v || "—"}</dd></div>;

export default function Transactions() {
  const [f, setF] = useState({ status: "", method: "", date_from: "", date_to: "", q: "" });
  const qs = useMemo(() => new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString(), [f]);
  const { data, call } = useAdmin(`/admin/transactions${qs ? `?${qs}` : ""}`);
  const [detail, setDetail] = useState(null);
  const rows = Array.isArray(data?.items) ? data.items : [];
  const sm = data?.summary || {};
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const open = async (t) => {
    try { const { data: d } = await call("get", `/admin/transactions/${t.id}`); setDetail(d); } catch (e) { toast.error(errMsg(e)); }
  };
  const exportCsv = async () => {
    try {
      const { data: blob } = await call("get", `/admin/transactions/export${qs ? `?${qs}` : ""}`, undefined, { responseType: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `transactions-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) { toast.error(errMsg(e, "Export failed")); }
  };

  return (
    <div data-testid="admin-transactions">
      <PageHead title="Transactions" sub="Every payment attempt through Razorpay">
        <Btn data-testid="export-csv-btn" onClick={exportCsv}><Download className="w-4 h-4" /> Export CSV</Btn>
      </PageHead>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Total collected" value={inr(sm.collected ?? 0)} testid="txn-collected" />
        <Stat label="Successful" value={sm.success ?? 0} testid="txn-success" />
        <Stat label="Failed" value={sm.failed ?? 0} testid="txn-failed" />
        <Stat label="Avg order value" value={inr(sm.average ?? 0)} testid="txn-average" />
      </div>
      <Card className="p-4 mt-6 grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6E645E]" />
          <input data-testid="txn-search" placeholder="Order no., payment ID or email" className={`${inputCls} pl-9`} value={f.q} onChange={(e) => set("q", e.target.value)} />
        </div>
        <select data-testid="txn-status-filter" className={inputCls} value={f.status} onChange={(e) => set("status", e.target.value)}>
          <option value="">All statuses</option><option value="paid">Paid</option><option value="failed">Failed</option><option value="created">Pending</option>
        </select>
        <select data-testid="txn-method-filter" className={inputCls} value={f.method} onChange={(e) => set("method", e.target.value)}>
          <option value="">All methods</option><option value="upi">UPI</option><option value="card">Card</option><option value="netbanking">Net banking</option><option value="wallet">Wallet</option><option value="emi">EMI</option>
        </select>
        <div className="flex gap-2 lg:col-span-2 min-w-0">
          <input data-testid="txn-date-from" type="date" className={`${inputCls} min-w-0`} value={f.date_from} onChange={(e) => set("date_from", e.target.value)} aria-label="From" />
          <input data-testid="txn-date-to" type="date" className={`${inputCls} min-w-0`} value={f.date_to} onChange={(e) => set("date_to", e.target.value)} aria-label="To" />
        </div>
      </Card>
      <Card className="overflow-x-auto mt-4">
        <table className="w-full text-sm min-w-[900px]">
          <thead className="text-left text-xs text-[#6E645E] border-b border-[#F0EAE2]">
            <tr>{["Date", "Order", "Shopper", "Amount", "Method", "Razorpay IDs", "Status"].map((h) => <th key={h} className="p-4 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-[#F0EAE2]">
            {!rows.length && <tr><td colSpan={7} className="p-6 text-[#6E645E]" data-testid="txn-empty">No transactions match.</td></tr>}
            {rows.map((t) => (
              <tr key={t.id} onClick={() => open(t)} className="cursor-pointer hover:bg-[#FAF8F5]" data-testid={`txn-row-${t.id}`}>
                <td className="p-4 whitespace-nowrap">{fmtDate(t.created_at)}</td>
                <td className="p-4 font-medium">{t.order_number}</td>
                <td className="p-4">{t.name}<p className="text-xs text-[#6E645E]">{t.email}</p></td>
                <td className="p-4">{inr(t.amount)}</td>
                <td className="p-4">{t.method_detail || "—"}</td>
                <td className="p-4 text-xs font-mono">{t.razorpay_order_id}<br />{t.razorpay_payment_id || ""}</td>
                <td className="p-4"><StatusPill kind="payment" status={t.status} />{t.failure_reason && <p className="text-xs text-[#9B2C24] mt-1 max-w-[180px]">{t.failure_reason}</p>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <SheetContent side="right" className="bg-[#FAF8F5] w-full sm:max-w-lg overflow-y-auto" data-testid="txn-detail" data-lenis-prevent>
          <SheetTitle className="font-display text-3xl font-medium text-[#012967]">Payment {detail?.transaction?.order_number}</SheetTitle>
          {detail && (
            <div className="mt-6 space-y-8">
              <dl>
                <D k="Status" v={<StatusPill kind="payment" status={detail.transaction.status} />} />
                <D k="Amount" v={inr(detail.transaction.amount)} />
                <D k="Date & time" v={fmtDate(detail.transaction.created_at)} />
                <D k="Last updated" v={fmtDate(detail.transaction.updated_at)} />
                <D k="Method" v={detail.transaction.method_detail} />
                <D k="Razorpay order ID" v={detail.transaction.razorpay_order_id} />
                <D k="Razorpay payment ID" v={detail.transaction.razorpay_payment_id} />
                <D k="Shopper" v={`${detail.transaction.name} · ${detail.transaction.email}`} />
                {detail.transaction.failure_reason && <D k="Failure reason" v={detail.transaction.failure_reason} />}
              </dl>
              {detail.order && <div><p className="font-display text-2xl text-[#012967] mb-3">Linked order</p><OrderView o={detail.order} /></div>}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

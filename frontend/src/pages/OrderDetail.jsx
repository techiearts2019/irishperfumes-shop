import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "@clerk/react";
import { CheckCircle2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { StatusPill } from "@/components/StatusPill";
import { authed, errMsg, fmtDate, imgSrc, inr } from "@/lib/api";
import { payWithRazorpay } from "@/lib/razorpay";

const STEPS = ["paid", "shipped", "delivered"];

const Row = ({ k, v, testid }) => (
  <div className="flex justify-between gap-4 py-2 text-sm border-b border-[#F0EAE2] last:border-0">
    <dt className="text-[#6E645E]">{k}</dt><dd className="text-right break-all" data-testid={testid}>{v}</dd>
  </div>
);

export const PaymentDetails = ({ o }) => {
  const paid = o.payment_status === "paid";
  const pay = o.payment || {};
  return (
    <dl data-testid="payment-details">
      <Row k="Payment status" v={<StatusPill kind="payment" status={o.payment_status} testid="payment-status" />} />
      <Row k={paid ? "Amount paid" : "Amount due"} v={inr(o.total)} testid="payment-amount" />
      {o.sale_savings > 0 && <Row k="Sale savings" v={`−${inr(o.sale_savings)}`} />}
      {o.coupon_code && <Row k={`Coupon ${o.coupon_code}`} v={`−${inr(o.coupon_discount)}`} testid="payment-coupon" />}
      <Row k="Shipping" v={o.shipping ? inr(o.shipping) : "Free"} />
      {paid && <Row k="Payment method" v={pay.method_detail || "—"} testid="payment-method" />}
      {paid && <Row k="Razorpay payment ID" v={pay.razorpay_payment_id} testid="payment-id" />}
      {paid && <Row k="Paid on" v={fmtDate(pay.paid_at)} />}
    </dl>
  );
};

export default function OrderDetail() {
  const { id } = useParams();
  const { getToken } = useAuth();
  const [o, setO] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    authed(getToken, "get", `/orders/${id}`).then((r) => setO(r.data)).catch(() => setError(true));
  }, [getToken, id]);
  useEffect(() => { load(); }, [load]);

  const retry = async () => {
    setBusy(true);
    try {
      const { data } = await authed(getToken, "post", `/orders/${id}/retry`);
      const res = await payWithRazorpay(data, getToken);
      if (res === "paid") toast.success("Payment received — thank you!");
      else toast("Payment not completed.");
    } catch (e) {
      toast.error(e?.message && !e.response ? e.message : errMsg(e));
    } finally {
      setBusy(false);
      load();
    }
  };

  if (error) return <div className="max-w-xl mx-auto px-4 py-32 text-center"><p className="font-display text-4xl text-[#012967]">Order not found</p><Link to="/orders" className="underline mt-4 inline-block">My orders</Link></div>;
  if (!o) return <div className="py-32 text-center text-[#6E645E]">Loading…</div>;
  const paid = o.payment_status === "paid";
  const canRetry = !paid && o.status !== "cancelled";
  const stepIdx = STEPS.indexOf(o.status);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 pt-10 sm:pt-16" data-testid="order-detail-page">
      {paid && o.status === "paid" && (
        <div className="rounded-[24px] bg-[#E6ECF7] p-6 flex gap-4 items-start mb-10" data-testid="order-confirmation">
          <CheckCircle2 className="w-6 h-6 text-[#012967] shrink-0" />
          <div><p className="font-display text-2xl text-[#012967]">Thank you — your order is confirmed</p><p className="text-sm text-[#5A524C] mt-1">We'll prepare your perfumes and update the status here once they ship.</p></div>
        </div>
      )}
      {canRetry && (
        <div className="rounded-[24px] bg-[#FBE4E2]/60 border border-[#F2DDD9] p-6 flex flex-col sm:flex-row gap-4 sm:items-center justify-between mb-10" data-testid="payment-pending-banner">
          <p className="text-sm text-[#5A3330]">{o.payment_status === "failed" ? "Your payment didn't go through." : "This order is waiting for payment."} No money has been taken for this order.</p>
          <button data-testid="retry-payment-btn" disabled={busy} onClick={retry} className="inline-flex items-center gap-2 rounded-full bg-[#012967] text-white px-5 py-3 text-sm disabled:opacity-50">
            <RefreshCw className="w-4 h-4" /> {busy ? "Opening…" : `Retry payment ${inr(o.total)}`}
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="eyebrow">Order</p><h1 className="font-display text-5xl text-[#012967]" data-testid="order-number">{o.order_number}</h1><p className="text-sm text-[#6E645E] mt-1">Placed {fmtDate(o.created_at)}</p></div>
        <StatusPill status={o.status} testid="order-status" />
      </div>
      {stepIdx >= 0 && (
        <div className="mt-8 grid grid-cols-3 gap-2" data-testid="order-progress">
          {STEPS.map((s, i) => (
            <div key={s}><div className={`h-1.5 rounded-full ${i <= stepIdx ? "bg-[#012967]" : "bg-[#E8E0D6]"}`} /><p className="text-xs mt-2 capitalize text-[#6E645E]">{s}</p></div>
          ))}
        </div>
      )}
      <div className="grid lg:grid-cols-12 gap-8 mt-10">
        <section className="lg:col-span-7 rounded-[28px] bg-white border border-[#E8E0D6] p-6 space-y-4">
          <p className="eyebrow">Items</p>
          {o.items.map((l) => (
            <div key={l.product_id + l.ml} className="flex gap-4 items-center">
              <img src={imgSrc(l.image)} alt="" className="w-16 h-20 rounded-xl object-cover" />
              <div className="flex-1"><Link to={`/product/${l.slug}`} className="font-display text-xl">{l.name}</Link><p className="text-xs text-[#6E645E]">{l.ml} ml × {l.qty}</p></div>
              <p className="text-sm">{inr(l.line_total)}</p>
            </div>
          ))}
          <div className="pt-4 border-t border-[#F0EAE2] text-sm">
            <p className="eyebrow mb-2">Ship to</p>
            <p>{o.address.name} · {o.address.phone}</p>
            <p className="text-[#6E645E]">{[o.address.line1, o.address.line2, o.address.city, o.address.state, o.address.pincode].filter(Boolean).join(", ")}</p>
          </div>
        </section>
        <section className="lg:col-span-5 rounded-[28px] bg-white border border-[#E8E0D6] p-6">
          <p className="eyebrow mb-3">Payment details</p>
          <PaymentDetails o={o} />
          {o.attempts?.length > 1 && (
            <div className="mt-6">
              <p className="eyebrow mb-2">Payment attempts</p>
              {o.attempts.map((a) => (
                <div key={a.id} className="flex justify-between text-xs py-1.5 text-[#5A524C]"><span>{fmtDate(a.created_at)}</span><StatusPill kind="payment" status={a.status} /></div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

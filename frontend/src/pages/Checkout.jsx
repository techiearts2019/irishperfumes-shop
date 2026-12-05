import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth, useUser } from "@clerk/react";
import { Lock, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { CouponBox, Totals, StockLeft } from "@/components/CartDrawer";
import { SavingsNote } from "@/components/SavingsNote";
import { useCart } from "@/context/CartContext";
import { authed, errMsg, imgSrc, inr } from "@/lib/api";
import { payWithRazorpay } from "@/lib/razorpay";

const FIELDS = [
  ["name", "Full name", "sm:col-span-2"], ["phone", "Mobile number (10 digits)", ""], ["pincode", "PIN code", ""],
  ["line1", "House / flat, street", "sm:col-span-2"], ["line2", "Area, landmark (optional)", "sm:col-span-2"],
  ["city", "City", ""], ["state", "State", ""],
];

const validate = (a) => {
  if (!a.name || a.name.trim().length < 2) return "Please enter your full name.";
  if (!/^[6-9]\d{9}$/.test(a.phone || "")) return "Please enter a valid 10-digit mobile number.";
  if (!/^\d{6}$/.test(a.pincode || "")) return "Please enter a valid 6-digit PIN code.";
  if (!a.line1 || a.line1.trim().length < 3) return "Please enter your street address.";
  if (!a.city || !a.state) return "Please enter your city and state.";
  return null;
};

export default function Checkout() {
  const { items, coupon, setCoupon, clear } = useCart();
  const { getToken } = useAuth();
  const { user } = useUser();
  const navigate = useNavigate();
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [addr, setAddr] = useState(() => {
    try { return JSON.parse(localStorage.getItem("ip_addr") || "null") || {}; } catch { return {}; }
  });

  useEffect(() => {
    if (!addr.name && user?.fullName) setAddr((a) => ({ ...a, name: user.fullName }));
  }, [user, addr.name]);

  useEffect(() => {
    if (!items.length) { setQuote(null); return; }
    authed(getToken, "post", "/checkout/quote", { items, coupon_code: coupon || null })
      .then((r) => setQuote(r.data)).catch(() => setQuote(null));
  }, [items, coupon, getToken]);

  const pay = async () => {
    const v = validate(addr);
    if (v) return toast.error(v);
    setBusy(true);
    try {
      localStorage.setItem("ip_addr", JSON.stringify(addr));
      const { data } = await authed(getToken, "post", "/checkout/create", {
        items, coupon_code: quote?.coupon_code || null,
        address: { ...addr, line2: addr.line2 || "" },
      });
      clear();
      const res = await payWithRazorpay(data, getToken);
      if (res === "paid") toast.success("Payment received — thank you!");
      else toast("Payment not completed. You can retry from your order.");
      navigate(`/orders/${data.order_id}`);
    } catch (e) {
      toast.error(e?.message && !e.response ? e.message : errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (!items.length) {
    return (
      <div className="max-w-xl mx-auto px-4 py-32 text-center" data-testid="checkout-empty">
        <p className="font-display text-4xl text-[#012967]">Your bag is empty</p>
        <Link to="/shop" className="inline-block mt-6 rounded-full bg-[#012967] text-white px-6 py-3 text-sm">Explore perfumes</Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-10 sm:pt-16" data-testid="checkout-page">
      <h1 className="font-display text-5xl text-[#012967]">Checkout</h1>
      <div className="grid lg:grid-cols-12 gap-10 mt-10">
        <section className="lg:col-span-7">
          <p className="eyebrow mb-5">Shipping address</p>
          <div className="grid sm:grid-cols-2 gap-4">
            {FIELDS.map(([k, label, span]) => (
              <label key={k} className={`block ${span}`}>
                <span className="text-xs text-[#6E645E]">{label}</span>
                <input data-testid={`address-${k}`} value={addr[k] || ""} inputMode={["phone", "pincode"].includes(k) ? "numeric" : undefined}
                  onChange={(e) => setAddr({ ...addr, [k]: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-[#E8E0D6] bg-white px-4 py-3 text-sm outline-none focus:border-[#012967]" />
              </label>
            ))}
          </div>
          <p className="text-xs text-[#6E645E] mt-4">We currently ship within India. Order updates go to {user?.primaryEmailAddress?.emailAddress || "your email"}.</p>
        </section>
        <aside className="lg:col-span-5">
          <div className="rounded-[28px] bg-white border border-[#E8E0D6] p-6 sm:p-8 space-y-6 lg:sticky lg:top-28" data-testid="checkout-summary">
            <p className="eyebrow">Order summary</p>
            <div className="space-y-4">
              {(quote?.lines || []).map((l) => (
                <div key={l.product_id + l.ml} className="flex gap-3 items-center">
                  <img src={imgSrc(l.image)} alt="" className="w-14 h-16 rounded-xl object-cover" />
                  <div className="flex-1 min-w-0"><p className="text-sm font-medium truncate">{l.name}</p><p className="text-xs text-[#6E645E]">{l.ml} ml × {l.qty}</p><StockLeft l={l} /></div>
                  <p className="text-sm">{inr(l.line_total)}</p>
                </div>
              ))}
              {(quote?.issues || []).map((i) => <p key={i} className="text-xs text-[#B3261E]">{i}</p>)}
            </div>
            {quote && <CouponBox coupon={coupon} setCoupon={setCoupon} error={quote.coupon_error} applied={quote.coupon_code} />}
            {quote && <SavingsNote q={quote} />}
            {quote && <Totals q={quote} />}
            <button data-testid="pay-now-btn" disabled={busy || !quote?.lines?.length} onClick={pay}
              className="w-full rounded-full bg-[#012967] text-white py-4 text-sm tracking-wide inline-flex items-center justify-center gap-2 hover:bg-[#001A45] transition-colors disabled:opacity-50">
              <Lock className="w-4 h-4" /> {busy ? "Opening payment…" : `Pay ${quote ? inr(quote.total) : ""}`}
            </button>
            <p className="text-xs text-[#6E645E] flex items-center gap-2 justify-center"><ShieldCheck className="w-4 h-4" /> Secured by Razorpay · Cards, UPI, net banking, wallets</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

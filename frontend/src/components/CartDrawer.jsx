import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { useAuth } from "@clerk/react";
import { Flame, Minus, Plus, X, Tag, Truck } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useCart } from "@/context/CartContext";
import { API, imgSrc, inr } from "@/lib/api";
import { SavingsNote } from "@/components/SavingsNote";

export const useQuote = (items, coupon) => {
  const [quote, setQuote] = useState(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!items.length) {
      setQuote(null);
      return;
    }
    let live = true;
    setLoading(true);
    axios.post(`${API}/cart/quote`, { items, coupon_code: coupon || null })
      .then((r) => live && setQuote(r.data))
      .catch(() => live && setQuote(null))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [items, coupon]);
  return { quote, loading };
};

export const CouponBox = ({ coupon, setCoupon, error, applied }) => {
  const [code, setCode] = useState(coupon || "");
  useEffect(() => { setCode(coupon || ""); }, [coupon]);
  return (
    <div>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Tag className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6E645E]" />
          <input data-testid="coupon-input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Coupon code"
            className="w-full rounded-full border border-[#E8E0D6] bg-white pl-9 pr-3 py-2.5 text-sm outline-none focus:border-[#012967]" />
        </div>
        {applied ? (
          <button data-testid="coupon-remove-btn" onClick={() => setCoupon("")} className="rounded-full px-4 text-sm border border-[#E8E0D6] hover:border-[#6F7F96]">Remove</button>
        ) : (
          <button data-testid="coupon-apply-btn" onClick={() => code.trim() && setCoupon(code.trim())} className="rounded-full px-5 text-sm bg-[#012967] text-white hover:bg-[#001A45] transition-colors">Apply</button>
        )}
      </div>
      {coupon && error && <p data-testid="coupon-error" className="text-xs text-[#B3261E] mt-2">{error}</p>}
      {applied && <p data-testid="coupon-success" className="text-xs text-[#012967] mt-2">Code {applied} applied.</p>}
    </div>
  );
};

export const Totals = ({ q }) => (
  <dl className="space-y-2 text-sm" data-testid="order-totals">
    <div className="flex justify-between"><dt className="text-[#6E645E]">Subtotal</dt><dd>{inr(q.original_subtotal)}</dd></div>
    {q.sale_savings > 0 && <div className="flex justify-between text-[#012967]"><dt>Sale savings</dt><dd>−{inr(q.sale_savings)}</dd></div>}
    {q.coupon_discount > 0 && <div className="flex justify-between text-[#012967]"><dt>Coupon {q.coupon_code}</dt><dd>−{inr(q.coupon_discount)}</dd></div>}
    <div className="flex justify-between"><dt className="text-[#6E645E]">Shipping</dt><dd>{q.shipping ? inr(q.shipping) : "Free"}</dd></div>
    <div className="flex justify-between pt-3 border-t border-[#E8E0D6] text-base font-medium text-[#012967]"><dt>Total</dt><dd data-testid="order-total">{inr(q.total)}</dd></div>
    <p className="text-xs text-[#6E645E] text-right">Taxes included</p>
  </dl>
);

export const StockLeft = ({ l }) => l.stock_left ? (
  <p data-testid={`cart-stock-left-${l.slug}-${l.ml}`} className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold bg-[#FFF4E0] text-[#8A4B00] rounded-full px-2.5 py-0.5">
    <Flame className="w-3 h-3" /> {l.qty >= l.stock_left ? (l.stock_left === 1 ? "You have the last one" : `You have the last ${l.stock_left}`) : `Only ${l.stock_left} left`}
  </p>
) : null;

const Line = ({ l, setQty }) => (
  <div className="flex gap-4" data-testid={`cart-line-${l.slug}-${l.ml}`}>
    <img src={imgSrc(l.image)} alt="" className="w-20 h-24 rounded-2xl object-cover bg-[#F5EFE6]" />
    <div className="flex-1 min-w-0">
      <div className="flex justify-between gap-2">
        <Link to={`/product/${l.slug}`} className="font-display text-xl leading-tight text-[#2C2825]">{l.name}</Link>
        <button data-testid={`cart-remove-${l.slug}-${l.ml}`} onClick={() => setQty(l.product_id, l.ml, 0)} aria-label="Remove"><X className="w-4 h-4 text-[#6E645E]" /></button>
      </div>
      <p className="text-xs text-[#6E645E] mt-0.5">{l.ml} ml</p>
      <StockLeft l={l} />
      <div className="flex items-center justify-between mt-3">
        <div className="flex items-center rounded-full border border-[#E8E0D6]">
          <button data-testid={`cart-dec-${l.slug}-${l.ml}`} className="p-2" onClick={() => setQty(l.product_id, l.ml, l.qty - 1)}><Minus className="w-3.5 h-3.5" /></button>
          <span className="w-6 text-center text-sm">{l.qty}</span>
          <button data-testid={`cart-inc-${l.slug}-${l.ml}`} className="p-2 disabled:opacity-30" disabled={!!l.stock_left && l.qty >= l.stock_left} onClick={() => setQty(l.product_id, l.ml, l.qty + 1)}><Plus className="w-3.5 h-3.5" /></button>
        </div>
        <div className="text-right">
          <p className="text-sm font-medium text-[#012967]">{inr(l.line_total)}</p>
          {l.on_sale && <p className="text-xs text-[#6E645E] line-through">{inr(l.original_price * l.qty)}</p>}
        </div>
      </div>
    </div>
  </div>
);

export const CartDrawer = () => {
  const { items, setQty, coupon, setCoupon, open, setOpen } = useCart();
  const { quote } = useQuote(items, coupon);
  const { isSignedIn } = useAuth();
  const navigate = useNavigate();
  const remaining = quote ? quote.free_shipping_threshold - (quote.subtotal - quote.coupon_discount) : 0;
  const checkout = () => {
    setOpen(false);
    if (!isSignedIn) toast("Please sign in to place your order");
    navigate(isSignedIn ? "/checkout" : "/sign-in?next=/checkout");
  };
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="right" className="bg-[#FAF8F5] w-full sm:max-w-md flex flex-col p-0" data-testid="cart-drawer">
        <div className="px-6 pt-6 pb-4 border-b border-[#E8E0D6]">
          <SheetTitle className="font-display text-3xl font-medium text-[#012967]">Your bag</SheetTitle>
        </div>
        {!items.length ? (
          <div className="flex-1 grid place-items-center text-center px-6">
            <div>
              <p className="font-display text-2xl text-[#2C2825]">Your bag is empty</p>
              <p className="text-sm text-[#6E645E] mt-2">Find a scent that feels like yours.</p>
              <button data-testid="cart-empty-shop-btn" onClick={() => { setOpen(false); navigate("/shop"); }} className="mt-6 rounded-full bg-[#012967] text-white px-6 py-3 text-sm">Explore perfumes</button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6" data-lenis-prevent>
              {quote && remaining > 0 && (
                <div className="rounded-2xl bg-[#E6ECF7] p-4 text-sm text-[#012967]" data-testid="free-shipping-progress">
                  <p className="flex items-center gap-2"><Truck className="w-4 h-4" /> Add {inr(remaining)} more for free shipping</p>
                  <div className="h-1.5 bg-white rounded-full mt-3 overflow-hidden">
                    <div className="h-full bg-[#012967] rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, 100 - (remaining * 100) / quote.free_shipping_threshold)}%` }} />
                  </div>
                </div>
              )}
              {(quote?.lines || []).map((l) => <Line key={`${l.product_id}${l.ml}`} l={l} setQty={setQty} />)}
              {(quote?.issues || []).map((i) => <p key={i} className="text-xs text-[#B3261E]">{i}</p>)}
            </div>
            {quote && (
              <div className="border-t border-[#E8E0D6] px-6 py-5 space-y-4 bg-white/60">
                <CouponBox coupon={coupon} setCoupon={setCoupon} error={quote.coupon_error} applied={quote.coupon_code} />
                <SavingsNote q={quote} />
                <Totals q={quote} />
                <button data-testid="cart-checkout-btn" onClick={checkout} className="w-full rounded-full bg-[#012967] text-white py-3.5 text-sm tracking-wide hover:bg-[#001A45] transition-colors">Checkout</button>
              </div>
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};

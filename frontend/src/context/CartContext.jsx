import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/react";
import { authed } from "@/lib/api";

const KEY = "ip_cart";
const CKEY = "ip_coupon";
const CartCtx = createContext(null);

const load = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

const merge = (a, b) => {
  const map = new Map();
  [...a, ...b].forEach((i) => {
    const k = `${i.product_id}:${i.ml}`;
    const prev = map.get(k);
    map.set(k, { product_id: i.product_id, ml: i.ml, qty: Math.min(10, (prev?.qty || 0) + i.qty) });
  });
  return [...map.values()];
};

export function CartProvider({ children }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [items, setItems] = useState(load);
  const [coupon, setCouponState] = useState(() => localStorage.getItem(CKEY) || "");
  const [open, setOpen] = useState(false);
  const synced = useRef(false);

  // Runs before the auth effect: guests (and taps made before sign-in status is known) persist locally;
  // on sign-out the account bag is not copied into the browser.
  useEffect(() => {
    if (!isLoaded || !isSignedIn) {
      if (!synced.current) localStorage.setItem(KEY, JSON.stringify(items));
      return;
    }
    if (!synced.current) return;
    const t = setTimeout(() => authed(getToken, "put", "/me/cart", { items }).catch(() => {}), 500);
    return () => clearTimeout(t);
  }, [items, isLoaded, isSignedIn, getToken]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      if (synced.current) {
        synced.current = false;
        localStorage.removeItem(KEY);
        localStorage.removeItem(CKEY);
        setCouponState("");
        setItems([]);
      }
      return;
    }
    (async () => {
      try {
        const r = await authed(getToken, "get", "/me/cart");
        const merged = merge(Array.isArray(r.data?.items) ? r.data.items : [], load());
        localStorage.removeItem(KEY);
        setItems(merged);
        synced.current = true;
        await authed(getToken, "put", "/me/cart", { items: merged });
      } catch {}
    })();
  }, [isLoaded, isSignedIn, getToken]);

  const add = useCallback((product_id, ml, qty = 1) => {
    setItems((cur) => merge(cur, [{ product_id, ml, qty }]));
    setOpen(true);
  }, []);
  const setQty = useCallback((product_id, ml, qty) => {
    setItems((cur) =>
      qty <= 0
        ? cur.filter((i) => !(i.product_id === product_id && i.ml === ml))
        : cur.map((i) => (i.product_id === product_id && i.ml === ml ? { ...i, qty: Math.min(10, qty) } : i)),
    );
  }, []);
  const clear = useCallback(() => {
    setItems([]);
    setCouponState("");
    localStorage.removeItem(CKEY);
  }, []);
  const setCoupon = useCallback((c) => {
    setCouponState(c);
    if (c) localStorage.setItem(CKEY, c);
    else localStorage.removeItem(CKEY);
  }, []);

  const count = items.reduce((s, i) => s + i.qty, 0);
  return (
    <CartCtx.Provider value={{ items, count, add, setQty, clear, coupon, setCoupon, open, setOpen }}>
      {children}
    </CartCtx.Provider>
  );
}

export const useCart = () => useContext(CartCtx);

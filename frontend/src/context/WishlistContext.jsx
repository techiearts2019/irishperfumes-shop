import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@clerk/react";
import { toast } from "sonner";
import { authed, errMsg } from "@/lib/api";

const Ctx = createContext(null);

export function WishlistProvider({ children }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const navigate = useNavigate();
  const [ids, setIds] = useState([]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) { setIds([]); return; }
    authed(getToken, "get", "/me/wishlist").then((r) => setIds(Array.isArray(r.data?.ids) ? r.data.ids : [])).catch(() => {});
  }, [isLoaded, isSignedIn, getToken]);

  const toggle = useCallback(async (product) => {
    if (!isSignedIn) {
      toast("Sign in to save favourites", { action: { label: "Sign in", onClick: () => navigate(`/sign-in?next=/product/${product.slug}`) } });
      return;
    }
    const saved = ids.includes(product.id);
    setIds((cur) => (saved ? cur.filter((i) => i !== product.id) : [...cur, product.id]));
    try {
      await authed(getToken, saved ? "delete" : "put", `/me/wishlist/${product.id}`);
      toast.success(saved ? `${product.name} removed from your wishlist` : `${product.name} saved to your wishlist`);
    } catch (e) {
      setIds((cur) => (saved ? [...cur, product.id] : cur.filter((i) => i !== product.id)));
      toast.error(errMsg(e));
    }
  }, [ids, isSignedIn, getToken, navigate]);

  return <Ctx.Provider value={{ ids, has: (id) => ids.includes(id), toggle, count: ids.length }}>{children}</Ctx.Provider>;
}

export const useWishlist = () => useContext(Ctx);

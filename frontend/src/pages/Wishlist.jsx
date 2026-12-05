import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@clerk/react";
import { ProductCard } from "@/components/ProductCard";
import { useWishlist } from "@/context/WishlistContext";
import { authed } from "@/lib/api";

export default function Wishlist() {
  const { getToken } = useAuth();
  const { ids } = useWishlist();
  const [items, setItems] = useState(null);
  useEffect(() => {
    authed(getToken, "get", "/me/wishlist").then((r) => setItems(Array.isArray(r.data?.items) ? r.data.items : [])).catch(() => setItems([]));
  }, [getToken]);
  const shown = (items || []).filter((p) => ids.includes(p.id));
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-10 sm:pt-16" data-testid="wishlist-page">
      <p className="eyebrow mb-3">Your account</p>
      <h1 className="font-display text-5xl sm:text-6xl text-[#012967]">Wishlist</h1>
      {items === null ? <p className="mt-10 text-[#6E645E]">Loading…</p> : !shown.length ? (
        <div className="mt-10" data-testid="wishlist-empty">
          <p className="text-[#6E645E]">Tap the heart on any perfume to save it here.</p>
          <Link to="/shop" className="inline-block mt-6 rounded-full bg-[#012967] text-white px-6 py-3 text-sm">Explore perfumes</Link>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-10 sm:gap-x-6">
          {shown.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}
        </div>
      )}
    </div>
  );
}

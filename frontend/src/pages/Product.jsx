import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import axios from "axios";
import { Award, Flame, Minus, Plus, Check } from "lucide-react";
import { toast } from "sonner";
import { Price } from "@/components/Price";
import { ProductCard } from "@/components/ProductCard";
import { Reviews } from "@/components/Reviews";
import { HeartButton, Stars } from "@/components/Stars";
import { StockAlertButton } from "@/components/StockAlertButton";
import { useCart } from "@/context/CartContext";
import { API, imgSrc } from "@/lib/api";

const Notes = ({ notes }) => (
  <div className="space-y-3" data-testid="notes-pyramid">
    {[["top", "Top notes", "First impression", "w-[70%]"], ["heart", "Heart notes", "After 30 minutes", "w-[85%]"], ["base", "Base notes", "Lingers for hours", "w-full"]].map(([k, t, s, w]) => (
      <div key={k} className={`${w} mx-auto rounded-2xl bg-white border border-[#E8E0D6] px-5 py-4 text-center`}>
        <p className="eyebrow !text-[10px]">{t} · {s}</p>
        <p className="font-display text-xl text-[#012967] mt-1">{(notes?.[k] || []).join(" · ") || "—"}</p>
      </div>
    ))}
  </div>
);

export default function Product() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [img, setImg] = useState(0);
  const [ml, setMl] = useState(null);
  const [qty, setQty] = useState(1);
  const { add } = useCart();

  useEffect(() => {
    setData(null);
    setError(false);
    setImg(0);
    setQty(1);
    axios.get(`${API}/products/${slug}`).then((r) => {
      setData(r.data);
      const first = r.data?.product?.sizes?.find((s) => s.stock > 0) || r.data?.product?.sizes?.[0];
      setMl(first?.ml ?? null);
    }).catch(() => setError(true));
  }, [slug]);

  if (error) return <div className="max-w-7xl mx-auto px-4 py-32 text-center"><p className="font-display text-4xl text-[#012967]">Perfume not found</p><Link to="/shop" className="underline mt-4 inline-block">Back to shop</Link></div>;
  if (!data) return <div className="max-w-7xl mx-auto px-4 py-32 text-center text-[#6E645E]">Loading…</div>;
  const p = data.product;
  const size = p.sizes.find((s) => s.ml === ml) || p.sizes[0];
  const images = p.images?.length ? p.images : [""];
  const inStock = size?.stock > 0;

  const addToBag = () => {
    add(p.id, size.ml, qty);
    toast.success(`${p.name} ${size.ml} ml added to your bag`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-8 sm:pt-14" data-testid="product-page">
      <nav className="text-xs text-[#6E645E] mb-8"><Link to="/shop" className="hover:text-[#012967]">Shop</Link> / <Link to={`/shop?category=${p.category}`} className="capitalize hover:text-[#012967]">{p.category}</Link> / <span className="text-[#2C2825]">{p.name}</span></nav>
      <div className="grid lg:grid-cols-12 gap-10 lg:gap-16">
        <div className="lg:col-span-7">
          <div className="aspect-[4/5] rounded-[32px] overflow-hidden bg-[#F5EFE6]">
            <img data-testid="product-main-image" src={imgSrc(images[img])} alt={p.name} className="w-full h-full object-cover" />
          </div>
          {images.length > 1 && (
            <div className="flex gap-3 mt-4">
              {images.map((u, i) => (
                <button key={u + i} data-testid={`product-thumb-${i}`} onClick={() => setImg(i)} className={`w-20 h-24 rounded-2xl overflow-hidden border-2 transition-colors ${i === img ? "border-[#012967]" : "border-transparent"}`}>
                  <img src={imgSrc(u)} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="lg:col-span-5 lg:pt-6">
          {p.bestseller && <span data-testid="product-bestseller-badge" className="inline-flex items-center gap-1 mb-3 text-[11px] font-semibold tracking-wider uppercase bg-[#DCE3EC] text-[#012967] rounded-full px-3 py-1"><Award className="w-3 h-3" /> Bestseller</span>}
          <p className="eyebrow">{p.category} · {p.family}</p>
          <div className="flex items-start justify-between gap-4 mt-3">
            <h1 className="font-display text-5xl sm:text-6xl text-[#012967] leading-none" data-testid="product-name">{p.name}</h1>
            <HeartButton product={p} testid="product-wishlist-btn" className="w-12 h-12 shrink-0 border border-[#E8E0D6] bg-white hover:border-[#6F7F96]" />
          </div>
          {p.rating_count > 0 && (
            <a href="#reviews" className="mt-3 inline-flex items-center gap-2 text-sm text-[#6E645E]" data-testid="product-rating"><Stars value={p.rating_avg} /> {p.rating_avg} · {p.rating_count} review{p.rating_count > 1 ? "s" : ""}</a>
          )}
          <div className="mt-6"><Price size="lg" final={size.final_price} original={size.price} testid="product-price" /></div>
          <p className="text-xs text-[#6E645E] mt-1">Inclusive of all taxes</p>
          <div className="mt-8">
            <p className="eyebrow mb-3">Bottle size</p>
            <div className="flex gap-3">
              {p.sizes.map((s) => (
                <button key={s.ml} data-testid={`size-option-${s.ml}`} onClick={() => { setMl(s.ml); setQty(1); }}
                  className={`rounded-2xl border px-5 py-3 text-left transition-colors ${s.ml === size.ml ? "border-[#012967] bg-[#E6ECF7]" : "border-[#E8E0D6] bg-white hover:border-[#012967]"} ${s.stock <= 0 ? "opacity-50" : ""}`}>
                  <span className="block text-sm font-medium">{s.ml} ml</span>
                  <span className="block text-xs text-[#6E645E]">{s.stock <= 0 ? "Sold out" : `₹${s.final_price.toLocaleString("en-IN")}`}</span>
                </button>
              ))}
            </div>
          </div>
          <p className="mt-5 text-sm flex items-center gap-2" data-testid="stock-status">
            {!inStock ? null : size.stock <= 5
              ? <span data-testid="low-stock-nudge" className="inline-flex items-center gap-1.5 font-semibold bg-[#FFF4E0] text-[#8A4B00] rounded-full px-3 py-1"><Flame className="w-4 h-4" /> Only {size.stock} left in {size.ml} ml — order soon</span>
              : <><Check className="w-4 h-4 text-[#012967]" /> In stock</>}
            {inStock ? null : <span className="text-[#B3261E]">Sold out in this size</span>}
          </p>
          <div className="mt-6 flex gap-3">
            <div className="flex items-center rounded-full border border-[#E8E0D6] bg-white">
              <button data-testid="qty-dec" className="p-3.5" onClick={() => setQty((q) => Math.max(1, q - 1))}><Minus className="w-4 h-4" /></button>
              <span className="w-8 text-center" data-testid="qty-value">{qty}</span>
              <button data-testid="qty-inc" className="p-3.5" onClick={() => setQty((q) => Math.min(Math.min(10, size.stock), q + 1))}><Plus className="w-4 h-4" /></button>
            </div>
            <button data-testid="add-to-cart-btn" disabled={!inStock} onClick={addToBag}
              className="flex-1 rounded-full bg-[#012967] text-white text-sm tracking-wide py-3.5 transition-transform hover:-translate-y-0.5 disabled:opacity-40 disabled:hover:translate-y-0">
              {inStock ? "Add to bag" : "Sold out"}
            </button>
          </div>
          {!inStock && <StockAlertButton product={p} ml={size.ml} />}
          <p className="mt-10 text-base text-[#5A524C] leading-relaxed" data-testid="product-description">{p.description}</p>
          <div className="mt-10"><p className="eyebrow mb-4">Fragrance notes</p><Notes notes={p.notes} /></div>
        </div>
      </div>
      <Reviews slug={p.slug} />
      {data.related?.length > 0 && (
        <section className="mt-24" data-testid="related-products">
          <h2 className="font-display text-4xl text-[#012967] mb-10">You may also like</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-10 sm:gap-x-6">
            {data.related.map((r, i) => <ProductCard key={r.id} p={r} index={i} />)}
          </div>
        </section>
      )}
    </div>
  );
}

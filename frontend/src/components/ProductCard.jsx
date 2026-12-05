import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Award, Plus } from "lucide-react";
import { toast } from "sonner";
import { Price } from "@/components/Price";
import { HeartButton, Stars } from "@/components/Stars";
import { useCart } from "@/context/CartContext";
import { imgSrc } from "@/lib/api";

const NEW_DAYS = 30;
const isNew = (p) => !!p.created_at && Date.now() - new Date(p.created_at).getTime() < NEW_DAYS * 864e5;

export const ProductCard = ({ p, index = 0 }) => {
  const { add } = useCart();
  const size = p.sizes?.find((s) => s.stock > 0);
  const quickAdd = (e) => {
    e.preventDefault();
    if (!size) return;
    add(p.id, size.ml, 1);
    toast.success(`${p.name} ${size.ml} ml added to your bag`);
  };
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.6, delay: (index % 4) * 0.06 }}>
      <Link to={`/product/${p.slug}`} data-testid={`product-card-${p.slug}`} className="group block">
        <div className="relative aspect-[4/5] overflow-hidden rounded-[28px] bg-[#F5EFE6]">
          <img src={imgSrc(p.images?.[0])} alt={p.name} loading="lazy"
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(255,255,255,0.25),transparent_60%)]" />
          <div className="absolute top-4 left-4 flex flex-col items-start gap-1.5">
            {!p.in_stock && <span className="text-[11px] font-semibold tracking-wider uppercase bg-[#2C2825] text-white rounded-full px-3 py-1">Sold out</span>}
            {isNew(p) && <span data-testid={`new-badge-${p.slug}`} className="text-[11px] font-semibold tracking-wider uppercase bg-[#012967] text-white rounded-full px-3 py-1">New</span>}
            {p.bestseller && <span data-testid={`bestseller-badge-${p.slug}`} className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider uppercase bg-[#DCE3EC] text-[#012967] rounded-full px-3 py-1"><Award className="w-3 h-3" /> Bestseller</span>}
            {p.low_stock > 0 && <span data-testid={`low-stock-badge-${p.slug}`} className="text-[11px] font-semibold tracking-wider uppercase bg-[#FFF4E0] text-[#8A4B00] rounded-full px-3 py-1">Only {p.low_stock} left</span>}
            {p.low_stock_size && <span data-testid={`low-stock-badge-${p.slug}`} className="text-[11px] font-semibold tracking-wider uppercase bg-[#FFF4E0] text-[#8A4B00] rounded-full px-3 py-1">{p.low_stock_size.ml} ml · {p.low_stock_size.left} left</span>}
            {p.max_off > 0 && <span className="text-[11px] font-semibold tracking-wider uppercase bg-[#FAF8F5] text-[#012967] rounded-full px-3 py-1">{p.max_off}% off</span>}
          </div>
          <HeartButton product={p} className="absolute top-4 right-4 w-10 h-10 bg-[#FAF8F5]/90 backdrop-blur hover:bg-white" />
          {size && (
            <button data-testid={`quick-add-${p.slug}`} onClick={quickAdd} aria-label="Quick add"
              className="absolute bottom-4 right-4 w-11 h-11 rounded-full bg-[#FAF8F5] text-[#012967] grid place-items-center shadow-[0_10px_30px_-10px_rgba(1,41,103,0.4)] transition-transform duration-300 hover:-translate-y-0.5 hover:bg-[#012967] hover:text-white">
              <Plus className="w-5 h-5" />
            </button>
          )}
        </div>
        <div className="pt-4 px-1">
          <p className="eyebrow !text-[10px]">{p.category} · {p.family}</p>
          <h3 className="font-display text-xl sm:text-2xl text-[#2C2825] mt-1 group-hover:text-[#012967] transition-colors">{p.name}</h3>
          <div className="mt-1.5 text-sm"><span className="text-[#6E645E] mr-1.5">from</span><Price final={p.min_final} original={p.min_price} /></div>
          {p.rating_count > 0 && (
            <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#6E645E]" data-testid={`card-rating-${p.slug}`}><Stars value={p.rating_avg} size="w-3.5 h-3.5" /> {p.rating_avg} ({p.rating_count})</div>
          )}
        </div>
      </Link>
    </motion.div>
  );
};

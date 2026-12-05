import { Heart, Star } from "lucide-react";
import { motion } from "framer-motion";
import { useWishlist } from "@/context/WishlistContext";

export const Stars = ({ value = 0, size = "w-4 h-4", testid }) => (
  <span className="inline-flex items-center gap-0.5" data-testid={testid} aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <span key={i} className={`relative ${size}`}>
        <Star className={`${size} text-[#E3D7C8]`} fill="#E3D7C8" strokeWidth={0} />
        <span className="absolute inset-0 overflow-hidden" style={{ width: `${Math.max(0, Math.min(1, value - i + 1)) * 100}%` }}>
          <Star className={`${size} text-[#C29B38]`} fill="#C29B38" strokeWidth={0} />
        </span>
      </span>
    ))}
  </span>
);

export const StarInput = ({ value, onChange }) => (
  <div className="flex gap-1" role="radiogroup" aria-label="Your rating">
    {[1, 2, 3, 4, 5].map((i) => (
      <button key={i} type="button" data-testid={`star-input-${i}`} onClick={() => onChange(i)} aria-label={`${i} star${i > 1 ? "s" : ""}`}
        className="p-0.5 transition-transform hover:scale-110">
        <Star className="w-7 h-7" strokeWidth={1.2} color="#C29B38" fill={i <= value ? "#C29B38" : "transparent"} />
      </button>
    ))}
  </div>
);

export const HeartButton = ({ product, className = "", testid }) => {
  const { has, toggle } = useWishlist();
  const on = has(product.id);
  return (
    <button data-testid={testid || `wishlist-btn-${product.slug}`} aria-pressed={on} aria-label={on ? "Remove from wishlist" : "Save to wishlist"}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(product); }}
      className={`grid place-items-center rounded-full transition-colors ${className}`}>
      <motion.span key={on ? "on" : "off"} initial={{ scale: 0.7 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 400, damping: 15 }}>
        <Heart className="w-5 h-5" color={on ? "#6F7F96" : "#012967"} fill={on ? "#6F7F96" : "transparent"} strokeWidth={1.6} />
      </motion.span>
    </button>
  );
};

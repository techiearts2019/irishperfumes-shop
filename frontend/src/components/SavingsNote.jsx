import { motion } from "framer-motion";
import { PartyPopper, Sparkles } from "lucide-react";
import { inr } from "@/lib/api";

const BURST = [[-46, -18], [-22, -30], [8, -34], [36, -24], [52, -6]];

export const SavingsNote = ({ q }) => {
  const total = q?.total_savings ?? 0;
  if (total <= 0) return null;
  const parts = [q.sale_savings > 0 && `${inr(q.sale_savings)} on sale prices`, q.coupon_discount > 0 && `${inr(q.coupon_discount)} with ${q.coupon_code}`].filter(Boolean);
  const detail = parts.length > 1 ? parts.join(" + ") : q.coupon_discount > 0 ? `Thanks to code ${q.coupon_code}` : "On sale prices";
  return (
    <motion.div key={`${q.coupon_code || ""}-${total}`} data-testid="savings-note" role="status"
      initial={{ scale: 0.96, y: 4 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 420, damping: 18 }}
      className="relative flex items-center gap-3 rounded-2xl bg-[#012967] text-[#F5EFE6] px-4 py-3">
      <span className="relative grid place-items-center w-9 h-9 rounded-full bg-white/10 shrink-0">
        <PartyPopper className="w-4 h-4 text-[#E5C77A]" />
        {BURST.map(([x, y], i) => (
          <motion.span key={i} aria-hidden className="absolute" initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
            animate={{ x, y, opacity: 0, scale: 1 }} transition={{ duration: 0.9, delay: 0.05 * i, ease: "easeOut" }}>
            <Sparkles className="w-3 h-3 text-[#E5C77A]" />
          </motion.span>
        ))}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium" data-testid="savings-amount">Yay! You're saving {inr(total)}</p>
        <p className="text-xs text-[#F5EFE6]/80 mt-0.5" data-testid="savings-breakdown">{detail}</p>
      </div>
    </motion.div>
  );
};

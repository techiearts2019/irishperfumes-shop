import { Link } from "react-router-dom";
import { motion, useMotionValue, useSpring, useTransform, useScroll } from "framer-motion";
import { ArrowRight } from "lucide-react";

const LINES = ["Fragrance,", "softly told", "in Irish light."];

export const Hero = () => {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [8, -8]), { stiffness: 120, damping: 18 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-10, 10]), { stiffness: 120, damping: 18 });
  const { scrollY } = useScroll();
  const lift = useTransform(scrollY, [0, 600], [0, -60]);
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  };
  const reset = () => { mx.set(0); my.set(0); };

  return (
    <section className="relative overflow-hidden grain" data-testid="hero-section">
      <div className="absolute -top-40 -right-40 w-[520px] h-[520px] rounded-full bg-[#F2DDD9]/60 blur-3xl" />
      <div className="absolute bottom-0 -left-40 w-[420px] h-[420px] rounded-full bg-[#E8EFEA] blur-3xl" />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-8 pt-12 sm:pt-20 pb-20 lg:pb-28 grid lg:grid-cols-12 gap-12 lg:gap-8 items-center">
        <div className="lg:col-span-6 order-2 lg:order-1">
          <p className="eyebrow mb-6">Perfumes for men, women & everyone</p>
          <h1 className="font-display font-light text-5xl sm:text-6xl lg:text-7xl leading-[1.02] tracking-tight text-[#244235]">
            {LINES.map((l, i) => (
              <span key={l} className="block overflow-hidden pb-1">
                <motion.span className="block" initial={{ y: "70%", opacity: 0 }} animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.9, delay: 0.15 + i * 0.18, ease: [0.22, 1, 0.36, 1] }}>
                  {i === 2 ? <em className="italic text-[#B86B77]">{l}</em> : l}
                </motion.span>
              </span>
            ))}
          </h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8, duration: 0.8 }}
            className="mt-8 text-base text-[#5A524C] leading-relaxed max-w-md">
            Hand-picked eaux de parfum with notes of wild clover, sea mist and warm amber — in bottles made to be kept.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.95, duration: 0.7 }}
            className="mt-10 flex flex-wrap gap-3">
            <Link to="/shop" data-testid="hero-shop-btn" className="group inline-flex items-center gap-2 rounded-full bg-[#244235] text-[#FAF8F5] px-7 py-3.5 text-sm tracking-wide transition-transform hover:-translate-y-0.5">
              Discover the collection <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link to="/offers" data-testid="hero-offers-btn" className="inline-flex items-center rounded-full border border-[#B86B77]/40 text-[#244235] px-7 py-3.5 text-sm hover:bg-[#F2DDD9]/60 transition-colors">
              See offers
            </Link>
          </motion.div>
        </div>
        <div className="lg:col-span-6 order-1 lg:order-2 flex justify-center" style={{ perspective: 1200 }}>
          <motion.div onMouseMove={onMove} onMouseLeave={reset} style={{ rotateX: rx, rotateY: ry, y: lift }}
            className="relative w-[78%] max-w-[440px] aspect-[3/4]" data-testid="hero-bottle">
            <div className="absolute inset-0 rounded-t-[999px] rounded-b-[40px] overflow-hidden bg-[#F5EFE6] shadow-[0_40px_80px_-30px_rgba(36,66,53,0.35)]">
              <img src="/images/hero.jpg" alt="Irish Perfumes bottle" className="w-full h-full object-cover scale-110" />
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(255,250,240,0.45),transparent_55%)]" />
            </div>
            <div className="absolute -bottom-5 -left-6 sm:-left-10 bg-[#FAF8F5]/90 backdrop-blur-xl border border-[#2C2825]/[0.06] rounded-2xl px-5 py-4 shadow-[0_20px_40px_-15px_rgba(36,66,53,0.18)]">
              <p className="eyebrow !text-[10px]">Signature</p>
              <p className="font-display text-xl text-[#244235]">Emerald Mist</p>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";

const BANNER = "https://customer-assets-v7afamib.emergentagent.net/job_irishperfumes-shop--2z9fcx6e/artifacts/bed4879235fe1368_homepage-banner-1.jpg";

export const Hero = () => (
  <section className="relative" data-testid="hero-section">
    <div className="max-w-[1600px] mx-auto px-0 sm:px-6 lg:px-8 pt-0 sm:pt-6">
      <motion.div initial={{ scale: 1.015 }} animate={{ scale: 1 }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
        className="overflow-hidden sm:rounded-[28px] shadow-[0_30px_60px_-30px_rgba(1,41,103,0.35)] bg-[#0A1430]">
        <Link to="/shop" aria-label="Shop Irish Perfumes" data-testid="hero-banner-link">
          <img src={BANNER} alt="Irish Perfumes — Fragrance that defines you, for men and women"
            className="w-full aspect-[4/3] object-cover object-center sm:aspect-auto sm:h-auto block" data-testid="hero-banner" fetchpriority="high" />
        </Link>
      </motion.div>
    </div>
    <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-6 sm:pt-8 pb-4 flex items-center justify-center gap-2.5 sm:gap-3">
      <Link to="/shop" data-testid="hero-shop-btn" className="group inline-flex items-center gap-2 rounded-full bg-[#012967] text-[#FAF8F5] px-5 sm:px-7 py-3.5 text-sm tracking-wide transition-transform hover:-translate-y-0.5">
        Discover the collection <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
      </Link>
      <Link to="/offers" data-testid="hero-offers-btn" className="inline-flex items-center rounded-full border border-[#6F7F96]/40 text-[#012967] px-5 sm:px-7 py-3.5 text-sm hover:bg-[#DCE3EC]/60 transition-colors">
        See offers
      </Link>
    </div>
  </section>
);

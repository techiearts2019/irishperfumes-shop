import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { motion } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { API, imgSrc } from "@/lib/api";

const FALLBACK = [{
  id: "default", href: "/shop", mobile_image: "", alt: "Irish Perfumes — Fragrance that defines you, for men and women",
  image: "https://customer-assets-v7afamib.emergentagent.net/job_irishperfumes-shop--2z9fcx6e/artifacts/bed4879235fe1368_homepage-banner-1.jpg",
}];
const INTERVAL = 6000;

const Slide = ({ b, active, anyMobile, first }) => (
  <motion.div className="absolute inset-0" initial={false} animate={{ opacity: active ? 1 : 0 }} transition={{ duration: 0.9 }}
    style={{ pointerEvents: active ? "auto" : "none", zIndex: active ? 2 : 1 }} aria-hidden={!active}>
    <Link to={b.href || "/shop"} data-testid={`hero-banner-link-${b.id}`} tabIndex={active ? 0 : -1} className="block w-full h-full relative">
      {!b.mobile_image && anyMobile && (
        <img src={imgSrc(b.image)} alt="" aria-hidden="true" className="sm:hidden absolute inset-0 w-full h-full object-cover scale-125 blur-2xl opacity-80" />
      )}
      <picture>
        {b.mobile_image && <source media="(max-width: 639px)" srcSet={imgSrc(b.mobile_image)} />}
        <img src={imgSrc(b.image)} alt={b.alt || "Irish Perfumes"} data-testid={`hero-banner-${b.id}`}
          loading={first ? "eager" : "lazy"} className={`relative w-full h-full ${!b.mobile_image && anyMobile ? "object-contain sm:object-cover" : "object-cover"} object-center`} />
      </picture>
    </Link>
  </motion.div>
);

export const Hero = () => {
  const [banners, setBanners] = useState(FALLBACK);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const touch = useRef(null);

  useEffect(() => {
    axios.get(`${API}/banners`).then((r) => {
      const list = Array.isArray(r.data) ? r.data.filter((b) => b?.image) : [];
      if (list.length) setBanners(list);
    }).catch(() => {});
  }, []);

  const n = banners.length;
  useEffect(() => {
    if (n < 2 || paused) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), INTERVAL);
    return () => clearInterval(t);
  }, [n, paused]);

  const go = (d) => setI((x) => (x + d + n) % n);
  const anyMobile = banners.some((b) => b.mobile_image);
  const idx = i % n;

  return (
    <section className="relative" data-testid="hero-section">
      <div className="max-w-[1600px] mx-auto px-0 sm:px-6 lg:px-8 pt-0 sm:pt-6">
        <div className={`relative overflow-hidden sm:rounded-[28px] shadow-[0_30px_60px_-30px_rgba(1,41,103,0.35)] bg-[#0A1430] ${anyMobile ? "aspect-[4/5]" : "aspect-[4/3]"} sm:aspect-[12/5]`}
          onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} data-testid="hero-carousel"
          onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touch.current === null) return;
            const dx = e.changedTouches[0].clientX - touch.current;
            if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
            touch.current = null;
          }}>
          {banners.map((b, k) => <Slide key={b.id} b={b} active={k === idx} anyMobile={anyMobile} first={k === 0} />)}
          {n > 1 && (
            <>
              <button data-testid="hero-prev" onClick={() => go(-1)} aria-label="Previous banner"
                className="hidden sm:grid absolute left-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/80 backdrop-blur place-items-center text-[#012967] hover:bg-white transition-colors">
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button data-testid="hero-next" onClick={() => go(1)} aria-label="Next banner"
                className="hidden sm:grid absolute right-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/80 backdrop-blur place-items-center text-[#012967] hover:bg-white transition-colors">
                <ChevronRight className="w-5 h-5" />
              </button>
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex gap-2" data-testid="hero-dots">
                {banners.map((b, k) => (
                  <button key={b.id} data-testid={`hero-dot-${k}`} onClick={() => setI(k)} aria-label={`Show banner ${k + 1}`}
                    className={`h-2 rounded-full transition-[width,background-color] duration-300 ${k === idx ? "w-6 bg-white" : "w-2 bg-white/60"}`} />
                ))}
              </div>
            </>
          )}
        </div>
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
};

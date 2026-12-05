import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";

const ITEMS = [
  { key: "women", title: "For Her", sub: "Rose, clover & white tea", img: "/images/women.jpg", span: "md:col-span-7 md:row-span-2", h: "min-h-[340px] md:min-h-[560px]" },
  { key: "men", title: "For Him", sub: "Vetiver, sea salt & leather", img: "/images/men.jpg", span: "md:col-span-5", h: "min-h-[270px]" },
  { key: "unisex", title: "For Everyone", sub: "Fig leaf, moss & amber", img: "/images/unisex.jpg", span: "md:col-span-5", h: "min-h-[270px]" },
];

export const Collections = () => (
  <section className="max-w-7xl mx-auto px-4 sm:px-8 py-16 sm:py-24" data-testid="collections-section">
    <div className="flex items-end justify-between gap-6 mb-10">
      <div>
        <p className="eyebrow mb-3">Collections</p>
        <h2 className="font-display text-4xl sm:text-5xl text-[#012967]">Find your signature</h2>
      </div>
      <Link to="/shop" className="hidden sm:inline text-sm text-[#012967] underline underline-offset-4 decoration-[#B86B77]/50">View all</Link>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-12 md:grid-rows-2 gap-5 lg:gap-6">
      {ITEMS.map((c, i) => (
        <motion.div key={c.key} className={c.span} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.7, delay: i * 0.1 }}>
          <Link to={`/shop?category=${c.key}`} data-testid={`collection-${c.key}`}
            className={`group relative block h-full ${c.h} overflow-hidden rounded-[32px] bg-[#F5EFE6]`}>
            <img src={c.img} alt={c.title} className="absolute inset-0 w-full h-full object-cover transition-transform duration-[900ms] group-hover:scale-[1.04]" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A1430]/75 via-transparent to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-8 flex items-end justify-between text-[#FAF8F5]">
              <div>
                <h3 className="font-display text-3xl sm:text-4xl">{c.title}</h3>
                <p className="text-sm text-[#F5EFE6] mt-1">{c.sub}</p>
              </div>
              <span className="w-11 h-11 rounded-full bg-[#FAF8F5] text-[#012967] grid place-items-center transition-transform group-hover:-translate-y-1">
                <ArrowUpRight className="w-5 h-5" />
              </span>
            </div>
          </Link>
        </motion.div>
      ))}
    </div>
  </section>
);

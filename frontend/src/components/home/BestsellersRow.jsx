import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ProductCard } from "@/components/ProductCard";

const arrowCls = "hidden sm:grid w-11 h-11 place-items-center rounded-full border border-[#E8E0D6] bg-white text-[#012967] transition-colors hover:bg-[#012967] hover:text-white";

export const BestsellersRow = ({ items, head }) => {
  const row = useRef(null);
  const [canSlide, setCanSlide] = useState(false);
  useEffect(() => {
    const check = () => setCanSlide(!!row.current && row.current.scrollWidth > row.current.clientWidth + 4);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [items]);
  const slide = (dir) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section className="max-w-7xl mx-auto py-16 sm:py-20" data-testid="bestsellers">
      <div className="px-4 sm:px-8">{head}</div>
      <div ref={row} data-testid="bestsellers-row"
        className="no-scrollbar flex gap-4 sm:gap-6 overflow-x-auto snap-x snap-mandatory scroll-px-4 sm:scroll-px-8 px-4 sm:px-8 pb-2">
        {items.map((p, i) => (
          <div key={p.id} className="snap-start shrink-0 w-[62%] sm:w-[40%] lg:w-[calc(25%-18px)]"><ProductCard p={p} index={i} /></div>
        ))}
      </div>
      {canSlide && <div className="px-4 sm:px-8 mt-6 flex justify-end gap-3">
        <button data-testid="bestsellers-prev" aria-label="Previous bestsellers" onClick={() => slide(-1)} className={arrowCls}><ChevronLeft className="w-5 h-5" /></button>
        <button data-testid="bestsellers-next" aria-label="More bestsellers" onClick={() => slide(1)} className={arrowCls}><ChevronRight className="w-5 h-5" /></button>
      </div>}
    </section>
  );
};

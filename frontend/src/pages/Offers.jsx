import { useEffect, useState } from "react";
import axios from "axios";
import { OfferCard } from "@/components/OfferCard";
import { ProductCard } from "@/components/ProductCard";
import { API } from "@/lib/api";

export default function Offers() {
  const [offers, setOffers] = useState([]);
  const [sale, setSale] = useState([]);
  useEffect(() => {
    axios.get(`${API}/offers`).then((r) => setOffers(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    axios.get(`${API}/products?on_sale=true&sort=popular`).then((r) => setSale(Array.isArray(r.data) ? r.data : [])).catch(() => {});
  }, []);
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-10 sm:pt-16" data-testid="offers-page">
      <p className="eyebrow mb-3">Offers</p>
      <h1 className="font-display text-5xl sm:text-6xl text-[#244235]">Current offers</h1>
      <p className="mt-4 text-[#5A524C] max-w-lg">Limited-time savings on perfumes we love. Offers end automatically on their end date.</p>
      {offers.length > 0 ? (
        <div className="grid gap-5 lg:gap-6 md:grid-cols-2 mt-12">
          {offers.map((o, i) => <OfferCard key={o.id} o={o} wide={i === 0} />)}
        </div>
      ) : (
        <p className="mt-12 text-[#6E645E]" data-testid="offers-empty">No offers right now — check back soon.</p>
      )}
      <section id="sale" className="mt-24 scroll-mt-28" data-testid="sale-grid">
        <h2 className="font-display text-4xl text-[#244235] mb-10">On sale now</h2>
        {sale.length ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-10 sm:gap-x-6">
            {sale.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}
          </div>
        ) : (
          <p className="text-[#6E645E]">No perfumes are on sale right now.</p>
        )}
      </section>
    </div>
  );
}

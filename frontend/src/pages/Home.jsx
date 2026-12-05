import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { Hero } from "@/components/home/Hero";
import { Collections } from "@/components/home/Collections";
import { Marquee } from "@/components/home/Marquee";
import { Story } from "@/components/home/Story";
import { OfferCard } from "@/components/OfferCard";
import { ProductCard } from "@/components/ProductCard";
import { API } from "@/lib/api";

const SectionHead = ({ eyebrow, title, to, link }) => (
  <div className="flex items-end justify-between gap-6 mb-10">
    <div>
      <p className="eyebrow mb-3">{eyebrow}</p>
      <h2 className="font-display text-4xl sm:text-5xl text-[#012967]">{title}</h2>
    </div>
    {to && <Link to={to} className="text-sm text-[#012967] underline underline-offset-4 decoration-[#6F7F96]/50 whitespace-nowrap">{link}</Link>}
  </div>
);

export default function Home() {
  const [offers, setOffers] = useState([]);
  const [best, setBest] = useState([]);
  const [fresh, setFresh] = useState([]);
  useEffect(() => {
    axios.get(`${API}/products?sort=newest&limit=8`).then((r) => setFresh(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    axios.get(`${API}/offers?home=true`).then((r) => setOffers(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    axios.get(`${API}/products?sort=popular&limit=4`).then((r) => setBest(Array.isArray(r.data) ? r.data : [])).catch(() => {});
  }, []);
  return (
    <>
      <Hero />
      <Collections />
      {fresh.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-8 py-16 sm:py-20" data-testid="new-arrivals">
          <SectionHead eyebrow="Just in" title="New arrivals" to="/shop?sort=newest" link="Shop new arrivals" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-10 sm:gap-x-6">
            {fresh.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}
          </div>
        </section>
      )}
      {offers.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-8 py-16 sm:py-20" data-testid="home-offers">
          <SectionHead eyebrow="Offers" title="Now on offer" to="/offers" link="All offers" />
          <div className="grid gap-5 lg:gap-6 md:grid-cols-2 lg:grid-cols-3">
            {offers.slice(0, 3).map((o) => <OfferCard key={o.id} o={o} />)}
          </div>
        </section>
      )}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-16 sm:py-20" data-testid="bestsellers">
        <SectionHead eyebrow="Most loved" title="Bestsellers" to="/shop?sort=popular" link="Shop bestsellers" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-10 sm:gap-x-6">
          {best.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}
        </div>
      </section>
      <Marquee />
      <Story />
    </>
  );
}

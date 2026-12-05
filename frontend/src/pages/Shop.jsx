import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { SlidersHorizontal, X } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ProductCard } from "@/components/ProductCard";
import { API, CATEGORIES, FAMILIES, inr } from "@/lib/api";

const MAX = 6000;

const Chip = ({ active, onClick, children, testid }) => (
  <button data-testid={testid} onClick={onClick}
    className={`rounded-full px-4 py-2 text-sm border transition-colors capitalize ${active ? "bg-[#244235] text-white border-[#244235]" : "bg-white border-[#E8E0D6] text-[#2C2825] hover:border-[#244235]"}`}>
    {children}
  </button>
);

const Filters = ({ params, toggle, setParam, price, setPrice }) => {
  const cats = (params.get("category") || "").split(",").filter(Boolean);
  const fams = (params.get("family") || "").split(",").filter(Boolean);
  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow mb-3">Category</p>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => <Chip key={c.value} testid={`filter-category-${c.value}`} active={cats.includes(c.value)} onClick={() => toggle("category", c.value)}>{c.label}</Chip>)}
        </div>
      </div>
      <div>
        <p className="eyebrow mb-3">Fragrance family</p>
        <div className="flex flex-wrap gap-2">
          {FAMILIES.map((f) => <Chip key={f} testid={`filter-family-${f}`} active={fams.includes(f)} onClick={() => toggle("family", f)}>{f}</Chip>)}
        </div>
      </div>
      <div>
        <p className="eyebrow mb-4">Price (from)</p>
        <Slider data-testid="filter-price-slider" min={0} max={MAX} step={100} value={price} onValueChange={setPrice} />
        <div className="flex justify-between text-sm text-[#6E645E] mt-3"><span>{inr(price[0])}</span><span>{inr(price[1])}{price[1] >= MAX ? "+" : ""}</span></div>
      </div>
      <div>
        <Chip testid="filter-on-sale" active={params.get("sale") === "1"} onClick={() => setParam("sale", params.get("sale") === "1" ? "" : "1")}>On sale only</Chip>
      </div>
    </div>
  );
};

export default function Shop() {
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [price, setPrice] = useState([0, MAX]);
  const [mobile, setMobile] = useState(false);
  const sort = params.get("sort") || "newest";

  const setParam = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };
  const toggle = (k, v) => {
    const cur = (params.get(k) || "").split(",").filter(Boolean);
    setParam(k, (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]).join(","));
  };

  const query = useMemo(() => {
    const q = new URLSearchParams();
    ["category", "family", "q"].forEach((k) => params.get(k) && q.set(k, params.get(k)));
    if (params.get("sale") === "1") q.set("on_sale", "true");
    q.set("sort", sort);
    if (price[0] > 0) q.set("min_price", price[0]);
    if (price[1] < MAX) q.set("max_price", price[1]);
    return q.toString();
  }, [params, sort, price]);

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => {
      axios.get(`${API}/products?${query}`).then((r) => setItems(Array.isArray(r.data) ? r.data : [])).catch(() => setItems([])).finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  const cat = params.get("category");
  const title = cat && !cat.includes(",") ? CATEGORIES.find((c) => c.value === cat)?.label : "All perfumes";
  const filterProps = { params, toggle, setParam, price, setPrice };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-10 sm:pt-16" data-testid="shop-page">
      <p className="eyebrow mb-3">Shop</p>
      <h1 className="font-display text-5xl sm:text-6xl text-[#244235]">{title || "All perfumes"}</h1>
      {params.get("q") && (
        <p className="mt-4 text-sm text-[#6E645E] flex items-center gap-2" data-testid="search-summary">
          Results for “{params.get("q")}” <button onClick={() => setParam("q", "")} aria-label="Clear search"><X className="w-4 h-4" /></button>
        </p>
      )}
      <div className="mt-10 flex items-center justify-between gap-3 border-y border-[#E8E0D6] py-4">
        <button data-testid="mobile-filters-btn" onClick={() => setMobile(true)} className="lg:hidden inline-flex items-center gap-2 text-sm rounded-full border border-[#E8E0D6] px-4 py-2 bg-white">
          <SlidersHorizontal className="w-4 h-4" /> Filters
        </button>
        <p className="hidden lg:block text-sm text-[#6E645E]" data-testid="results-count">{items.length} perfumes</p>
        <Select value={sort} onValueChange={(v) => setParam("sort", v)}>
          <SelectTrigger data-testid="sort-select" className="w-[190px] rounded-full bg-white"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest</SelectItem>
            <SelectItem value="popular">Most popular</SelectItem>
            <SelectItem value="price_asc">Price: low to high</SelectItem>
            <SelectItem value="price_desc">Price: high to low</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid lg:grid-cols-12 gap-10 mt-10">
        <aside className="hidden lg:block lg:col-span-3"><div className="sticky top-28"><Filters {...filterProps} /></div></aside>
        <div className="lg:col-span-9">
          {!loading && !items.length ? (
            <div className="text-center py-24" data-testid="shop-empty">
              <p className="font-display text-3xl text-[#244235]">No perfumes match</p>
              <p className="text-sm text-[#6E645E] mt-2">Try removing a filter or searching another note.</p>
            </div>
          ) : (
            <div className={`grid grid-cols-2 xl:grid-cols-3 gap-x-4 gap-y-10 sm:gap-x-6 transition-opacity ${loading ? "opacity-50" : ""}`} data-testid="product-grid">
              {items.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}
            </div>
          )}
        </div>
      </div>
      <Sheet open={mobile} onOpenChange={setMobile}>
        <SheetContent side="bottom" className="bg-[#FAF8F5] rounded-t-[28px] max-h-[85vh] overflow-y-auto" data-lenis-prevent>
          <SheetTitle className="font-display text-3xl font-normal text-[#244235] mb-6">Filters</SheetTitle>
          <Filters {...filterProps} />
          <button data-testid="mobile-filters-apply" onClick={() => setMobile(false)} className="mt-8 w-full rounded-full bg-[#244235] text-white py-3.5 text-sm">Show {items.length} perfumes</button>
        </SheetContent>
      </Sheet>
    </div>
  );
}

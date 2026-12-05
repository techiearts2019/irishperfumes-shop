import { useState } from "react";
import { Plus, Pencil, EyeOff, Star } from "lucide-react";
import { useAdmin, PageHead, Card, Btn } from "@/admin/ui";
import { StockCell } from "@/admin/StockCell";
import { ProductForm } from "@/admin/ProductForm";
import { imgSrc, inr } from "@/lib/api";

export default function Products() {
  const { data, reload, call } = useAdmin("/admin/products");
  const [editing, setEditing] = useState(null);
  const items = Array.isArray(data) ? data : [];
  return (
    <div data-testid="admin-products">
      <PageHead title="Products" sub={`${items.length} perfumes · change a stock number, then press Enter or tap away to save`}>
        <Btn data-testid="add-product-btn" onClick={() => setEditing({})}><Plus className="w-4 h-4" /> Add perfume</Btn>
      </PageHead>
      <Card className="divide-y divide-[#F0EAE2]">
        {items.map((p) => (
          <div key={p.id} className="flex items-center gap-4 p-4" data-testid={`admin-product-${p.slug}`}>
            <img src={imgSrc(p.images?.[0])} alt="" className="w-12 h-14 rounded-lg object-cover bg-[#F5EFE6]" />
            <div className="flex-1 min-w-0">
              <p className="font-medium flex items-center gap-2 truncate">{p.name}{p.featured && <Star className="w-3.5 h-3.5 text-[#C29B38] fill-[#C29B38]" />}{p.bestseller && <span data-testid={`admin-bestseller-${p.slug}`} className="text-[10px] uppercase tracking-wider bg-[#DCE3EC] text-[#012967] rounded-full px-2 py-0.5 whitespace-nowrap">Bestseller{p.bestseller_pick ? " · picked" : " · auto"}</span>}{p.hidden && <span className="text-[10px] uppercase tracking-wider bg-[#EDEAE7] rounded-full px-2 py-0.5 inline-flex items-center gap-1"><EyeOff className="w-3 h-3" />Hidden</span>}</p>
              <p className="text-xs text-[#6E645E] capitalize">{p.category} · {p.family}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-2 mt-2" data-testid={`stock-editor-${p.slug}`}>
                {p.sizes.map((s) => <StockCell key={s.ml} p={p} s={s} call={call} onSaved={reload} />)}
              </div>
            </div>
            <div className="text-right text-sm hidden sm:block">
              <p>{inr(p.min_final)}</p>
              {p.max_off > 0 && <p className="text-xs text-[#012967]">{p.max_off}% off</p>}
            </div>
            <Btn variant="ghost" className="!px-3" data-testid={`edit-product-${p.slug}`} onClick={() => setEditing(p)}><Pencil className="w-4 h-4" /></Btn>
          </div>
        ))}
      </Card>
      {editing && <ProductForm product={editing} call={call} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

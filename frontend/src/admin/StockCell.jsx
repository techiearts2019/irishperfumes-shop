import { useEffect, useState } from "react";
import { toast } from "sonner";
import { errMsg } from "@/lib/api";

export const StockCell = ({ p, s, call, onSaved }) => {
  const [val, setVal] = useState(String(s.stock));
  const [busy, setBusy] = useState(false);
  useEffect(() => { setVal(String(s.stock)); }, [s.stock]);
  const save = async () => {
    if (val === "" || Number(val) === s.stock) return setVal(String(s.stock));
    setBusy(true);
    try {
      await call("put", `/admin/products/${p.id}/stock`, { ml: s.ml, stock: Number(val) });
      toast.success(`${p.name} ${s.ml} ml now has ${Number(val)} in stock`);
      onSaved();
    } catch (err) {
      toast.error(errMsg(err));
      setVal(String(s.stock));
    } finally { setBusy(false); }
  };
  const tone = s.stock <= 0 ? "border-[#B3261E] text-[#B3261E]" : s.stock <= 5 ? "border-[#D9A441] text-[#8A4B00]" : "border-[#E8E0D6]";
  return (
    <label className="inline-flex items-center gap-1.5 text-xs text-[#6E645E]">
      {s.ml} ml
      <input data-testid={`stock-input-${p.slug}-${s.ml}`} aria-label={`Stock for ${p.name} ${s.ml} ml`} inputMode="numeric" disabled={busy}
        value={val} onChange={(e) => setVal(e.target.value.replace(/\D/g, "").slice(0, 5))}
        onBlur={save} onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); if (e.key === "Escape") setVal(String(s.stock)); }}
        className={`w-16 rounded-full border bg-white px-2.5 py-1 text-sm text-center font-medium outline-none transition-colors focus:border-[#012967] disabled:opacity-50 ${tone}`} />
    </label>
  );
};

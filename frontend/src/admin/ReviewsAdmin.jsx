import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { useAdmin, PageHead, Card } from "@/admin/ui";
import { Stars } from "@/components/Stars";
import { errMsg, fmtDate } from "@/lib/api";

export default function ReviewsAdmin() {
  const { data, reload, call } = useAdmin("/admin/reviews");
  const items = Array.isArray(data) ? data : [];
  const setHidden = async (r, hidden) => {
    try { await call("patch", `/admin/reviews/${r.id}`, { hidden }); toast.success(hidden ? "Review hidden" : "Review visible"); reload(); }
    catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div data-testid="admin-reviews">
      <PageHead title="Reviews" sub="Only shoppers with a paid order can review. Hide anything inappropriate." />
      <Card className="divide-y divide-[#F0EAE2]">
        {!items.length && <p className="p-6 text-sm text-[#6E645E]">No reviews yet.</p>}
        {items.map((r) => (
          <div key={r.id} className="flex flex-wrap items-start gap-4 p-4" data-testid={`admin-review-${r.id}`}>
            <div className="flex-1 min-w-[220px]">
              <div className="flex items-center gap-3"><Stars value={r.rating} /><span className="text-sm font-medium">{r.product_name}</span></div>
              {r.text && <p className="text-sm mt-2">{r.text}</p>}
              <p className="text-xs text-[#6E645E] mt-1">{r.name} · {fmtDate(r.created_at)}</p>
            </div>
            <label className="flex items-center gap-2 text-sm"><Switch data-testid={`review-visible-${r.id}`} checked={!r.hidden} onCheckedChange={(v) => setHidden(r, !v)} /> Visible</label>
          </div>
        ))}
      </Card>
    </div>
  );
}

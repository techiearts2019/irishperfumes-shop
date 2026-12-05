import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@clerk/react";
import { ChevronRight } from "lucide-react";
import { StatusPill } from "@/components/StatusPill";
import { authed, fmtDate, imgSrc, inr } from "@/lib/api";

export default function Orders() {
  const { getToken } = useAuth();
  const [orders, setOrders] = useState(null);
  useEffect(() => {
    authed(getToken, "get", "/orders").then((r) => setOrders(Array.isArray(r.data) ? r.data : [])).catch(() => setOrders([]));
  }, [getToken]);
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 pt-10 sm:pt-16" data-testid="orders-page">
      <h1 className="font-display text-5xl text-[#244235]">My orders</h1>
      {orders === null ? <p className="mt-10 text-[#6E645E]">Loading…</p> : !orders.length ? (
        <div className="mt-10" data-testid="orders-empty">
          <p className="text-[#6E645E]">You haven't placed any orders yet.</p>
          <Link to="/shop" className="inline-block mt-6 rounded-full bg-[#244235] text-white px-6 py-3 text-sm">Start shopping</Link>
        </div>
      ) : (
        <div className="mt-10 space-y-4">
          {orders.map((o) => (
            <Link key={o.id} to={`/orders/${o.id}`} data-testid={`order-row-${o.order_number}`}
              className="flex items-center gap-4 rounded-[24px] bg-white border border-[#E8E0D6] p-4 sm:p-5 hover:border-[#244235] transition-colors">
              <img src={imgSrc(o.items?.[0]?.image)} alt="" className="w-14 h-16 rounded-xl object-cover hidden sm:block" />
              <div className="flex-1 min-w-0">
                <p className="font-medium">{o.order_number}</p>
                <p className="text-xs text-[#6E645E] mt-0.5">{fmtDate(o.created_at)} · {o.items?.length || 0} item(s)</p>
              </div>
              <div className="text-right space-y-1">
                <p className="text-sm font-medium">{inr(o.total)}</p>
                <StatusPill status={o.status} />
              </div>
              <ChevronRight className="w-4 h-4 text-[#6E645E]" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

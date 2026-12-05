import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@clerk/react";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { authed, errMsg } from "@/lib/api";

export const StockAlertButton = ({ product, ml }) => {
  const { isSignedIn, getToken } = useAuth();
  const navigate = useNavigate();
  const [alerts, setAlerts] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isSignedIn) { setAlerts([]); return; }
    authed(getToken, "get", "/me/stock-alerts").then((r) => setAlerts(Array.isArray(r.data) ? r.data : [])).catch(() => {});
  }, [isSignedIn, getToken]);

  const on = alerts.some((a) => a.product_id === product.id && a.ml === ml);
  const toggle = async () => {
    if (!isSignedIn) {
      toast("Sign in to get an email when it's back", { action: { label: "Sign in", onClick: () => navigate(`/sign-in?next=/product/${product.slug}`) } });
      return;
    }
    setBusy(true);
    try {
      if (on) {
        await authed(getToken, "delete", `/me/stock-alerts/${product.id}/${ml}`);
        setAlerts((cur) => cur.filter((a) => !(a.product_id === product.id && a.ml === ml)));
        toast("Alert removed");
      } else {
        await authed(getToken, "put", "/me/stock-alerts", { product_id: product.id, ml });
        setAlerts((cur) => [...cur, { product_id: product.id, ml }]);
        toast.success(`We'll email you when ${product.name} ${ml} ml is back`);
      }
    } catch (e) { toast.error(errMsg(e)); }
    setBusy(false);
  };

  return (
    <button data-testid="stock-alert-btn" aria-pressed={on} disabled={busy} onClick={toggle}
      className={`mt-4 w-full rounded-full border py-3.5 text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${on ? "border-[#B86B77] bg-[#F2DDD9]/50 text-[#7A3B46]" : "border-[#E8E0D6] bg-white text-[#012967] hover:border-[#B86B77]"}`}>
      <Heart className="w-4 h-4" color="#B86B77" fill={on ? "#B86B77" : "transparent"} />
      {on ? `You'll get an email when ${ml} ml is back` : `Email me when ${ml} ml is back`}
    </button>
  );
};

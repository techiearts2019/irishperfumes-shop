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
      className={`mt-4 w-full rounded-full border py-3.5 text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${on ? "border-[#6F7F96] bg-[#E3E8EF]/50 text-[#012967]" : "border-[#E8E0D6] bg-white text-[#012967] hover:border-[#6F7F96]"}`}>
      <Heart className="w-4 h-4" color="#6F7F96" fill={on ? "#6F7F96" : "transparent"} />
      {on ? `You'll get an email when ${ml} ml is back` : `Email me when ${ml} ml is back`}
    </button>
  );
};

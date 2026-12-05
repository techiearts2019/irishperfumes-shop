import axios from "axios";

export const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

export const imgSrc = (u) => (u && u.startsWith("/api/") ? `${BACKEND_URL}${u}` : u || "/images/hero.jpg");
export const inr = (v) => `₹${Math.round(Number(v) || 0).toLocaleString("en-IN")}`;
export const errMsg = (e, fallback = "Something went wrong. Please try again.") => {
  const d = e?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => x?.msg).filter(Boolean).join(", ") || fallback;
  return fallback;
};
export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");
export const fmtDay = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { dateStyle: "medium" }) : "");

export const CATEGORIES = [
  { value: "men", label: "Men" },
  { value: "women", label: "Women" },
  { value: "unisex", label: "Unisex" },
];
export const FAMILIES = ["floral", "woody", "citrus", "oriental", "fresh"];
export const ORDER_STATUS = {
  pending_payment: "Awaiting payment",
  payment_failed: "Payment failed",
  paid: "Paid",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};
export const PAY_STATUS = { paid: "Paid", failed: "Failed", pending: "Pending", created: "Pending" };

export const offerLink = (o) =>
  ({ sale: "/offers#sale", category: `/shop?category=${o.link_value}`, product: `/product/${o.link_value}` })[o.link_type] || "/shop";

export const authed = async (getToken, method, url, data, opts = {}) => {
  const token = await getToken();
  return axios({ method, url: `${API}${url}`, data, headers: { Authorization: `Bearer ${token}` }, ...opts });
};

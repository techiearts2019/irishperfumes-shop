import { useEffect, useState } from "react";
import { Link, NavLink, Route, Routes } from "react-router-dom";
import { useAuth, UserButton } from "@clerk/react";
import { LayoutDashboard, Package, Percent, Ticket, Megaphone, ShoppingCart, CreditCard, Users, ArrowLeft, Star } from "lucide-react";
import { Logo } from "@/components/Logo";
import { authed } from "@/lib/api";
import Dashboard from "@/admin/Dashboard";
import Products from "@/admin/Products";
import Discounts from "@/admin/Discounts";
import Coupons from "@/admin/Coupons";
import OffersAdmin from "@/admin/OffersAdmin";
import OrdersAdmin from "@/admin/OrdersAdmin";
import Transactions from "@/admin/Transactions";
import UsersAdmin from "@/admin/UsersAdmin";
import ReviewsAdmin from "@/admin/ReviewsAdmin";

const NAV = [
  ["", "Dashboard", LayoutDashboard], ["products", "Products", Package], ["discounts", "Discounts", Percent],
  ["coupons", "Coupons", Ticket], ["offers", "Offers", Megaphone], ["orders", "Orders", ShoppingCart],
  ["transactions", "Transactions", CreditCard], ["reviews", "Reviews", Star], ["users", "Users", Users],
];

export default function AdminApp() {
  const { getToken } = useAuth();
  const [role, setRole] = useState(null);
  useEffect(() => {
    authed(getToken, "get", "/me").then((r) => setRole(r.data?.role || "member")).catch(() => setRole("member"));
  }, [getToken]);

  if (role === null) return <div className="p-10 text-[#6E645E]">Loading…</div>;
  if (role !== "admin") {
    return (
      <div className="min-h-screen grid place-items-center bg-[#FAF8F5] px-4 text-center" data-testid="admin-denied">
        <div><p className="font-display text-4xl text-[#244235]">Admins only</p><p className="text-sm text-[#6E645E] mt-2">This area is for the store admin.</p><Link to="/" className="underline mt-6 inline-block">Back to store</Link></div>
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-[#FAF8F5] lg:flex" data-testid="admin-panel">
      <aside className="lg:w-60 lg:min-h-screen bg-white border-b lg:border-b-0 lg:border-r border-[#E8E0D6] lg:sticky lg:top-0 lg:h-screen">
        <div className="flex items-center justify-between px-5 h-16">
          <Link to="/admin" className="flex items-center gap-2"><Logo className="h-8" /><span className="text-[10px] uppercase tracking-widest bg-[#E8EFEA] text-[#244235] rounded-full px-2 py-0.5">Admin</span></Link>
          <div className="lg:hidden"><UserButton /></div>
        </div>
        <nav className="flex lg:flex-col gap-1 px-3 pb-3 overflow-x-auto">
          {NAV.map(([to, label, Icon]) => (
            <NavLink key={label} end={to === ""} to={`/admin/${to}`} data-testid={`admin-nav-${label.toLowerCase()}`}
              className={({ isActive }) => `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm whitespace-nowrap transition-colors ${isActive ? "bg-[#E8EFEA] text-[#244235] font-medium" : "text-[#5A524C] hover:bg-[#F5EFE6]"}`}>
              <Icon className="w-4 h-4" /> {label}
            </NavLink>
          ))}
          <Link to="/" className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm text-[#5A524C] hover:bg-[#F5EFE6] whitespace-nowrap lg:mt-4" data-testid="admin-back-to-store"><ArrowLeft className="w-4 h-4" /> Store</Link>
        </nav>
      </aside>
      <main className="flex-1 min-w-0 p-4 sm:p-8">
        <div className="hidden lg:flex justify-end mb-2"><UserButton /></div>
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="products" element={<Products />} />
          <Route path="discounts" element={<Discounts />} />
          <Route path="coupons" element={<Coupons />} />
          <Route path="offers" element={<OffersAdmin />} />
          <Route path="orders" element={<OrdersAdmin />} />
          <Route path="transactions" element={<Transactions />} />
          <Route path="reviews" element={<ReviewsAdmin />} />
          <Route path="users" element={<UsersAdmin />} />
        </Routes>
      </main>
    </div>
  );
}

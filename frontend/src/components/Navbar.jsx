import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { Show, UserButton, useAuth } from "@clerk/react";
import { Menu, Search, ShoppingBag, User, LayoutDashboard, Package, Heart } from "lucide-react";
import { useWishlist } from "@/context/WishlistContext";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Logo } from "@/components/Logo";
import { useCart } from "@/context/CartContext";
import { authed } from "@/lib/api";

const LINKS = [
  { to: "/", label: "Home" },
  { to: "/shop?category=women", label: "Women" },
  { to: "/shop?category=men", label: "Men" },
  { to: "/shop?category=unisex", label: "Unisex" },
  { to: "/offers", label: "Offers" },
  { to: "/shop", label: "Shop all" },
];

const useIsAdmin = () => {
  const { isSignedIn, getToken } = useAuth();
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    if (!isSignedIn) {
      setAdmin(false);
      return;
    }
    authed(getToken, "get", "/me").then((r) => setAdmin(r.data?.role === "admin")).catch(() => setAdmin(false));
  }, [isSignedIn, getToken]);
  return admin;
};

const SearchBox = ({ onDone, testid }) => {
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  const submit = (e) => {
    e.preventDefault();
    navigate(`/shop?q=${encodeURIComponent(q.trim())}`);
    onDone?.();
  };
  return (
    <form onSubmit={submit} className="relative w-full">
      <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E645E]" />
      <input data-testid={testid} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search perfume or note…"
        className="w-full rounded-full bg-white/80 border border-[#E8E0D6] pl-10 pr-4 py-2.5 text-sm outline-none focus:border-[#012967] transition-colors" />
    </form>
  );
};

export const Navbar = () => {
  const { count, setOpen } = useCart();
  const { count: saved } = useWishlist();
  const [menu, setMenu] = useState(false);
  const isAdmin = useIsAdmin();
  return (
    <header className="sticky top-0 z-40 backdrop-blur-xl bg-[#FAF8F5]/85 border-b border-[#2C2825]/[0.06]">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 sm:h-20 flex items-center gap-4">
        <button data-testid="mobile-menu-btn" className="lg:hidden p-2 -ml-2" onClick={() => setMenu(true)} aria-label="Menu">
          <Menu className="w-5 h-5 text-[#012967]" />
        </button>
        <Link to="/" data-testid="nav-logo"><Logo /></Link>
        <nav className="hidden lg:flex items-center gap-7 ml-10">
          {LINKS.map((l) => (
            <NavLink key={l.label} to={l.to} data-testid={`nav-${l.label.toLowerCase().replace(" ", "-")}`}
              className="text-sm text-[#2C2825] hover:text-[#6F7F96] transition-colors">{l.label}</NavLink>
          ))}
        </nav>
        <div className="hidden md:block flex-1 max-w-xs ml-auto"><SearchBox testid="nav-search-input" /></div>
        <div className="flex items-center gap-1 sm:gap-2 ml-auto md:ml-2">
          {isAdmin && (
            <Link to="/admin" data-testid="nav-admin-link" className="hidden sm:flex items-center gap-1.5 text-xs uppercase tracking-widest px-3 py-2 rounded-full bg-[#E6ECF7] text-[#012967] hover:bg-[#D6E0F2] transition-colors">
              <LayoutDashboard className="w-3.5 h-3.5" /> Admin
            </Link>
          )}
          <Link to="/wishlist" data-testid="nav-wishlist-link" className="relative p-2" aria-label="Wishlist">
            <Heart className="w-5 h-5 text-[#012967]" />
            {saved > 0 && <span data-testid="wishlist-count" className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#012967] text-white text-[10px] grid place-items-center">{saved}</span>}
          </Link>
          <Show when="signed-in">
            <Link to="/orders" data-testid="nav-orders-link" className="p-2 hidden sm:block" aria-label="My orders"><Package className="w-5 h-5 text-[#012967]" /></Link>
            <UserButton />
          </Show>
          <Show when="signed-out">
            <Link to="/sign-in" data-testid="nav-signin-link" className="p-2" aria-label="Sign in"><User className="w-5 h-5 text-[#012967]" /></Link>
          </Show>
          <button data-testid="nav-cart-btn" onClick={() => setOpen(true)} className="relative p-2" aria-label="Open bag">
            <ShoppingBag className="w-5 h-5 text-[#012967]" />
            {count > 0 && (
              <span data-testid="cart-count" className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#6F7F96] text-white text-[10px] grid place-items-center">{count}</span>
            )}
          </button>
        </div>
      </div>
      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent side="left" className="bg-[#FAF8F5] w-[300px]" data-testid="mobile-menu">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <div className="mt-6 mb-8"><Logo /></div>
          <SearchBox testid="mobile-search-input" onDone={() => setMenu(false)} />
          <nav className="mt-8 flex flex-col gap-5">
            {LINKS.map((l) => (
              <Link key={l.label} to={l.to} onClick={() => setMenu(false)} className="font-display text-2xl text-[#012967]">{l.label}</Link>
            ))}
            <Show when="signed-in">
              <Link to="/wishlist" onClick={() => setMenu(false)} className="font-display text-2xl text-[#012967]">Wishlist</Link>
              <Link to="/orders" onClick={() => setMenu(false)} className="font-display text-2xl text-[#012967]">My orders</Link>
            </Show>
            {isAdmin && <Link to="/admin" onClick={() => setMenu(false)} className="font-display text-2xl text-[#6F7F96]">Admin panel</Link>}
          </nav>
        </SheetContent>
      </Sheet>
    </header>
  );
};

import { Link } from "react-router-dom";
import { Logo } from "@/components/Logo";

export const Footer = () => (
  <footer className="bg-[#F5EFE6] border-t border-[#2C2825]/[0.06] mt-24" data-testid="site-footer">
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-16 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
      <div className="space-y-4">
        <Logo />
        <p className="text-sm text-[#6E645E] leading-relaxed max-w-xs">Perfumes for men, women and everyone in between — composed softly, worn boldly.</p>
      </div>
      <div>
        <p className="eyebrow mb-4">Shop</p>
        <ul className="space-y-2.5 text-sm">
          <li><Link to="/shop?category=women" className="hover:text-[#B86B77]">Women</Link></li>
          <li><Link to="/shop?category=men" className="hover:text-[#B86B77]">Men</Link></li>
          <li><Link to="/shop?category=unisex" className="hover:text-[#B86B77]">Unisex</Link></li>
          <li><Link to="/offers" className="hover:text-[#B86B77]">Offers</Link></li>
        </ul>
      </div>
      <div>
        <p className="eyebrow mb-4">Help</p>
        <ul className="space-y-2.5 text-sm">
          <li><Link to="/orders" className="hover:text-[#B86B77]">My orders</Link></li>
          <li><a href="mailto:info@irishperfumes.com" className="hover:text-[#B86B77]">info@irishperfumes.com</a></li>
        </ul>
      </div>
      <div>
        <p className="eyebrow mb-4">Payments</p>
        <p className="text-sm text-[#6E645E] leading-relaxed">Secure checkout with Razorpay — cards, UPI, net banking and wallets. Prices include taxes. Shipping across India.</p>
      </div>
    </div>
    <div className="border-t border-[#2C2825]/[0.06] py-6 text-center text-xs text-[#6E645E]">© {new Date().getFullYear()} Irish Perfumes. All rights reserved.</div>
  </footer>
);

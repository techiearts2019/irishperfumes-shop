import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { Show } from "@clerk/react";
import { Toaster } from "@/components/ui/sonner";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import { CartProvider } from "@/context/CartContext";
import { WishlistProvider } from "@/context/WishlistContext";
import Wishlist from "@/pages/Wishlist";
import { AnnouncementBar } from "@/components/AnnouncementBar";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CartDrawer } from "@/components/CartDrawer";
import { SmoothScroll } from "@/components/SmoothScroll";
import Home from "@/pages/Home";
import Shop from "@/pages/Shop";
import Product from "@/pages/Product";
import Offers from "@/pages/Offers";
import Checkout from "@/pages/Checkout";
import Orders from "@/pages/Orders";
import OrderDetail from "@/pages/OrderDetail";
import { SignInPage, SignUpPage } from "@/pages/AuthPages";
import AdminApp from "@/admin/AdminApp";

const StoreLayout = () => (
  <>
    <SmoothScroll />
    <AnnouncementBar />
    <Navbar />
    <main className="min-h-[60vh]"><Outlet /></main>
    <Footer />
    <CartDrawer />
  </>
);

const Private = ({ children, next }) => (
  <>
    <Show when="signed-in">{children}</Show>
    <Show when="signed-out"><Navigate to={`/sign-in${next ? `?next=${next}` : ""}`} replace /></Show>
  </>
);

function App() {
  return (
    <BrowserRouter>
      <ClerkAuthProvider>
        <CartProvider>
          <WishlistProvider>
          <Routes>
            <Route element={<StoreLayout />}>
              <Route path="/" element={<Home />} />
              <Route path="/shop" element={<Shop />} />
              <Route path="/product/:slug" element={<Product />} />
              <Route path="/offers" element={<Offers />} />
              <Route path="/checkout" element={<Private next="/checkout"><Checkout /></Private>} />
              <Route path="/wishlist" element={<Private next="/wishlist"><Wishlist /></Private>} />
              <Route path="/orders" element={<Private><Orders /></Private>} />
              <Route path="/orders/:id" element={<Private><OrderDetail /></Private>} />
              <Route path="/sign-in/*" element={<SignInPage />} />
              <Route path="/sign-up/*" element={<SignUpPage />} />
              <Route path="*" element={<div className="py-32 text-center font-display text-4xl text-[#244235]">Page not found</div>} />
            </Route>
            <Route path="/admin/*" element={<Private><AdminApp /></Private>} />
          </Routes>
          <Toaster position="top-center" richColors />
          </WishlistProvider>
        </CartProvider>
      </ClerkAuthProvider>
    </BrowserRouter>
  );
}

export default App;

# Irish Perfumes — Online Fragrance Boutique

An e-commerce store where shoppers browse perfumes for men, women and unisex use, add them to a cart and pay through Razorpay.
An admin panel lets the store owner manage products, photos, stock and orders.

## Who it's for
- **Shoppers**: people buying perfume for themselves or as gifts, mostly on their phones.
- **Store admin**: info@irishperfumes.com manages the catalogue and fulfils orders.

## Core features and experience
**Storefront (anyone can browse)**
- Home page with a large animated hero, featured collections (Men, Women, Unisex), an Offers section, bestsellers, a slow scrolling brand marquee, and a short brand story.
- A thin announcement bar at the top of every page showing the current headline offer (e.g. "Flat 10% off your first order — code WELCOME10").
- **Offers section and Offers page**: banner cards for active offers (e.g. a festive sale, a category discount, a coupon code), each with its end date and a "Shop now" link, plus a grid of all perfumes currently on sale.
- Sale prices on products: the original price is crossed out next to the discounted price with a "% off" badge, on cards and product pages.
- Shop page with filters for category (Men / Women / Unisex), fragrance family (floral, woody, citrus, oriental, fresh), price range, and sorting (newest, price, popularity).
- Search by perfume name or note.
- Product page: photo gallery, price, bottle sizes (e.g. 50 ml / 100 ml) with their own prices, fragrance notes (top, heart, base), description, stock status, and "You may also like".
- Cart that slides in from the side; it is kept in the browser for guests and moves to the account after sign-in.

**Account and checkout (sign-in required to buy)**
- Sign in with email + password or Google.
- Coupon code box in the cart and at checkout; the discount is checked and applied on the server, with a clear message if a code is invalid, expired or below its minimum order value.
- Checkout collects the shipping address and phone, shows the order summary (with savings shown), then opens the Razorpay payment window (cards, UPI, net banking, wallets).
- An order is marked paid only after the payment is verified on the server.
- Order confirmation page, plus a "My Orders" page with each order's status.
- **Payment details on each order** (shopper view): amount paid, discount and coupon applied, shipping fee, payment method (e.g. UPI, card ending 4242, net banking bank), Razorpay payment ID, date and time, and payment status (Paid, Failed, Pending). A failed or abandoned payment can be retried from the order.

**Admin panel (info@irishperfumes.com only)**
- Add, edit and hide products: name, category, fragrance family, notes, sizes with prices, stock, and a "featured" flag.
- Upload several photos per product from the admin panel.
- **Discounts**: set a sale price or a % off on any product, or a % off on a whole category (Men, Women, Unisex), with optional start and end dates.
- **Coupon codes**: create codes as % off or a flat ₹ amount, with an optional minimum order value, expiry date, total usage limit and one-use-per-shopper option; switch them on or off and see how often each was used.
- **Offers**: create offer banners (title, short text, image, link to a category, product or the sale grid, end date), choose which ones show on the home page, and set the announcement bar text.
- Orders list with payment status and any coupon used; update order status (Paid → Shipped → Delivered, or Cancelled).
- Simple dashboard: total sales, number of orders, low-stock products.
- **Transactions section**: a list of every payment attempt, successful, failed or pending, showing date and time, order number, shopper name and email, amount, payment method, Razorpay order ID and payment ID, and status, plus the failure reason for failed payments.
  - Filter by status, payment method and date range, and search by order number, payment ID or shopper email.
  - Summary tiles for the chosen period: total collected, successful payments, failed payments, and average order value.
  - Click a transaction to open its full payment details alongside the linked order.
  - Export the filtered list as a spreadsheet (CSV).

## User flow
1. A shopper lands on the home page, browses a collection or searches.
2. Opens a product, chooses a size and adds it to the cart.
3. Clicks Checkout and is asked to sign in or create an account.
4. Enters the shipping address and pays in the Razorpay window.
5. Sees the confirmation; the order appears in My Orders, and stock goes down.
6. The admin sees the new paid order, ships it and updates its status, which the shopper then sees.

## UI/UX feel
- **Soft and airy**: cream and warm ivory backgrounds, blush and soft rose accents, lots of white space, and an elegant serif for headings with a clean sans-serif for body text.
- An original Irish Perfumes logo (a simple perfume-bottle mark with a leaf/shamrock touch), also used as the browser icon.
- Hero: headline lines that reveal one by one on load, a spotlit perfume bottle with a light parallax/3D tilt that follows the cursor or scroll, and smooth momentum scrolling across the site.
- Product photos in soft-lit, clipped frames; bento-style grid for the collections, aligned evenly.
- Gentle scroll-in reveals and hover effects on cards and buttons; all content stays readable without animation.
- Designed for phones first, and fully laid out on desktop too.

## Implementation phases
**Phase 1 — MVP (built now)**
- Storefront: home, shop with filters and search, product pages, cart.
- Sign-in (email + password, Google); admin access for info@irishperfumes.com.
- Checkout with Razorpay in **test mode** using your test keys, with server-side payment verification.
- My Orders for shoppers, with full payment details per order and retry for failed payments.
- Admin Transactions section with filters, search, summary tiles, payment detail view and CSV export.
- Discounts and offers: sale prices, category discounts, coupon codes, Offers section and page, announcement bar — all managed from the admin panel.
- Admin panel: products with photo upload, stock, orders and status updates, simple dashboard.
- Starter catalogue of about 12 sample perfumes (clearly marked as sample content) for you to edit or replace.

**Phase 2**
- Order confirmation and shipping update emails to shoppers, and new-order alerts to the admin.
- Automatic offers such as "Buy 2, get 1 free" or free gift above a set order value.
- Wishlist and product reviews with star ratings.
- Switch Razorpay to live keys.

**Phase 3**
- Gift wrapping and gift messages, gift sets and bundles.
- Fragrance finder quiz that recommends perfumes.
- Refunds from the admin panel (shown in Transactions), invoices (GST), Razorpay settlement/payout reports, and shipping partner tracking.

## Assumptions
- Prices are in Indian Rupees (₹) and the store ships within India.
- Shipping is a flat fee, free above an order value set by the admin; taxes are shown as included in the price.
- Payment methods are whatever Razorpay offers on your account (cards, UPI, net banking, wallets).
- Each perfume can have multiple bottle sizes, each with its own price and stock.
- Guests can browse and fill a cart; signing in is required only to place an order.
- Only info@irishperfumes.com has admin access; more admins can be added later.
- Sample products, descriptions and photos are placeholders; no real prices, reviews or claims about the business are invented.
- No emails are sent in Phase 1.
- Payment details are recorded from Razorpay when the payment is verified; a Razorpay webhook also records late-confirmed and failed payments so the Transactions list stays complete. The webhook address will be shared for you to add in your Razorpay dashboard.
- Only the admin sees the Transactions section; shoppers see payment details only for their own orders. Full card numbers are never stored or shown, only the method and last 4 digits that Razorpay provides.
- One coupon code can be used per order. A coupon applies on top of sale prices unless the admin marks it "not valid on sale items".
- When a product has both its own discount and a category discount, the bigger discount applies.
- Expired offers and coupons stop showing and stop working automatically on their end date.
- Sample offers and a sample WELCOME10 coupon are included as editable placeholders.

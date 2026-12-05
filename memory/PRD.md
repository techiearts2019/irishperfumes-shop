# Irish Perfumes — PRD

## Original problem statement
"Build me an e-commerce platform for a Company named Irish Perfumes which deals in perfumes for men, women and unisex use razor pay payment gateway"
(Approved plan added: offers/discounts/coupons, announcement bar, admin panel with photo upload, orders, transactions section with filters + CSV, payment details per order, retry failed payments, admin = info@irishperfumes.com, INR, ships in India.)

## Architecture
- Frontend: React (CRA) + Tailwind + shadcn, framer-motion, Lenis smooth scroll, @clerk/react. Cormorant Garamond + Plus Jakarta Sans; cream palette with brand navy #012967 (from the uploaded logo, hover #001A45, tint #E6ECF7) and silver accents (#6F7F96 accent/italics/hover, #5C6B82 eyebrows, #E3E8EF/#DCE3EC tints); sale badges are navy on silver. Gold kept only for review stars. Logo served from the public asset URL in components/Logo.jsx. Home hero = rotating banner slider (banners collection; admin Offers & banners page: desktop image 2.4:1 required, optional phone image 4:5, link to offer/sale/category/product/shop, order, on/off, soft delete). Autoplays every 6s with crossfade, pauses on hover, arrows (desktop), dots, swipe. Phones: phone image if set; if some slides have phone images, slides without one are fitted over a blurred copy; if none do, centre-cropped 4:3. Seeded with the owner's uploaded banner; falls back to it if the API fails.
- Backend: FastAPI `server.py` (+ `clerk_auth.py`, `storage.py`, `seed.py`), MongoDB (uuid `id` fields, `_id` excluded).
- Auth: Emergent-managed Clerk; roles in `users` collection (admin/member); ADMIN_EMAIL=info@irishperfumes.com granted on verified first sign-in.
- Images: Emergent Object Storage via `/api/admin/upload`, served publicly by `/api/images/{path}`; sample images in `frontend/public/images`.
- Payments: Razorpay Orders API via httpx (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET). Signature verified server-side, payment fetched for method details; webhook `/api/razorpay/webhook` handles payment.captured/authorized, order.paid, payment.failed.
- Pricing: server-side `price_product` (bigger of product % / category %, or per-size sale price within sale dates); `build_quote` handles stock, coupons (percent/flat, min order, expiry, usage limit, once-per-user, not-on-sale), flat shipping with free threshold.

## User personas
- Shoppers (mostly mobile) buying perfume for themselves or as gifts.
- Store admin (info@irishperfumes.com) managing catalogue, offers and orders.

## Core requirements (static)
Storefront (home, shop filters/search/sort, product page with sizes + notes, offers page), cart drawer (guest localStorage → account on sign-in), sign-in to checkout, Razorpay payment with server verification, My Orders with payment details + retry, admin (dashboard, products + photos, discounts, coupons, offers + announcement, orders status, transactions with filters/summary/detail/CSV, users/roles).

## Implemented (2026-12-02)
- All Phase 1 features above built. 12 sample perfumes, 3 sample offers, WELCOME10 coupon (all editable placeholders).
- Verified: public APIs, quotes/coupons, category discount, admin CRUD, 401/403 guards, CSV export, UI screenshots (home/shop/product/cart desktop + 390px, admin).
- NOT yet verified: real Razorpay payment (waiting for user's test keys; checkout returns "Online payments are not set up yet" until then).

## Implemented (2026-12-05)
- Home: "New arrivals" section (8 newest products by created_at, after Collections, links to /shop?sort=newest); "Home" link added first in desktop and mobile nav.
- "New" badge (navy) on product cards for products created in the last 30 days (client-side from created_at), stacked with Sold out / % off badges.
- Banner schedule: optional start_date / end_date on banners (inclusive, YYYY-MM-DD); public /api/banners only returns banners inside their window; admin list shows "Starts …", "Live until …", "Ended" or "Always on".
- Offer countdown: offer cards (home + Offers page) show a live navy "Ends in 1d 06:18:45" timer during the final 48 hours (end = end_date 23:59:59 IST), ticking every second; "Ends <date>" before that, "Offer ended" after.
- Announcement countdown + rotation: settings.announcements = up to 10 messages [{text, end?}] edited in Admin → Offers → Announcement bar (legacy announcement/announcement_end auto-migrated into the list on first save). /api/store returns live ones; bar crossfades every 5s (pauses on hover), each message shows its own "Ends in …" chip in the final 48h and drops out once ended (23:59:59 IST).
- Clickable announcements (2026-12-05): each message has link_type (none/offer/category/product/sale/shop) + link_value; /api/store returns href (resolved via banner_href, ended offers fall back to /offers). Bar renders linked messages as router Links with an arrow. Test: /app/tests/test_announcement_links.py.
- Coupon copy chip (2026-12-05): /api/store adds `code` to each announcement when its text mentions an active, unexpired, not-used-up coupon (whole-word, case-insensitive). Bar renders it as a dashed "WELCOME10 · Copy" chip; tap copies to clipboard (textarea fallback), shows a tick + toast. Works alongside message links.
- Auto-apply code (2026-12-05): tapping the code chip also calls setCoupon (bag drawer + checkout quote use it), copies it, chip shows "Applied". Cart fix: save effect now runs before the auth effect so Add-to-bag taps made before sign-in status loads aren't lost; sign-out clears the browser bag and coupon (account bag stays on the server).
- Savings note (2026-12-05): SavingsNote.jsx (navy card with sparkle burst, re-pops when savings change) shown above totals in bag drawer and checkout when quote.total_savings > 0; detail line shows sale + coupon split, or "Thanks to code X" / "On sale prices". Replaced the old small "You save" line in Totals with "Taxes included".




- Order emails via Emergent managed email (sender "Irish Perfumes", reply-to info@irishperfumes.com): order confirmation to shopper + new-order alert to ADMIN_EMAIL when payment is marked paid; shipped / delivered / cancelled updates when admin changes status. Sent in background, outcome stored on order `emails.<flag>`. Files: emailer.py, email_guard.py, order_emails.py.
- Verified: confirmation + shipped emails accepted (202). Admin alert fires with real payment (pending Razorpay keys).
- Star reviews: only shoppers with a paid, non-cancelled order containing the perfume can review (1 per shopper, editable); shows average, distribution and list on product page, stars on cards; admin Reviews tab can hide/show. Product docs store rating_avg/rating_count.
- Wishlist: heart on product cards and product page (sign-in required), saved per account in users.wishlist, /wishlist page and nav heart with count.
- Review request email: hourly platform cron (.emergent/crons.yml -> POST /api/cron/notifications, bearer WEBHOOK_CRON_SECRET, idempotent by run id in cron_runs) emails shoppers 3 days after an order is marked Delivered (delivered_at), listing perfumes not yet reviewed; sent only 9:00-21:00 IST, max 6 emails per run.
- Back-in-stock alerts: on a sold-out size, signed-in shoppers tap "Email me when it's back" (stock_alerts). Emails go out immediately when admin restocks that size, with the hourly cron as a catch-up. Dashboard low-stock shows how many are waiting.
- Abandoned bag reminder: users.cart_updated_at / cart_site_url recorded when a signed-in bag changes; hourly cron emails one reminder per bag state (cart_reminded_for) 24h after the last change (within 7 days), skipped if an order was placed since or nothing is available; 9:00-21:00 IST only, shares the 6-per-run email budget. Guests can't be reminded (no email).

## Backlog
- P0: Add Razorpay test keys, test a full payment, register webhook URL `<site>/api/razorpay/webhook` (events: payment.captured, payment.failed, order.paid).
- P1: Auto offers (Buy 2 get 1, free gift); switch to live keys; guest wishlist kept in browser.
- P2: Gift wrap/messages, bundles, fragrance quiz, refunds, GST invoices, settlement reports, shipping tracking.

## Next tasks
Collect Razorpay keys → test checkout end to end → replace sample content/brand story placeholder.

## Dec 2026 - Google sign-in removed
- Sign-in methods changed to email + password only (Clerk `sign_in: ["email"]`). "Continue with Google" and the "or" divider no longer appear on /sign-in and /sign-up. No app code changed.

## Dec 2026 - Bolder type
- All text one step heavier site-wide: body 500, serif headings (`.font-display`) 600, eyebrow labels 700; Tailwind weight scale shifted in `tailwind.config.js` (normal 500, medium 600, semibold 700, bold 800). Font families unchanged (Cormorant Garamond + Plus Jakarta Sans).

## Dec 2026 - Heading typeface + Bestseller badge
- Headings (`.font-display`) switched from Cormorant Garamond to Playfair Display 600 to echo the bold serif logo lettering; body font unchanged.
- Bestseller badge: top 4 visible products by `sold` (units in paid orders, incremented in `mark_paid`; `with_bestsellers` in server.py) get `bestseller: true` in /api/products, product detail, related and wishlist. Shown on ProductCard (`bestseller-badge-{slug}`) and product page (`product-bestseller-badge`). Seeded sample products carry placeholder `sold` numbers.

## Dec 2026 - Bestsellers row, manual pick, low stock nudge (tested: /app/test_reports/iteration_3.json)
- Home Bestsellers is now one swipeable row (`BestsellersRow.jsx`, `/api/products?bestseller=true&sort=popular`), arrows on desktop only when there is more to scroll.
- `bestseller_pick` on products (admin switch `pf-bestseller`); bestseller = top 4 by `sold` + picks. Admin list shows "Bestseller · auto/picked".
- Low stock (<=5): `low_stock` (total) / `low_stock_size` (one size) from `price_product`; card badge + product page nudge `low-stock-nudge`.

## Dec 2026 - Bag stock warning + dashboard low stock list
- Quote lines carry `stock_left` (when <=5). `StockLeft` (CartDrawer.jsx) shows "Only N left" / "You have the last N" in bag and checkout summary (`cart-stock-left-{slug}-{ml}`); bag + button disabled at the limit.
- Admin dashboard low-stock list (already existed) now sorted fewest first, shows count, "Sold out", hidden flag and a link to Products (`low-stock-row-{slug}-{ml}`).

## Dec 2026 - Quick restock
- `PUT /api/admin/products/{pid}/stock` {ml, stock} (admin only; triggers back-in-stock alerts when a sold-out size is refilled). Dashboard low-stock rows have an inline number box + Save (`restock-input-{slug}-{ml}`, `restock-save-{slug}-{ml}`).

## Dec 2026 - Stock editing in admin products list
- `StockCell.jsx`: every size in the admin products list has an inline stock box (`stock-input-{slug}-{ml}`), saved on Enter/blur via `PUT /api/admin/products/{pid}/stock`; Escape cancels. Amber border <=5, red at 0.

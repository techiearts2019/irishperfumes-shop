import os
import sys

sys.path.insert(0, "/app/tests")
from clerk_helpers import call, secret, user  # noqa: E402
from pymongo import MongoClient  # noqa: E402

db = MongoClient(secret("MONGO_URL"))[secret("DB_NAME")]

au, at = user("admin+clerk_test@example.com")
mu, mt = user("shopper+clerk_test@example.com")

ok = lambda c, m: print(("PASS " if c else "FAIL ") + m)

s, _ = call("GET", "/me")
ok(s == 401, f"no token -> 401 ({s})")
s, me = call("GET", "/me", mt)
ok(s == 200 and me["role"] == "member", f"member /me {s} {me.get('role')} {me.get('email')}")
call("GET", "/me", at)
db.users.update_one({"user_id": au["id"]}, {"$set": {"role": "admin", "env": "preview"}})
s, me = call("GET", "/me", at)
ok(me.get("role") == "admin", "admin role")

s, prods = call("GET", "/products")
p = prods[0]
s, cart = call("PUT", "/me/cart", mt, {"items": [{"product_id": p["id"], "ml": 50, "qty": 2}]})
s, cart = call("GET", "/me/cart", mt)
ok(cart["items"][0]["qty"] == 2, "server cart saved")
s, q = call("POST", "/checkout/quote", mt, {"items": cart["items"], "coupon_code": "WELCOME10"})
ok(s == 200 and q["coupon_discount"] > 0, f"checkout quote with coupon total={q.get('total')} disc={q.get('coupon_discount')}")
s, q = call("POST", "/cart/quote", None, {"items": cart["items"], "coupon_code": "NOPE"})
ok(q["coupon_error"] == "This code isn't valid.", "invalid coupon message")
addr = {"name": "Test Shopper", "phone": "9876543210", "line1": "12 MG Road", "line2": "", "city": "Pune", "state": "Maharashtra", "pincode": "411001"}
s, r = call("POST", "/checkout/create", mt, {"items": cart["items"], "coupon_code": "WELCOME10", "address": addr})
print("checkout/create ->", s, r)

s, _ = call("GET", "/admin/dashboard", mt)
ok(s == 403, f"member admin route -> 403 ({s})")
s, d = call("GET", "/admin/dashboard", at)
ok(s == 200 and "total_sales" in d, f"admin dashboard {s}")
s, c = call("POST", "/admin/coupons", at, {"code": "TEST_FLAT200", "type": "flat", "value": 200, "min_order": 3000, "once_per_user": False, "exclude_sale": True, "active": True})
ok(s == 200, f"create coupon {s}")
s, q = call("POST", "/cart/quote", None, {"items": cart["items"], "coupon_code": "TEST_FLAT200"})
print("flat coupon quote:", q["subtotal"], q["coupon_discount"], q["coupon_error"])
s, st = call("GET", "/admin/settings", at)
st["category_discounts"]["men"]["percent"] = 25
s, _ = call("PUT", "/admin/settings", at, st)
s, pm = call("GET", "/products?category=men")
ok(all(x["max_off"] >= 25 for x in pm), "category discount applied: " + str([(x["name"], x["max_off"]) for x in pm]))
st["category_discounts"]["men"]["percent"] = 0
call("PUT", "/admin/settings", at, st)
s, np = call("POST", "/admin/products", at, {"name": "TEST_ Perfume", "category": "unisex", "family": "fresh", "sizes": [{"ml": 30, "price": 999, "stock": 4}], "hidden": True})
ok(s == 200, f"create product {s}")
s, t = call("GET", "/admin/transactions?status=paid", at)
ok(s == 200 and "summary" in t, f"transactions {s} {t.get('summary')}")
s, csv = call("GET", "/admin/transactions/export", at)
ok(s == 200 and "Razorpay Payment ID" in csv, "csv export")
s, u = call("GET", "/users", at)
ok(s == 200 and len(u["users"]) >= 2, f"users list {len(u.get('users', []))}")
s, _ = call("PATCH", f"/users/{au['id']}/role", at, {"role": "member"})
print("demote only admin ->", s)
s, o = call("GET", "/orders", mt)
ok(s == 200, f"my orders {s} n={len(o)}")

# cleanup TEST_ data
db.coupons.delete_many({"code": "TEST_FLAT200"})
db.products.delete_many({"name": "TEST_ Perfume"})
db.users.update_one({"user_id": mu["id"]}, {"$set": {"cart": []}})
print("done")

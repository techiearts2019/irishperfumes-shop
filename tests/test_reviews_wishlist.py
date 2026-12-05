import sys
import time
import uuid

sys.path.insert(0, "/app/tests")
from clerk_helpers import call, secret, user  # noqa: E402
from pymongo import MongoClient  # noqa: E402

db = MongoClient(secret("MONGO_URL"))[secret("DB_NAME")]
au, at = user("admin+clerk_test@example.com")
mu, mt = user("shopper+clerk_test@example.com")
ok = lambda c, m: print(("PASS " if c else "FAIL ") + m)
s, d = call("GET", "/products/emerald-mist")
p = d["product"]

s, _ = call("PUT", f"/me/wishlist/{p['id']}", mt)
s, w = call("GET", "/me/wishlist", mt)
ok(p["id"] in w["ids"] and w["items"][0]["slug"] == "emerald-mist", "wishlist add/get")
s, _ = call("PUT", "/me/wishlist/nope", mt)
ok(s == 404, f"wishlist unknown product -> {s}")
s, _ = call("GET", "/me/wishlist")
ok(s == 401, "wishlist needs sign-in")

s, r = call("POST", "/products/emerald-mist/reviews", mt, {"rating": 5, "text": "Lovely"})
ok(s == 403, f"review without purchase -> {s}")
s, mine = call("GET", "/products/emerald-mist/my-review", mt)
ok(mine["can_review"] is False, "not eligible before purchase")

oid = str(uuid.uuid4())
db.orders.insert_one({"id": oid, "order_number": "TEST_IP-R1", "user_id": mu["id"], "payment_status": "paid", "status": "delivered",
                      "items": [{"product_id": p["id"]}], "created_at": "2026-12-05T00:00:00+00:00"})
s, r = call("POST", "/products/emerald-mist/reviews", mt, {"rating": 4, "text": "TEST_ review: fresh and green, lasts all day."})
ok(s == 200 and r["rating"] == 4, f"review posted {s}")
s, r2 = call("POST", "/products/emerald-mist/reviews", mt, {"rating": 5, "text": "edit"})
ok(s == 429, f"rapid edit throttled {s}")
s, rv = call("GET", "/products/emerald-mist/reviews")
ok(rv["count"] == 1 and rv["average"] == 4 and "user_id" not in rv["items"][0], f"public reviews {rv['count']} avg {rv['average']}")
s, d = call("GET", "/products/emerald-mist")
ok(d["product"].get("rating_count") == 1, "product rating aggregate")
s, ar = call("GET", "/admin/reviews", mt)
ok(s == 403, "member can't moderate")
s, h = call("PATCH", f"/admin/reviews/{r['id']}", at, {"hidden": True})
s, rv = call("GET", "/products/emerald-mist/reviews")
ok(rv["count"] == 0, "hidden review removed from page")
if "--keep" in sys.argv:
    call("PATCH", f"/admin/reviews/{r['id']}", at, {"hidden": False})
    print("kept for UI check", oid, r["id"])
else:
    db.reviews.delete_one({"id": r["id"]})
    db.orders.delete_one({"id": oid})
    db.products.update_one({"id": p["id"]}, {"$set": {"rating_avg": 0, "rating_count": 0}})
    call("DELETE", f"/me/wishlist/{p['id']}", mt)
    print("cleaned")

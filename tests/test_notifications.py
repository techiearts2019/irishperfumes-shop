import sys
import time
import uuid
from datetime import datetime, timedelta, timezone

sys.path.insert(0, "/app/tests")
from clerk_helpers import call, secret, user  # noqa: E402
from pymongo import MongoClient  # noqa: E402
import urllib.request, urllib.error, json  # noqa: E402,E401

db = MongoClient(secret("MONGO_URL"))[secret("DB_NAME")]
CS = secret("WEBHOOK_CRON_SECRET")
API = [l.split("=", 1)[1].strip() for l in open("/app/frontend/.env") if l.startswith("REACT_APP_BACKEND_URL")][0] + "/api"
au, at = user("admin+clerk_test@example.com")
mu, mt = user("shopper+clerk_test@example.com")
ok = lambda c, m: print(("PASS " if c else "FAIL ") + m)


def cron(token, run_id):
    req = urllib.request.Request(API + "/cron/notifications", method="POST", data=json.dumps({"event": "schedule.triggered", "run_id": run_id, "data": None}).encode(),
                                 headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0", "X-Webhook-Id": run_id, **({"Authorization": "Bearer " + token} if token else {})})
    try:
        return urllib.request.urlopen(req).status
    except urllib.error.HTTPError as e:
        return e.code


p = db.products.find_one({"slug": "connemara-vetiver"}, {"_id": 0})
db.products.update_one({"id": p["id"], "sizes.ml": 50}, {"$set": {"sizes.$.stock": 0}})
s, _ = call("PUT", "/me/stock-alerts", None, {"product_id": p["id"], "ml": 50})
ok(s == 401, f"guest alert -> {s}")
s, _ = call("PUT", "/me/stock-alerts", mt, {"product_id": p["id"], "ml": 100})
ok(s == 400, f"in-stock size -> {s}")
s, _ = call("PUT", "/me/stock-alerts", mt, {"product_id": p["id"], "ml": 50})
s, mine = call("GET", "/me/stock-alerts", mt)
ok(any(a["ml"] == 50 for a in mine), "alert saved")
s, d = call("GET", "/admin/dashboard", at)
ok(any(x["name"] == "Connemara Vetiver" and x["waiting"] == 1 for x in d["low_stock"]), "dashboard shows waiting")

ok(cron(None, "TEST_run_a") == 401, "cron no auth 401")
ok(cron("wrong", "TEST_run_a") == 401, "cron bad auth 401")

# restock via admin edit -> immediate background send
s, prods = call("GET", "/admin/products", at)
cur = next(x for x in prods if x["id"] == p["id"])
body = {k: cur[k] for k in ("name", "category", "family", "description", "notes", "images", "featured", "hidden", "discount_percent", "sale_start", "sale_end")}
body["sizes"] = [{"ml": z["ml"], "price": z["price"], "sale_price": z.get("sale_price"), "stock": 3 if z["ml"] == 50 else z["stock"]} for z in cur["sizes"]]
s, _ = call("PUT", f"/admin/products/{p['id']}", at, body)
time.sleep(6)
a = db.stock_alerts.find_one({"user_id": mu["id"], "product_id": p["id"], "ml": 50}, {"_id": 0})
ok(a["status"] == "sent", f"back-in-stock email on restock: {a['status']}")

# review request
oid = str(uuid.uuid4())
four_days = (datetime.now(timezone.utc) - timedelta(days=4)).isoformat()
db.orders.insert_one({"id": oid, "order_number": "TEST_IP-RR1", "user_id": mu["id"], "email": "delivered@resend.dev", "status": "delivered",
                      "payment_status": "paid", "delivered_at": four_days, "created_at": four_days,
                      "site_url": "https://irishperfumes-shop--2z9fcx6e.preview.emergentagent.com",
                      "address": {"name": "Test Shopper", "phone": "9876543210", "line1": "x", "city": "Pune", "state": "MH", "pincode": "411001"},
                      "items": [{"product_id": p["id"], "slug": p["slug"], "name": p["name"], "ml": 50, "qty": 1, "line_total": 2299}]})
rid = "TEST_run_" + uuid.uuid4().hex[:6]
ok(cron(CS, rid) == 202, "cron accepted 202")
ok(cron(CS, rid) == 200, "duplicate run 200")
time.sleep(8)
ist_hour = datetime.now(timezone(timedelta(hours=5, minutes=30))).hour
o = db.orders.find_one({"id": oid}, {"_id": 0, "emails": 1})
print("IST hour", ist_hour, "review_request:", o.get("emails"), "run:", db.cron_runs.find_one({"run_id": rid}, {"_id": 0}))

# cleanup TEST_ records
db.orders.delete_one({"id": oid})
db.cron_runs.delete_many({"run_id": {"$regex": "^TEST_"}})
db.stock_alerts.delete_many({"user_id": mu["id"]})
print("cleaned")

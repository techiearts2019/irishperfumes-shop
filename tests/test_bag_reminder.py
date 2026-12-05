import sys
import time
import uuid
from datetime import datetime, timedelta, timezone

sys.path.insert(0, "/app/tests")
from clerk_helpers import call, secret, user  # noqa: E402
from test_notifications_cron import cron  # noqa: E402
from pymongo import MongoClient  # noqa: E402

db = MongoClient(secret("MONGO_URL"))[secret("DB_NAME")]
CS = secret("WEBHOOK_CRON_SECRET")
mu, mt = user("shopper+clerk_test@example.com")
ok = lambda c, m: print(("PASS " if c else "FAIL ") + m)
s, d = call("GET", "/products/rose-of-tralee")
pid = d["product"]["id"]

s, _ = call("PUT", "/me/cart", mt, {"items": [{"product_id": pid, "ml": 100, "qty": 1}]})
u = db.users.find_one({"user_id": mu["id"]}, {"_id": 0, "cart_updated_at": 1})
ok(bool(u.get("cart_updated_at")), "cart_updated_at recorded")
old = (datetime.now(timezone.utc) - timedelta(hours=25)).isoformat()
db.users.update_one({"user_id": mu["id"]}, {"$set": {"cart_updated_at": old, "cart_site_url": "https://irishperfumes-shop--2z9fcx6e.preview.emergentagent.com"}})
rid = "TEST_run_" + uuid.uuid4().hex[:6]
ok(cron(CS, rid) == 202, "cron accepted")
time.sleep(8)
u = db.users.find_one({"user_id": mu["id"]}, {"_id": 0, "cart_reminded_for": 1})
run = db.cron_runs.find_one({"run_id": rid}, {"_id": 0})
ok(u.get("cart_reminded_for") == old and run.get("bags_sent") == 1, f"reminder sent once: {run}")
rid2 = "TEST_run_" + uuid.uuid4().hex[:6]
cron(CS, rid2)
time.sleep(6)
ok(db.cron_runs.find_one({"run_id": rid2}, {"_id": 0}).get("bags_sent") == 0, "no second reminder for same bag")

db.users.update_one({"user_id": mu["id"]}, {"$set": {"cart": []}, "$unset": {"cart_updated_at": "", "cart_reminded_for": "", "cart_site_url": ""}})
db.cron_runs.delete_many({"run_id": {"$regex": "^TEST_"}})
print("cleaned")

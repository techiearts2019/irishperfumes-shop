import asyncio
import sys
import time
import uuid

sys.path.insert(0, "/app/tests")
sys.path.insert(0, "/app/backend")
from clerk_helpers import call, secret, user  # noqa: E402
from pymongo import MongoClient  # noqa: E402

secret("CLERK_SECRET_KEY")  # loads backend env (also EMERGENT_EMAIL_KEY if dotenv-based)
import order_emails  # noqa: E402

db = MongoClient(secret("MONGO_URL"))[secret("DB_NAME")]
au, at = user("admin+clerk_test@example.com")
oid = str(uuid.uuid4())
order = {"id": oid, "order_number": "TEST_IP-0001", "user_id": "TEST_user", "email": "delivered@resend.dev",
         "items": [{"product_id": "x", "slug": "emerald-mist", "name": "Emerald Mist", "ml": 50, "qty": 1, "unit_price": 2599,
                    "original_price": 2599, "line_total": 2599, "image": "", "on_sale": False}],
         "subtotal": 2599, "original_subtotal": 2599, "sale_savings": 0, "coupon_code": "WELCOME10", "coupon_discount": 260,
         "shipping": 0, "total": 2339, "address": {"name": "Test Shopper", "phone": "9876543210", "line1": "12 MG Road", "line2": "",
                                                    "city": "Pune", "state": "Maharashtra", "pincode": "411001"},
         "status": "paid", "payment_status": "paid", "site_url": "https://irishperfumes-shop--2z9fcx6e.preview.emergentagent.com",
         "payment": {"method_detail": "UPI · test@okaxis", "razorpay_payment_id": "pay_TEST123"}, "created_at": "2026-12-02T00:00:00+00:00"}
db.orders.insert_one(order.copy())


async def direct():
    await order_emails.send_order_confirmation(order)
    print("PASS confirmation sent")

asyncio.run(direct())
s, r = call("PATCH", f"/admin/orders/{oid}/status", at, {"status": "shipped"})
print("status ->", s)
time.sleep(6)
print("emails on order:", db.orders.find_one({"id": oid}, {"_id": 0, "emails": 1}))
db.orders.delete_one({"id": oid})
print("cleaned")

"""Store-level checks on MySQL: atomic counters, stock decrement by size, upserts, unique keys, sort/limit."""
import asyncio
import os
import sys
import uuid

sys.path.insert(0, "/app/backend")
sys.path.insert(0, "/app/tests")
from clerk_helpers import secret  # noqa: E402

for k in ("MYSQL_HOST", "MYSQL_PORT", "MYSQL_DATABASE", "MYSQL_USER", "MYSQL_PASSWORD"):
    os.environ[k] = secret(k)
from mysql_store import DuplicateKeyError, ReturnDocument, Store  # noqa: E402


async def main():
    db, tag = Store(), "TEST_" + uuid.uuid4().hex[:6]
    try:
        pid = str(uuid.uuid4())
        await db.products.insert_one({"id": pid, "slug": tag, "name": tag, "hidden": True, "sold": 0, "created_at": "2000",
                                      "sizes": [{"ml": 50, "price": 10, "sale_price": None, "stock": 40}, {"ml": 100, "price": 20, "stock": 5}]})
        try:
            await db.products.insert_one({"id": str(uuid.uuid4()), "slug": tag, "name": "dup"})
            raise AssertionError("duplicate slug accepted")
        except DuplicateKeyError:
            pass
        await asyncio.gather(*[db.products.update_one({"id": pid}, {"$inc": {"sizes.$[s].stock": -1, "sold": 1}}, array_filters=[{"s.ml": 50}])
                               for _ in range(20)])
        p = await db.products.find_one({"id": pid})
        assert p["sold"] == 20 and [s["stock"] for s in p["sizes"]] == [20, 5], p
        assert p["sizes"][0]["sale_price"] is None and p["hidden"] is True
        assert await db.products.find_one({"id": pid, "hidden": {"$ne": True}}) is None
        assert await db.products.find_one({"slug": tag, "sizes.ml": 100}, {"_id": 0, "id": 1}) == {"id": pid}
        seqs = await asyncio.gather(*[db.counters.find_one_and_update({"id": tag}, {"$inc": {"seq": 1}}, upsert=True,
                                                                      return_document=ReturnDocument.AFTER) for _ in range(15)])
        assert sorted(c["seq"] for c in seqs) == list(range(1, 16)), seqs
        oid = str(uuid.uuid4())
        await db.orders.insert_one({"id": oid, "order_number": tag, "user_id": tag, "payment_status": "pending", "status": "pending_payment",
                                    "payment": None, "total": 2249, "items": [{"product_id": pid, "ml": 50, "qty": 2}], "created_at": "2001"})
        res = await asyncio.gather(*[db.orders.update_one({"id": oid, "payment_status": {"$ne": "paid"}}, {"$set": {"payment_status": "paid"}})
                                     for _ in range(6)])
        assert sum(r.modified_count for r in res) == 1, [r.modified_count for r in res]
        await db.orders.update_one({"id": oid}, {"$set": {"emails.confirmation": "sent"}})
        o = await db.orders.find_one({"user_id": tag, "payment_status": "paid", "items.product_id": pid})
        assert o["emails"] == {"confirmation": "sent"} and o["payment"] is None and o["total"] == 2249, o
        assert await db.orders.find_one({"id": oid, "emails.review_request": {"$exists": False}})
        for i in range(3):
            await db.orders.insert_one({"id": str(uuid.uuid4()), "order_number": tag, "user_id": tag, "created_at": f"200{i + 2}"})
        got = await db.orders.find({"user_id": tag}, {"_id": 0, "created_at": 1}).sort("created_at", -1).to_list(2)
        assert [g["created_at"] for g in got] == ["2004", "2003"], got
        rx = await db.orders.find({"$or": [{"order_number": {"$regex": tag.lower(), "$options": "i"}}]}).to_list(None)
        assert len(rx) == 4 and await db.orders.count_documents({"user_id": tag}) == 4
        await db.users.update_one({"user_id": tag}, {"$set": {"role": "member"}, "$setOnInsert": {"cart": [], "created_at": "x"}}, upsert=True)
        await db.users.update_one({"user_id": tag}, {"$addToSet": {"wishlist": "a"}})
        await db.users.update_one({"user_id": tag}, {"$addToSet": {"wishlist": "a"}})
        await db.users.update_one({"user_id": tag}, {"$addToSet": {"wishlist": "b"}})
        await db.users.update_one({"user_id": tag}, {"$pull": {"wishlist": "a"}, "$set": {"cart": [{"ml": 50}]}})
        u = await db.users.find_one({"user_id": tag, "cart.0": {"$exists": True}, "env": {"$in": ["preview", None]}})
        assert u and u["wishlist"] == ["b"] and "env" not in u, u
        print("PASS mysql store checks")
    finally:
        await db.products.delete_many({"slug": tag})
        await db.orders.delete_many({"user_id": tag})
        await db.users.delete_many({"user_id": tag})
        await db.counters.delete_many({"id": tag})
        await db.close()


asyncio.run(main())

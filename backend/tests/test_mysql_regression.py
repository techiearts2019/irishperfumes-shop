"""Regression after MySQL migration: admin/shopper isolation, concurrency, coupon
validation, restart persistence. Uses existing /app/tests/clerk_helpers.py so we
reuse the same Clerk tickets and sync MySQL access helpers.

Run with:
    python3 -m pytest /app/backend/tests/test_mysql_regression.py -v
"""
import concurrent.futures
import os
import sys
import time
import uuid

import pytest

sys.path.insert(0, "/app/tests")
from clerk_helpers import bapi, call, test_db as _test_db, user  # noqa: E402


# ------------ fixtures -----------------------------------------------------

@pytest.fixture(scope="module")
def admin_token():
    _, t = user("admin+clerk_test@example.com")
    return t


@pytest.fixture(scope="module")
def member_token():
    _, t = user("shopper+clerk_test@example.com")
    return t


@pytest.fixture(scope="module")
def db():
    return _test_db()


@pytest.fixture(scope="module")
def sync_db():
    return _test_db()


@pytest.fixture(scope="module")
def sample_product(db):
    products = db.products.find({"hidden": {"$ne": True}})
    assert len(products) >= 12, f"expected >=12 seeded products, got {len(products)}"
    # pick a product that has multiple sizes; connemara-vetiver is the low-stock canary
    cv = next(p for p in products if p["slug"] == "connemara-vetiver")
    return cv


# ----- storefront (unauth) -------------------------------------------------

class TestStorefrontPublic:
    def test_products_list_has_12_seeds(self, db):
        seeds = [p for p in db.products.find({}) if not str(p.get("slug", "")).startswith("TEST_")]
        assert len(seeds) == 12, f"expected exactly 12 seed perfumes (plus TEST_), got {len(seeds)}"

    def test_offers_and_banners_single_copy(self, db):
        offers = [o for o in db.offers.find({}) if not o.get("deleted") and not str(o.get("title", "")).startswith("TEST_")]
        banners = [b for b in db.banners.find({}) if not b.get("deleted") and not str(b.get("title", "")).startswith("TEST_")]
        assert len(offers) == 3, f"expected 3 seed offers, got {len(offers)}: {[o.get('title') for o in offers]}"
        assert len(banners) == 1, f"expected 1 seed banner, got {len(banners)}"

    def test_public_products_returns_12(self):
        s, data = call("GET", "/products")
        assert s == 200
        assert len(data) >= 12

    def test_product_detail(self):
        s, data = call("GET", "/products/connemara-vetiver")
        assert s == 200
        prod = data.get("product", data)
        assert prod["slug"] == "connemara-vetiver"
        assert prod["sizes"]

    def test_filter_by_category(self):
        s, data = call("GET", "/products?category=women")
        assert s == 200
        assert all(p["category"] == "women" for p in data)

    def test_sort_price_asc(self):
        s, data = call("GET", "/products?sort=price_asc")
        assert s == 200
        prices = [p["min_final"] for p in data]
        assert prices == sorted(prices), f"not ascending: {prices}"

    def test_search_by_note(self):
        s, data = call("GET", "/products?q=vetiver")
        assert s == 200
        assert any(p["slug"] == "connemara-vetiver" for p in data)


# ----- authorisation ---------------------------------------------------------

class TestAuthIsolation:
    def test_unauth_me_401(self):
        s, _ = call("GET", "/me")
        assert s == 401

    def test_unauth_admin_401(self):
        s, _ = call("GET", "/admin/products")
        assert s == 401

    def test_member_cannot_hit_admin(self, member_token):
        s, _ = call("GET", "/admin/products", member_token)
        assert s == 403
        s, _ = call("GET", "/admin/dashboard", member_token)
        assert s == 403
        s, _ = call("GET", "/admin/settings", member_token)
        assert s == 403

    def test_admin_can_read_admin(self, admin_token):
        s, data = call("GET", "/admin/products", admin_token)
        assert s == 200
        assert len(data) >= 12

    def test_member_me_200(self, member_token):
        s, data = call("GET", "/me", member_token)
        assert s == 200
        assert data.get("email") == "shopper+clerk_test@example.com"


# ----- coupon validation ---------------------------------------------------

class TestCoupon:
    def _bag(self, product):
        sz = product["sizes"][0]
        return [{"product_id": product["id"], "slug": product["slug"], "ml": sz["ml"], "qty": 3}]

    def test_welcome10_min_order_enforced(self, sample_product):
        bag = [{"product_id": sample_product["id"], "slug": sample_product["slug"],
                "ml": sample_product["sizes"][0]["ml"], "qty": 3}]
        s, data = call("POST", "/cart/quote", body={"items": bag, "coupon_code": "WELCOME10"})
        assert s == 200
        if data.get("subtotal", 0) >= 999:
            assert data.get("coupon_discount", 0) > 0, data
            assert not data.get("coupon_error")
        else:
            assert data.get("coupon_error")

    def test_invalid_coupon_returns_error(self, sample_product):
        bag = [{"product_id": sample_product["id"], "slug": sample_product["slug"],
                "ml": sample_product["sizes"][0]["ml"], "qty": 3}]
        s, data = call("POST", "/cart/quote", body={"items": bag, "coupon_code": "BOGUSCODE_XYZ"})
        assert s == 200
        assert data.get("coupon_error")


# ----- admin stock + concurrency -------------------------------------------

class TestAdminStockConcurrency:
    def test_stock_update_persists(self, admin_token, sample_product):
        ml = sample_product["sizes"][0]["ml"]
        original = sample_product["sizes"][0]["stock"]
        try:
            s, data = call("PUT", f"/admin/products/{sample_product['id']}/stock",
                           admin_token, body={"ml": ml, "stock": original + 5})
            assert s == 200
            assert data["stock"] == original + 5
            # verify
            s, fresh = call("GET", f"/products/{sample_product['slug']}")
            assert s == 200
            fresh = fresh.get("product", fresh)
            got = next(sz["stock"] for sz in fresh["sizes"] if sz["ml"] == ml)
            assert got == original + 5
        finally:
            call("PUT", f"/admin/products/{sample_product['id']}/stock",
                 admin_token, body={"ml": ml, "stock": original})

    def test_parallel_stock_updates_no_500(self, admin_token, sample_product):
        ml = sample_product["sizes"][0]["ml"]
        original = sample_product["sizes"][0]["stock"]
        statuses = []
        try:
            with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
                futs = [ex.submit(call, "PUT", f"/admin/products/{sample_product['id']}/stock",
                                  admin_token, {"ml": ml, "stock": original + i}) for i in range(10)]
                for f in futs:
                    statuses.append(f.result()[0])
            assert all(s == 200 for s in statuses), statuses
        finally:
            call("PUT", f"/admin/products/{sample_product['id']}/stock",
                 admin_token, body={"ml": ml, "stock": original})

    def test_parallel_cart_saves_no_500(self, member_token, sample_product):
        ml = sample_product["sizes"][0]["ml"]
        body = {"items": [{"product_id": sample_product["id"], "slug": sample_product["slug"], "ml": ml, "qty": 1}]}
        statuses = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
            futs = [ex.submit(call, "PUT", "/me/cart", member_token, body) for _ in range(10)]
            for f in futs:
                statuses.append(f.result()[0])
        assert all(s == 200 for s in statuses), statuses
        # cleanup: empty cart
        call("PUT", "/me/cart", member_token, body={"items": []})


# ----- admin CRUD on TEST_ records (safe) ----------------------------------

class TestAdminCrud:
    def test_create_edit_hide_product(self, admin_token, db):
        name = f"TEST_ Perfume {uuid.uuid4().hex[:6]}"
        body = {
            "name": name, "category": "unisex", "family": "citrus",
            "description": "test", "notes": {"top": [], "heart": [], "base": []}, "images": [],
            "sizes": [{"ml": 50, "price": 1500, "stock": 10}],
            "discount_percent": 0, "hidden": False,
        }
        s, created = call("POST", "/admin/products", admin_token, body=body)
        assert s == 200, created
        pid = created["id"]
        try:
            # it shows in storefront list
            s, listing = call("GET", "/products")
            assert any(p["id"] == pid for p in listing)
            # edit (price + discount)
            body2 = {**body, "discount_percent": 20, "sizes": [{"ml": 50, "price": 2000, "stock": 10}]}
            s, _ = call("PUT", f"/admin/products/{pid}", admin_token, body=body2)
            assert s == 200
            s, got = call("GET", f"/products/{created['slug']}")
            assert s == 200
            got = got.get("product", got)
            assert got["discount_percent"] == 20
            # hide
            body3 = {**body2, "hidden": True}
            s, _ = call("PUT", f"/admin/products/{pid}", admin_token, body=body3)
            assert s == 200
            s, listing = call("GET", "/products")
            assert not any(p["id"] == pid for p in listing), "hidden product leaked to storefront"
        finally:
            # hard delete only the TEST_ product
            db.products.delete_many({"id": pid})

    def test_coupon_crud(self, admin_token, db):
        code = f"TEST_REG{uuid.uuid4().hex[:4].upper()}"
        s, c = call("POST", "/admin/coupons", admin_token,
                    body={"code": code, "type": "percent", "value": 10, "min_order": 999, "active": True})
        assert s == 200, c
        cid = c["id"]
        try:
            s, c2 = call("PUT", f"/admin/coupons/{cid}", admin_token,
                         body={"code": code, "type": "percent", "value": 15, "min_order": 999, "active": True})
            assert s == 200
            assert c2["value"] == 15
            # deactivate
            s, c3 = call("PUT", f"/admin/coupons/{cid}", admin_token,
                         body={"code": code, "type": "percent", "value": 15, "min_order": 999, "active": False})
            assert s == 200
            assert c3["active"] is False
        finally:
            db.coupons.delete_many({"id": cid})

    def test_offer_soft_delete(self, admin_token, db):
        title = f"TEST_ Offer {uuid.uuid4().hex[:4]}"
        s, o = call("POST", "/admin/offers", admin_token,
                    body={"title": title, "text": "x", "image": "", "link_type": "shop", "link_value": "", "active": True})
        assert s == 200, o
        oid = o["id"]
        try:
            s, _ = call("DELETE", f"/admin/offers/{oid}", admin_token)
            assert s in (200, 204)
            s, offers = call("GET", "/offers")
            assert not any(off.get("id") == oid for off in offers)
        finally:
            db.offers.delete_many({"id": oid})

    def test_banner_soft_delete(self, admin_token, db):
        alt = f"TEST_ Banner {uuid.uuid4().hex[:4]}"
        s, b = call("POST", "/admin/banners", admin_token,
                    body={"image": "/placeholder.png", "mobile_image": "", "alt": alt,
                          "link_type": "shop", "link_value": "", "active": True})
        assert s == 200, b
        bid = b["id"]
        try:
            s, _ = call("DELETE", f"/admin/banners/{bid}", admin_token)
            assert s in (200, 204)
            s, banners = call("GET", "/banners")
            assert not any(bb.get("id") == bid for bb in banners)
        finally:
            db.banners.delete_many({"id": bid})


# ----- admin pages (dashboard/transactions/users/reviews/orders) -----------

class TestAdminReadPages:
    def test_dashboard(self, admin_token):
        s, d = call("GET", "/admin/dashboard", admin_token)
        assert s == 200
        assert "low_stock" in d

    def test_orders(self, admin_token):
        s, _ = call("GET", "/admin/orders", admin_token)
        assert s == 200

    def test_transactions(self, admin_token):
        s, _ = call("GET", "/admin/transactions", admin_token)
        assert s == 200

    def test_transactions_export(self, admin_token):
        s, body = call("GET", "/admin/transactions/export", admin_token)
        assert s == 200

    def test_reviews(self, admin_token):
        s, _ = call("GET", "/admin/reviews", admin_token)
        assert s == 200

    def test_users(self, admin_token):
        s, _ = call("GET", "/users", admin_token)
        assert s == 200

    def test_settings(self, admin_token):
        s, _ = call("GET", "/admin/settings", admin_token)
        assert s == 200


# ----- restart persistence (runs last on purpose) --------------------------

class TestRestartPersistence:
    def test_restart_keeps_data_and_no_duplicate_seeds(self, admin_token, db):
        # snapshot before
        before_products = sorted(p["slug"] for p in db.products.find({}))
        before_offers = sorted(o.get("title", "") for o in db.offers.find({}) if not o.get("deleted"))
        before_banners = sorted(b.get("title", "") for b in db.banners.find({}) if not b.get("deleted"))
        before_coupons = sorted(c.get("code", "") for c in db.coupons.find({}))

        os.system("sudo supervisorctl restart backend >/dev/null 2>&1")
        # wait for backend to come up
        deadline = time.time() + 45
        up = False
        while time.time() < deadline:
            s, _ = call("GET", "/")
            if s == 200:
                up = True
                break
            time.sleep(1)
        assert up, "backend did not come up after restart"
        time.sleep(1)

        after_products = sorted(p["slug"] for p in db.products.find({}))
        after_offers = sorted(o.get("title", "") for o in db.offers.find({}) if not o.get("deleted"))
        after_banners = sorted(b.get("title", "") for b in db.banners.find({}) if not b.get("deleted"))
        after_coupons = sorted(c.get("code", "") for c in db.coupons.find({}))

        assert after_products == before_products, f"products diverged: added={set(after_products)-set(before_products)}"
        assert after_offers == before_offers
        assert after_banners == before_banners
        assert after_coupons == before_coupons

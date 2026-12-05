"""Backend tests for Bestsellers Row, Manual Bestseller Pick, and Low Stock Nudge."""
import os
import sys
import pytest
import requests

sys.path.insert(0, "/app/tests")
from clerk_helpers import user as clerk_user  # noqa: E402

BASE_URL = [line.split("=", 1)[1].strip() for line in open("/app/frontend/.env") if line.startswith("REACT_APP_BACKEND_URL")][0]
API = BASE_URL.rstrip("/") + "/api"


@pytest.fixture(scope="module")
def admin_token():
    _, tok = clerk_user("admin+clerk_test@example.com")
    return tok


@pytest.fixture(scope="module")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}", "User-Agent": "Mozilla/5.0 emergent-test"}


# --- public products list -------------------------------------------------
class TestBestsellersPublic:
    def test_bestseller_filter_returns_only_auto_top4(self):
        r = requests.get(f"{API}/products", params={"bestseller": "true", "sort": "popular", "limit": 12}, timeout=30)
        assert r.status_code == 200
        items = r.json()
        slugs = {p["slug"] for p in items}
        # top 4 by seed sold: emerald-mist(61), wild-clover(55), atlantic-cliff(48), midnight-oud(40)
        expected_top = {"emerald-mist", "wild-clover", "atlantic-cliff", "midnight-oud"}
        assert expected_top.issubset(slugs), f"missing top: {expected_top - slugs}"
        # All returned items must have bestseller flag true
        for p in items:
            assert p["bestseller"] is True, f"{p['slug']} not flagged bestseller"

    def test_bestseller_response_fields(self):
        r = requests.get(f"{API}/products", params={"bestseller": "true", "sort": "popular"}, timeout=30)
        assert r.status_code == 200
        for p in r.json():
            for k in ("id", "slug", "name", "bestseller", "low_stock", "in_stock", "min_final"):
                assert k in p


class TestLowStock:
    def test_connemara_vetiver_low_stock_size_only(self):
        r = requests.get(f"{API}/products/connemara-vetiver", timeout=30)
        assert r.status_code == 200
        p = r.json()["product"]
        # Total stock = 13 (3+10) => not under 5 overall, low_stock=0
        assert p["low_stock"] == 0
        # low_stock_size reports the 50ml with 3 left
        assert p["low_stock_size"] == {"ml": 50, "left": 3}
        # size-level also reflects stock
        size50 = next(s for s in p["sizes"] if s["ml"] == 50)
        assert size50["stock"] == 3

    def test_healthy_stock_has_no_low_badges(self):
        r = requests.get(f"{API}/products/wild-clover", timeout=30)
        assert r.status_code == 200
        p = r.json()["product"]
        assert p["low_stock"] == 0
        assert p["low_stock_size"] is None


# --- admin bestseller_pick persistence ------------------------------------
class TestManualPick:
    def test_toggle_bestseller_pick_on_burren_stone(self, admin_headers):
        # fetch admin products
        r = requests.get(f"{API}/admin/products", headers=admin_headers, timeout=30)
        assert r.status_code == 200, r.text
        prods = r.json()
        burren = next(p for p in prods if p["slug"] == "burren-stone")
        pid = burren["id"]
        original_pick = bool(burren.get("bestseller_pick"))

        # Build a minimal PUT payload (mirrors ProductForm body)
        body = {
            "name": burren["name"],
            "category": burren["category"],
            "family": burren["family"],
            "description": burren.get("description", ""),
            "images": burren.get("images", []),
            "notes": burren.get("notes", {"top": [], "heart": [], "base": []}),
            "sizes": [{"ml": s["ml"], "price": s["price"], "sale_price": s.get("sale_price"), "stock": s["stock"]} for s in burren["sizes"]],
            "featured": bool(burren.get("featured")),
            "bestseller_pick": True,
            "hidden": bool(burren.get("hidden")),
            "discount_percent": burren.get("discount_percent", 0) or 0,
            "sale_start": burren.get("sale_start"),
            "sale_end": burren.get("sale_end"),
        }
        try:
            put = requests.put(f"{API}/admin/products/{pid}", json=body, headers={**admin_headers, "Content-Type": "application/json"}, timeout=30)
            assert put.status_code == 200, put.text

            # Public list bestseller=true should now include burren-stone
            r = requests.get(f"{API}/products", params={"bestseller": "true", "sort": "popular", "limit": 12}, timeout=30)
            slugs = {p["slug"] for p in r.json()}
            assert "burren-stone" in slugs
            # count: 4 auto + 1 picked = 5
            assert len(r.json()) == 5

            # Admin list reflects picked flag
            r2 = requests.get(f"{API}/admin/products", headers=admin_headers, timeout=30)
            b2 = next(p for p in r2.json() if p["slug"] == "burren-stone")
            assert b2["bestseller"] is True
            assert b2["bestseller_pick"] is True

            # Product detail bestseller=True
            pd = requests.get(f"{API}/products/burren-stone", timeout=30).json()["product"]
            assert pd["bestseller"] is True

            # Edit another field (description) without touching bestseller_pick -> must retain
            body2 = {**body, "description": (body["description"] or "") + " "}
            # keep bestseller_pick=True explicitly (frontend sends it)
            put2 = requests.put(f"{API}/admin/products/{pid}", json=body2, headers={**admin_headers, "Content-Type": "application/json"}, timeout=30)
            assert put2.status_code == 200
            r3 = requests.get(f"{API}/admin/products", headers=admin_headers, timeout=30)
            b3 = next(p for p in r3.json() if p["slug"] == "burren-stone")
            assert b3["bestseller_pick"] is True

        finally:
            # Restore
            body_restore = {**body, "bestseller_pick": original_pick, "description": burren.get("description", "")}
            requests.put(f"{API}/admin/products/{pid}", json=body_restore, headers={**admin_headers, "Content-Type": "application/json"}, timeout=30)
            # Confirm cleared
            r4 = requests.get(f"{API}/admin/products", headers=admin_headers, timeout=30)
            b4 = next(p for p in r4.json() if p["slug"] == "burren-stone")
            assert bool(b4.get("bestseller_pick")) == original_pick

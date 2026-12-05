import asyncio
import csv
import hashlib
import hmac
import io
import logging
import os
import re
import uuid
from contextlib import suppress
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import List, Literal, Optional

import httpx
import requests
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, File, HTTPException, Query, Request, Response, UploadFile
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from pymongo import ASCENDING, DESCENDING, IndexModel, ReturnDocument
from pymongo.errors import DuplicateKeyError
from starlette.concurrency import run_in_threadpool
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

try:
    from backend.clerk_auth import clerk_router, require_user
    from backend.storage import APP_NAME, get_object, put_object
    from backend.seed import seed
    from backend import order_emails
except ModuleNotFoundError:
    from clerk_auth import clerk_router, require_user
    from storage import APP_NAME, get_object, put_object
    from seed import seed
    import order_emails

client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]
logger = logging.getLogger(__name__)

INDEXES: dict[str, list[IndexModel]] = {
    "products": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                 IndexModel([("slug", ASCENDING)], name="slug", unique=True)],
    "orders": [IndexModel([("id", ASCENDING)], name="id", unique=True),
               IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created"),
               IndexModel([("created_at", DESCENDING)], name="created_desc")],
    "transactions": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                     IndexModel([("razorpay_order_id", ASCENDING)], name="rz_order"),
                     IndexModel([("order_id", ASCENDING)], name="order_id"),
                     IndexModel([("created_at", DESCENDING)], name="created_desc")],
    "coupons": [IndexModel([("code", ASCENDING)], name="code", unique=True)],
    "offers": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "users": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True)],
    "reviews": [IndexModel([("product_id", ASCENDING), ("user_id", ASCENDING)], name="product_user", unique=True),
                IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "files": [IndexModel([("storage_path", ASCENDING)], name="storage_path")],
    "stock_alerts": [IndexModel([("user_id", ASCENDING), ("product_id", ASCENDING), ("ml", ASCENDING)], name="user_product_ml", unique=True),
                     IndexModel([("status", ASCENDING), ("created_at", ASCENDING)], name="status_created")],
    "cron_runs": [IndexModel([("run_id", ASCENDING)], name="run_id", unique=True)],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


app = FastAPI()
api = APIRouter(prefix="/api")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


_bg_tasks: set = set()


def background(coro) -> None:
    task = asyncio.create_task(coro)
    _bg_tasks.add(task)
    task.add_done_callback(_bg_tasks.discard)


def email_later(coro, order_id: str, flag: str) -> None:
    background(order_emails.run_safely(coro, db, order_id, flag))


def today() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def window_active(start, end) -> bool:
    t = today()
    return (not start or start <= t) and (not end or t <= end)


# ---------------- Auth / roles ----------------
ROLES = ["admin", "member"]
DEFAULT_ROLE = "member"
ENV = "live" if os.environ.get("CLERK_PUBLISHABLE_KEY", "").startswith("pk_live_") else "preview"
IN_ENV = {"env": {"$in": [ENV, None]}}


def effective_role(role) -> str:
    return role if role in ROLES else DEFAULT_ROLE


def _clerk_profile(user_id: str) -> dict:
    admins = {e.strip().lower() for e in os.environ.get("ADMIN_EMAIL", "").split(",") if e.strip()}
    r = requests.get(f"https://api.clerk.com/v1/users/{user_id}", timeout=10,
                     headers={"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "emergent-app"})
    r.raise_for_status()
    data = r.json()
    emails = data.get("email_addresses") or []
    primary = next((e for e in emails if e["id"] == data.get("primary_email_address_id")), emails[0] if emails else {})
    is_admin = any(e["email_address"].lower() in admins and (e.get("verification") or {}).get("status") == "verified" for e in emails)
    name = " ".join(x for x in [data.get("first_name"), data.get("last_name")] if x)
    return {"email": primary.get("email_address", ""), "name": name, "is_admin": is_admin}


async def current_member(user: dict = Depends(require_user)) -> dict:
    uid = user["user_id"]
    member = await db.users.find_one({"user_id": uid}, {"_id": 0})
    if member is None or not member.get("role"):
        prof = await run_in_threadpool(_clerk_profile, uid)
        role = "admin" if prof["is_admin"] else DEFAULT_ROLE
        member = await db.users.find_one_and_update(
            {"user_id": uid},
            {"$set": {"role": role, "email": prof["email"], "name": prof["name"]},
             "$setOnInsert": {"user_id": uid, "cart": [], "created_at": now_iso()}},
            upsert=True, projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    if member.get("env") != ENV:
        await db.users.update_one({"user_id": uid}, {"$set": {"env": ENV}})
    return {**member, "env": ENV, "role": effective_role(member["role"])}


async def require_admin(member: dict = Depends(current_member)) -> dict:
    if member["role"] != "admin":
        raise HTTPException(403, "Not allowed")
    return member


# ---------------- Pricing ----------------
async def get_settings() -> dict:
    return await db.settings.find_one({"id": "store"}, {"_id": 0}) or {}


BESTSELLER_COUNT = 4
LOW_STOCK_MAX = 5


async def with_bestsellers(settings: dict) -> dict:
    top = await db.products.find({"hidden": {"$ne": True}, "sold": {"$gt": 0}}, {"_id": 0, "id": 1}).sort(
        [("sold", -1), ("created_at", 1)]).to_list(BESTSELLER_COUNT)
    picks = await db.products.find({"hidden": {"$ne": True}, "bestseller_pick": True}, {"_id": 0, "id": 1}).to_list(500)
    return {**settings, "bestsellers": {t["id"] for t in top + picks}}


def price_product(p: dict, settings: dict) -> dict:
    prod_active = window_active(p.get("sale_start"), p.get("sale_end"))
    prod_pct = (p.get("discount_percent") or 0) if prod_active else 0
    cat = (settings.get("category_discounts") or {}).get(p.get("category")) or {}
    cat_pct = (cat.get("percent") or 0) if window_active(cat.get("start"), cat.get("end")) else 0
    pct = max(prod_pct, cat_pct)
    sizes = []
    for s in p.get("sizes", []):
        base = s["price"]
        cands = [base, round(base * (1 - pct / 100))]
        if s.get("sale_price") and prod_active:
            cands.append(s["sale_price"])
        final = min(cands)
        sizes.append({**s, "final_price": final, "off_percent": round((base - final) * 100 / base) if base else 0})
    out = {**p, "sizes": sizes, "bestseller": p.get("id") in settings.get("bestsellers", ())}
    if sizes:
        cheapest = min(sizes, key=lambda x: x["final_price"])
        out.update(min_price=cheapest["price"], min_final=cheapest["final_price"],
                   max_off=max(x["off_percent"] for x in sizes), in_stock=any(x["stock"] > 0 for x in sizes))
    else:
        out.update(min_price=0, min_final=0, max_off=0, in_stock=False)
    left = sum(max(x["stock"], 0) for x in sizes)
    low = min((x for x in sizes if 0 < x["stock"] <= LOW_STOCK_MAX), key=lambda x: x["stock"], default=None)
    out["low_stock"] = left if 0 < left <= LOW_STOCK_MAX else 0
    out["low_stock_size"] = {"ml": low["ml"], "left": low["stock"]} if low and not out["low_stock"] else None
    out["on_sale"] = out["max_off"] > 0
    return out


class CartItem(BaseModel):
    product_id: str
    ml: int
    qty: int = Field(ge=1, le=20)


def fmt_inr(v) -> str:
    return f"₹{int(v):,}"


async def validate_coupon(code: str, subtotal: int, eligible: int, user_id: Optional[str]):
    c = await db.coupons.find_one({"code": code.strip().upper()}, {"_id": 0})
    if not c or not c.get("active"):
        return None, "This code isn't valid."
    if c.get("expires_at") and today() > c["expires_at"]:
        return None, "This code has expired."
    if c.get("usage_limit") and c.get("used_count", 0) >= c["usage_limit"]:
        return None, "This code has reached its usage limit."
    if c.get("min_order") and subtotal < c["min_order"]:
        return None, f"Add {fmt_inr(c['min_order'] - subtotal)} more to use this code (minimum order {fmt_inr(c['min_order'])})."
    if eligible <= 0:
        return None, "This code isn't valid on sale items."
    if c.get("once_per_user") and user_id:
        used = await db.orders.find_one({"user_id": user_id, "coupon_code": c["code"], "payment_status": "paid"})
        if used:
            return None, "You've already used this code."
    disc = round(eligible * c["value"] / 100) if c["type"] == "percent" else min(int(c["value"]), eligible)
    return {**c, "discount": disc}, None


async def build_quote(items: List[CartItem], coupon_code: Optional[str], user_id: Optional[str] = None) -> dict:
    settings = await get_settings()
    lines, issues = [], []
    for it in items[:50]:
        p = await db.products.find_one({"id": it.product_id, "hidden": {"$ne": True}}, {"_id": 0})
        if not p:
            issues.append("An item in your bag is no longer available.")
            continue
        pp = price_product(p, settings)
        size = next((s for s in pp["sizes"] if s["ml"] == it.ml), None)
        if not size:
            issues.append(f"{p['name']} {it.ml} ml is no longer available.")
            continue
        qty = it.qty
        if size["stock"] < qty:
            issues.append(f"Only {size['stock']} left of {p['name']} {it.ml} ml.")
            qty = size["stock"]
        if qty <= 0:
            continue
        lines.append({"product_id": p["id"], "slug": p["slug"], "name": p["name"], "category": p["category"], "ml": it.ml,
                      "qty": qty, "unit_price": size["final_price"], "original_price": size["price"],
                      "on_sale": size["off_percent"] > 0,
                      "stock_left": size["stock"] if size["stock"] <= LOW_STOCK_MAX else None, "image": (p.get("images") or [""])[0],
                      "line_total": size["final_price"] * qty})
    subtotal = sum(line["line_total"] for line in lines)
    original = sum(line["original_price"] * line["qty"] for line in lines)
    coupon, coupon_error, discount = None, None, 0
    if coupon_code and coupon_code.strip() and lines:
        c = await db.coupons.find_one({"code": coupon_code.strip().upper()}, {"_id": 0, "exclude_sale": 1})
        eligible = sum(line["line_total"] for line in lines if not (c and c.get("exclude_sale") and line["on_sale"]))
        coupon, coupon_error = await validate_coupon(coupon_code, subtotal, eligible, user_id)
        discount = coupon["discount"] if coupon else 0
    after = subtotal - discount
    threshold = settings.get("free_shipping_threshold") or 0
    shipping = 0 if not lines or after >= threshold else (settings.get("shipping_fee") or 0)
    return {"lines": lines, "issues": issues, "subtotal": subtotal, "original_subtotal": original,
            "sale_savings": original - subtotal, "coupon_code": coupon["code"] if coupon else None,
            "coupon_discount": discount, "coupon_error": coupon_error, "shipping": shipping,
            "free_shipping_threshold": threshold, "total": after + shipping,
            "total_savings": original - subtotal + discount}


# ---------------- Public storefront ----------------
@api.get("/")
async def root():
    return {"message": "Irish Perfumes API"}


@api.get("/store")
async def store_info():
    s = await get_settings()
    msgs = s.get("announcements") or ([{"text": s["announcement"], "end": s.get("announcement_end")}] if s.get("announcement") else [])
    live = [m for m in msgs if m.get("text") and (not m.get("end") or today() <= m["end"])]
    codes = [c["code"] for c in await db.coupons.find({"active": True}, {"_id": 0, "code": 1, "expires_at": 1, "usage_limit": 1, "used_count": 1}).to_list(500)
             if not (c.get("expires_at") and today() > c["expires_at"]) and not (c.get("usage_limit") and c.get("used_count", 0) >= c["usage_limit"])]

    def code_in(text):
        return next((c for c in codes if re.search(rf"(?<![A-Za-z0-9_-]){re.escape(c)}(?![A-Za-z0-9_-])", text, re.I)), "")

    live = [{"text": m["text"], "end": m.get("end"), "code": code_in(m["text"]),
             "href": await banner_href(m) if m.get("link_type") and m.get("link_type") != "none" else ""} for m in live]
    ann = live[0]["text"] if live else ""
    end = live[0].get("end") if live else None
    return {"announcement": ann, "announcement_end": end, "announcements": live, "shipping_fee": s.get("shipping_fee", 0),
            "free_shipping_threshold": s.get("free_shipping_threshold", 0),
            "category_discounts": {k: v for k, v in (s.get("category_discounts") or {}).items()
                                   if v.get("percent") and window_active(v.get("start"), v.get("end"))}}


@api.get("/products")
async def list_products(category: Optional[str] = None, family: Optional[str] = None, q: Optional[str] = None,
                        min_price: Optional[int] = None, max_price: Optional[int] = None,
                        sort: str = "newest", on_sale: bool = False, featured: bool = False, bestseller: bool = False,
                        limit: int = Query(100, ge=1, le=200)):
    query: dict = {"hidden": {"$ne": True}}
    if category:
        query["category"] = {"$in": category.split(",")}
    if family:
        query["family"] = {"$in": family.split(",")}
    if featured:
        query["featured"] = True
    if q:
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"name": rx}, {"notes.top": rx}, {"notes.heart": rx}, {"notes.base": rx}, {"family": rx}]
    settings = await with_bestsellers(await get_settings())
    items = [price_product(p, settings) for p in await db.products.find(query, {"_id": 0}).to_list(500)]
    if on_sale:
        items = [p for p in items if p["on_sale"]]
    if bestseller:
        items = [p for p in items if p["bestseller"]]
    if min_price is not None:
        items = [p for p in items if p["min_final"] >= min_price]
    if max_price is not None:
        items = [p for p in items if p["min_final"] <= max_price]
    keys = {"price_asc": (lambda p: p["min_final"], False), "price_desc": (lambda p: p["min_final"], True),
            "popular": (lambda p: p.get("sold", 0), True), "newest": (lambda p: p.get("created_at", ""), True)}
    fn, rev = keys.get(sort, keys["newest"])
    items.sort(key=fn, reverse=rev)
    return items[:limit]


@api.get("/products/{slug}")
async def get_product(slug: str):
    p = await db.products.find_one({"slug": slug, "hidden": {"$ne": True}}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Perfume not found")
    settings = await with_bestsellers(await get_settings())
    rel = await db.products.find({"hidden": {"$ne": True}, "id": {"$ne": p["id"]},
                                  "$or": [{"category": p["category"]}, {"family": p["family"]}]}, {"_id": 0}).to_list(8)
    return {"product": price_product(p, settings), "related": [price_product(r, settings) for r in rel[:4]]}


# ---------------- Home banners ----------------
async def banner_href(b: dict) -> str:
    t, v = b.get("link_type"), b.get("link_value") or ""
    if t == "offer":
        o = await db.offers.find_one({"id": v, "active": True, "deleted": {"$ne": True}}, {"_id": 0})
        if not o or (o.get("end_date") and o["end_date"] < today()):
            return "/offers"
        t, v = o.get("link_type"), o.get("link_value") or ""
    return {"sale": "/offers#sale", "category": f"/shop?category={v}", "product": f"/product/{v}"}.get(t, "/shop")


@api.get("/banners")
async def public_banners():
    items = await db.banners.find({"active": True, "deleted": {"$ne": True}}, {"_id": 0}).sort("sort", 1).to_list(50)
    items = [b for b in items if window_active(b.get("start_date"), b.get("end_date"))][:20]
    return [{"id": b["id"], "image": b["image"], "mobile_image": b.get("mobile_image") or "", "alt": b.get("alt") or "",
             "href": await banner_href(b)} for b in items]


@api.get("/offers")
async def public_offers(home: bool = False):
    q: dict = {"active": True}
    if home:
        q["show_home"] = True
    offers = await db.offers.find(q, {"_id": 0}).sort("sort", 1).to_list(50)
    return [o for o in offers if not o.get("end_date") or o["end_date"] >= today()]


class QuoteIn(BaseModel):
    items: List[CartItem]
    coupon_code: Optional[str] = None


@api.post("/cart/quote")
async def cart_quote(body: QuoteIn):
    return await build_quote(body.items, body.coupon_code)


@api.get("/images/{path:path}")
async def serve_image(path: str):
    rec = await db.files.find_one({"storage_path": path, "is_deleted": False}, {"_id": 0})
    if not rec:
        raise HTTPException(404, "Image not found")
    try:
        data, ctype = await run_in_threadpool(get_object, path)
    except requests.HTTPError:
        raise HTTPException(404, "Image not found")
    return Response(content=data, media_type=rec.get("content_type", ctype),
                    headers={"Cache-Control": "public, max-age=31536000, immutable"})


# ---------------- Account ----------------
@api.get("/me")
async def me(member: dict = Depends(current_member)):
    return {"user_id": member["user_id"], "role": member["role"], "email": member.get("email"), "name": member.get("name")}


class CartIn(BaseModel):
    items: List[CartItem]


@api.get("/me/cart")
async def get_cart(member: dict = Depends(current_member)):
    return {"items": member.get("cart") or []}


@api.put("/me/cart")
async def put_cart(body: CartIn, request: Request, member: dict = Depends(current_member)):
    items = [i.model_dump() for i in body.items[:50]]
    upd: dict = {"cart": items}
    if items != (member.get("cart") or []):
        upd["cart_updated_at"] = now_iso()
        if items:
            upd["cart_site_url"] = order_emails.safe_site(request.headers.get("origin"))
    await db.users.update_one({"user_id": member["user_id"]}, {"$set": upd})
    return {"items": items}


# ---------------- Wishlist ----------------
@api.get("/me/wishlist")
async def get_wishlist(member: dict = Depends(current_member)):
    ids = member.get("wishlist") or []
    settings = await with_bestsellers(await get_settings())
    prods = await db.products.find({"id": {"$in": ids}, "hidden": {"$ne": True}}, {"_id": 0}).to_list(200)
    by_id = {p["id"]: price_product(p, settings) for p in prods}
    return {"ids": ids, "items": [by_id[i] for i in reversed(ids) if i in by_id]}


@api.put("/me/wishlist/{product_id}")
async def add_wishlist(product_id: str, member: dict = Depends(current_member)):
    if not await db.products.find_one({"id": product_id, "hidden": {"$ne": True}}, {"_id": 1}):
        raise HTTPException(404, "Perfume not found")
    if len(member.get("wishlist") or []) >= 200:
        raise HTTPException(400, "Your wishlist is full.")
    await db.users.update_one({"user_id": member["user_id"]}, {"$addToSet": {"wishlist": product_id}})
    return {"ok": True}


@api.delete("/me/wishlist/{product_id}")
async def remove_wishlist(product_id: str, member: dict = Depends(current_member)):
    await db.users.update_one({"user_id": member["user_id"]}, {"$pull": {"wishlist": product_id}})
    return {"ok": True}


# ---------------- Reviews ----------------
class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    text: str = Field("", max_length=500)


def public_name(member: dict) -> str:
    parts = (member.get("name") or "").split()
    if parts:
        return parts[0] + (f" {parts[-1][0]}." if len(parts) > 1 else "")
    return "Verified buyer"


async def refresh_rating(product_id: str) -> None:
    agg = await db.reviews.aggregate([{"$match": {"product_id": product_id, "hidden": {"$ne": True}}},
                                      {"$group": {"_id": None, "avg": {"$avg": "$rating"}, "n": {"$sum": 1}}}]).to_list(1)
    avg, n = (round(agg[0]["avg"], 1), agg[0]["n"]) if agg else (0, 0)
    await db.products.update_one({"id": product_id}, {"$set": {"rating_avg": avg, "rating_count": n}})


async def product_by_slug(slug: str) -> dict:
    p = await db.products.find_one({"slug": slug, "hidden": {"$ne": True}}, {"_id": 0, "id": 1, "name": 1})
    if not p:
        raise HTTPException(404, "Perfume not found")
    return p


@api.get("/products/{slug}/reviews")
async def product_reviews(slug: str):
    p = await product_by_slug(slug)
    items = await db.reviews.find({"product_id": p["id"], "hidden": {"$ne": True}},
                                  {"_id": 0, "user_id": 0}).sort("created_at", -1).to_list(200)
    dist = {str(i): sum(1 for r in items if r["rating"] == i) for i in range(1, 6)}
    avg = round(sum(r["rating"] for r in items) / len(items), 1) if items else 0
    return {"average": avg, "count": len(items), "distribution": dist, "items": items}


@api.get("/products/{slug}/my-review")
async def my_review(slug: str, member: dict = Depends(current_member)):
    p = await product_by_slug(slug)
    bought = await db.orders.find_one({"user_id": member["user_id"], "payment_status": "paid",
                                       "status": {"$ne": "cancelled"}, "items.product_id": p["id"]}, {"_id": 1})
    mine = await db.reviews.find_one({"product_id": p["id"], "user_id": member["user_id"]}, {"_id": 0, "user_id": 0})
    return {"can_review": bool(bought), "review": mine}


@api.post("/products/{slug}/reviews")
async def write_review(slug: str, body: ReviewIn, member: dict = Depends(current_member)):
    p = await product_by_slug(slug)
    bought = await db.orders.find_one({"user_id": member["user_id"], "payment_status": "paid",
                                       "status": {"$ne": "cancelled"}, "items.product_id": p["id"]}, {"_id": 1})
    if not bought:
        raise HTTPException(403, "Only shoppers who bought this perfume can review it.")
    existing = await db.reviews.find_one({"product_id": p["id"], "user_id": member["user_id"]}, {"_id": 0})
    if existing and existing.get("updated_at", "") > (datetime.now(timezone.utc) - timedelta(seconds=20)).isoformat():
        raise HTTPException(429, "Please wait a moment before editing your review again.")
    doc = {"rating": body.rating, "text": body.text.strip(), "name": public_name(member), "updated_at": now_iso()}
    await db.reviews.update_one({"product_id": p["id"], "user_id": member["user_id"]},
                                {"$set": doc, "$setOnInsert": {"id": str(uuid.uuid4()), "product_id": p["id"],
                                                              "product_name": p["name"], "user_id": member["user_id"],
                                                              "hidden": False, "created_at": now_iso()}}, upsert=True)
    await refresh_rating(p["id"])
    return await db.reviews.find_one({"product_id": p["id"], "user_id": member["user_id"]}, {"_id": 0, "user_id": 0})


# ---------------- Back-in-stock alerts ----------------
class AlertIn(BaseModel):
    product_id: str
    ml: int


@api.get("/me/stock-alerts")
async def my_stock_alerts(member: dict = Depends(current_member)):
    return await db.stock_alerts.find({"user_id": member["user_id"], "status": "pending"},
                                      {"_id": 0, "product_id": 1, "ml": 1}).to_list(200)


@api.put("/me/stock-alerts")
async def add_stock_alert(body: AlertIn, request: Request, member: dict = Depends(current_member)):
    p = await db.products.find_one({"id": body.product_id, "hidden": {"$ne": True}}, {"_id": 0, "sizes": 1})
    size = next((s for s in (p or {}).get("sizes", []) if s["ml"] == body.ml), None)
    if not size:
        raise HTTPException(404, "Perfume not found")
    if size["stock"] > 0:
        raise HTTPException(400, "This size is in stock now.")
    if not member.get("email"):
        raise HTTPException(400, "Your account has no email address.")
    await db.stock_alerts.update_one(
        {"user_id": member["user_id"], "product_id": body.product_id, "ml": body.ml},
        {"$set": {"status": "pending", "email": member["email"], "attempts": 0, "created_at": now_iso(),
                  "site_url": order_emails.safe_site(request.headers.get("origin"))},
         "$setOnInsert": {"id": str(uuid.uuid4())}, "$inc": {"round": 1}}, upsert=True)
    return {"ok": True}


@api.delete("/me/stock-alerts/{product_id}/{ml}")
async def remove_stock_alert(product_id: str, ml: int, member: dict = Depends(current_member)):
    await db.stock_alerts.update_one({"user_id": member["user_id"], "product_id": product_id, "ml": ml, "status": "pending"},
                                     {"$set": {"status": "cancelled"}})
    return {"ok": True}


# ---------------- Scheduled notifications ----------------
REVIEW_DELAY_DAYS = 3
BAG_REMINDER_HOURS = 24
IST = timezone(timedelta(hours=5, minutes=30))
_notify_lock = asyncio.Lock()


async def process_stock_alerts(limit: int) -> int:
    sent = 0
    settings = await get_settings()
    async with _notify_lock:
        for a in await db.stock_alerts.find({"status": "pending"}, {"_id": 0}).sort("created_at", 1).to_list(500):
            if sent >= limit:
                break
            p = await db.products.find_one({"id": a["product_id"], "hidden": {"$ne": True}}, {"_id": 0})
            size = next((s for s in price_product(p, settings)["sizes"] if s["ml"] == a["ml"]), None) if p else None
            if not size or size["stock"] <= 0:
                continue
            try:
                await order_emails.send_back_in_stock(a, p, size["final_price"])
            except HTTPException as e:
                if e.status_code in (429, 503):
                    break
                failed = a.get("attempts", 0) + 1 >= 3
                await db.stock_alerts.update_one({"id": a["id"]}, {"$inc": {"attempts": 1}, **({"$set": {"status": "failed"}} if failed else {})})
                continue
            except Exception as exc:
                logger.warning("Back-in-stock email failed: %s", exc)
                await db.stock_alerts.update_one({"id": a["id"]}, {"$inc": {"attempts": 1}})
                continue
            await db.stock_alerts.update_one({"id": a["id"]}, {"$set": {"status": "sent", "sent_at": now_iso()}})
            sent += 1
    return sent


async def process_review_requests(limit: int) -> int:
    sent = 0
    cutoff = (datetime.now(timezone.utc) - timedelta(days=REVIEW_DELAY_DAYS)).isoformat()
    async with _notify_lock:
        orders = await db.orders.find({"status": "delivered", "delivered_at": {"$lte": cutoff},
                                       "emails.review_request": {"$exists": False}}, {"_id": 0}).sort("delivered_at", 1).to_list(100)
        for o in orders:
            if sent >= limit:
                break
            reviewed = {r["product_id"] async for r in db.reviews.find({"user_id": o["user_id"]}, {"product_id": 1})}
            todo, seen = [], set()
            for line in o["items"]:
                if line["product_id"] not in reviewed and line["product_id"] not in seen:
                    seen.add(line["product_id"])
                    todo.append({"name": line["name"], "slug": line["slug"]})
            if not todo:
                await db.orders.update_one({"id": o["id"]}, {"$set": {"emails.review_request": "skipped"}})
                continue
            try:
                await order_emails.send_review_request(o, todo)
            except HTTPException as e:
                if e.status_code in (429, 503):
                    break
                await db.orders.update_one({"id": o["id"]}, {"$set": {"emails.review_request": "failed"}})
                continue
            except Exception as exc:
                logger.warning("Review request email failed: %s", exc)
                continue
            await db.orders.update_one({"id": o["id"]}, {"$set": {"emails.review_request": "sent"}})
            sent += 1
    return sent


async def process_bag_reminders(limit: int) -> int:
    sent = 0
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=BAG_REMINDER_HOURS)).isoformat()
    recent = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    async with _notify_lock:
        users = await db.users.find({"cart.0": {"$exists": True}, "cart_updated_at": {"$lte": cutoff, "$gte": recent},
                                     "email": {"$nin": [None, ""]}, **IN_ENV}, {"_id": 0, "wishlist": 0}).to_list(200)
        for u in users:
            if sent >= limit:
                break
            if u.get("cart_reminded_for") == u["cart_updated_at"]:
                continue
            mark = {"$set": {"cart_reminded_for": u["cart_updated_at"]}}
            if await db.orders.find_one({"user_id": u["user_id"], "created_at": {"$gte": u["cart_updated_at"]}}, {"_id": 1}):
                await db.users.update_one({"user_id": u["user_id"]}, mark)
                continue
            quote = await build_quote([CartItem(**i) for i in u["cart"]], None)
            if not quote["lines"]:
                await db.users.update_one({"user_id": u["user_id"]}, mark)
                continue
            try:
                await order_emails.send_bag_reminder(u, quote)
            except HTTPException as e:
                if e.status_code in (429, 503):
                    break
                await db.users.update_one({"user_id": u["user_id"]}, mark)
                continue
            except Exception as exc:
                logger.warning("Bag reminder failed: %s", exc)
                continue
            await db.users.update_one({"user_id": u["user_id"]}, mark)
            sent += 1
    return sent


async def run_notifications(run_id: str) -> None:
    try:
        stock = await process_stock_alerts(6)
        reviews = bags = 0
        if 9 <= datetime.now(IST).hour < 21:
            reviews = await process_review_requests(max(0, 6 - stock))
            bags = await process_bag_reminders(max(0, 6 - stock - reviews))
        await db.cron_runs.update_one({"run_id": run_id}, {"$set": {"status": "done", "stock_sent": stock, "bags_sent": bags,
                                                                    "reviews_sent": reviews, "finished_at": now_iso()}})
    except Exception as exc:
        logger.error("Notification run %s failed: %s", run_id, exc)
        await db.cron_runs.update_one({"run_id": run_id}, {"$set": {"status": "error"}})


@api.post("/cron/notifications")
async def cron_notifications(request: Request):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    secret = os.environ.get("WEBHOOK_CRON_SECRET", "")
    auth = request.headers.get("authorization", "")
    token = auth[7:] if auth.lower().startswith("bearer ") else ""
    if not secret or not token or not hmac.compare_digest(token, secret):
        raise HTTPException(401, "Unauthorized")
    try:
        envelope = await request.json()
    except ValueError:
        raise HTTPException(400, "Invalid body")
    run_id = request.headers.get("x-webhook-id") or (envelope.get("run_id") if isinstance(envelope, dict) else None)
    if not run_id:
        raise HTTPException(400, "Missing run id")
    try:
        await db.cron_runs.insert_one({"run_id": str(run_id), "status": "queued", "created_at": now_iso()})
    except DuplicateKeyError:
        return Response(status_code=200, content='{"status":"duplicate"}', media_type="application/json")
    background(run_notifications(str(run_id)))
    return Response(status_code=202, content='{"status":"accepted"}', media_type="application/json")


# ---------------- Razorpay ----------------
RZ_API = "https://api.razorpay.com/v1"


def rz_keys():
    kid, sec = os.environ.get("RAZORPAY_KEY_ID"), os.environ.get("RAZORPAY_KEY_SECRET")
    if not kid or not sec:
        raise HTTPException(503, "Online payments are not set up yet. Please try again later.")
    return kid, sec


async def rz_request(method: str, path: str, json: Optional[dict] = None) -> dict:
    kid, sec = rz_keys()
    try:
        async with httpx.AsyncClient(timeout=20) as c:
            r = await c.request(method, f"{RZ_API}{path}", json=json, auth=(kid, sec))
    except httpx.HTTPError:
        raise HTTPException(502, "Couldn't reach the payment gateway. Please try again.")
    if r.status_code in (401, 403):
        logger.error("Razorpay auth failed (%s)", r.status_code)
        raise HTTPException(502, "Payment gateway rejected the store's keys. Please contact the store.")
    if r.status_code >= 400:
        logger.error("Razorpay error %s: %s", r.status_code, r.text[:300])
        raise HTTPException(502, "Payment gateway error. Please try again.")
    return r.json()


async def next_order_number() -> str:
    c = await db.counters.find_one_and_update({"id": "order"}, {"$inc": {"seq": 1}}, upsert=True,
                                              return_document=ReturnDocument.AFTER)
    return f"IP-{10000 + c['seq']}"


async def start_payment(order: dict) -> dict:
    kid, _ = rz_keys()
    rz = await rz_request("POST", "/orders", {"amount": int(order["total"]) * 100, "currency": "INR",
                                               "receipt": order["order_number"], "notes": {"order_id": order["id"]}})
    txn = {"id": str(uuid.uuid4()), "order_id": order["id"], "order_number": order["order_number"],
           "user_id": order["user_id"], "email": order["email"], "name": order["address"]["name"],
           "amount": order["total"], "currency": "INR", "razorpay_order_id": rz["id"], "razorpay_payment_id": None,
           "method": None, "method_detail": None, "status": "created", "failure_reason": None,
           "created_at": now_iso(), "updated_at": now_iso()}
    await db.transactions.insert_one(txn.copy())
    await db.orders.update_one({"id": order["id"]}, {"$set": {"razorpay_order_id": rz["id"]}})
    return {"order_id": order["id"], "order_number": order["order_number"], "razorpay_order_id": rz["id"],
            "amount": int(order["total"]) * 100, "currency": "INR", "key_id": kid, "name": order["address"]["name"],
            "email": order["email"], "contact": order["address"]["phone"]}


def method_detail(p: dict) -> str:
    m = p.get("method")
    if m == "card":
        card = p.get("card") or {}
        return f"{(card.get('network') or 'Card')} card ending {card.get('last4') or '••••'}"
    if m == "upi":
        return f"UPI{' · ' + p['vpa'] if p.get('vpa') else ''}"
    if m == "netbanking":
        return f"Net banking · {p.get('bank') or ''}".strip(" ·")
    if m == "wallet":
        return f"Wallet · {p.get('wallet') or ''}".strip(" ·")
    return (m or "").upper()


async def mark_paid(order: dict, rz_order_id: str, payment: dict) -> None:
    detail = method_detail(payment)
    pay = {"razorpay_payment_id": payment.get("id"), "razorpay_order_id": rz_order_id, "method": payment.get("method"),
           "method_detail": detail, "amount": (payment.get("amount") or 0) / 100, "paid_at": now_iso()}
    res = await db.orders.update_one({"id": order["id"], "payment_status": {"$ne": "paid"}},
                                     {"$set": {"payment_status": "paid", "status": "paid", "payment": pay,
                                               "razorpay_order_id": rz_order_id, "updated_at": now_iso()}})
    await db.transactions.update_one({"razorpay_order_id": rz_order_id},
                                     {"$set": {"status": "paid", "razorpay_payment_id": payment.get("id"),
                                               "method": payment.get("method"), "method_detail": detail,
                                               "failure_reason": None, "updated_at": now_iso()}})
    if res.modified_count:
        for line in order["items"]:
            await db.products.update_one({"id": line["product_id"]},
                                         {"$inc": {"sizes.$[s].stock": -line["qty"], "sold": line["qty"]}},
                                         array_filters=[{"s.ml": line["ml"]}])
        if order.get("coupon_code"):
            await db.coupons.update_one({"code": order["coupon_code"]}, {"$inc": {"used_count": 1}})
        fresh = await db.orders.find_one({"id": order["id"]}, {"_id": 0})
        email_later(order_emails.send_order_confirmation(fresh), fresh["id"], "confirmation")
        email_later(order_emails.send_admin_alert(fresh), fresh["id"], "admin_alert")


async def mark_failed(order_id: str, rz_order_id: str, payment_id: Optional[str], reason: str,
                      method: Optional[str] = None, detail: Optional[str] = None) -> None:
    upd = {"status": "failed", "failure_reason": reason[:300], "updated_at": now_iso()}
    if payment_id:
        upd["razorpay_payment_id"] = payment_id
    if method:
        upd.update(method=method, method_detail=detail)
    await db.transactions.update_one({"razorpay_order_id": rz_order_id, "status": {"$ne": "paid"}}, {"$set": upd})
    await db.orders.update_one({"id": order_id, "payment_status": {"$ne": "paid"}},
                               {"$set": {"payment_status": "failed", "status": "payment_failed", "updated_at": now_iso()}})


class Address(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    phone: str = Field(pattern=r"^[6-9]\d{9}$")
    line1: str = Field(min_length=3, max_length=160)
    line2: str = Field("", max_length=160)
    city: str = Field(min_length=2, max_length=60)
    state: str = Field(min_length=2, max_length=60)
    pincode: str = Field(pattern=r"^\d{6}$")


class CheckoutIn(BaseModel):
    items: List[CartItem]
    coupon_code: Optional[str] = None
    address: Address


@api.post("/checkout/quote")
async def checkout_quote(body: QuoteIn, member: dict = Depends(current_member)):
    return await build_quote(body.items, body.coupon_code, member["user_id"])


@api.post("/checkout/create")
async def checkout_create(body: CheckoutIn, request: Request, member: dict = Depends(current_member)):
    rz_keys()
    quote = await build_quote(body.items, body.coupon_code, member["user_id"])
    if not quote["lines"]:
        raise HTTPException(400, "Your bag is empty.")
    if quote["issues"]:
        raise HTTPException(400, " ".join(quote["issues"]))
    if body.coupon_code and quote["coupon_error"]:
        raise HTTPException(400, quote["coupon_error"])
    order = {"id": str(uuid.uuid4()), "order_number": await next_order_number(), "user_id": member["user_id"],
             "email": member.get("email", ""), "items": quote["lines"], "subtotal": quote["subtotal"],
             "original_subtotal": quote["original_subtotal"], "sale_savings": quote["sale_savings"],
             "coupon_code": quote["coupon_code"], "coupon_discount": quote["coupon_discount"],
             "shipping": quote["shipping"], "total": quote["total"], "address": body.address.model_dump(),
             "status": "pending_payment", "payment_status": "pending", "payment": None,
             "site_url": order_emails.safe_site(request.headers.get("origin")),
             "created_at": now_iso(), "updated_at": now_iso(), "env": ENV}
    await db.orders.insert_one(order.copy())
    return await start_payment(order)


class VerifyIn(BaseModel):
    order_id: str
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


@api.post("/checkout/verify")
async def checkout_verify(body: VerifyIn, member: dict = Depends(current_member)):
    _, sec = rz_keys()
    order = await db.orders.find_one({"id": body.order_id, "user_id": member["user_id"]}, {"_id": 0})
    txn = await db.transactions.find_one({"razorpay_order_id": body.razorpay_order_id, "order_id": body.order_id})
    if not order or not txn:
        raise HTTPException(404, "Order not found")
    expected = hmac.new(sec.encode(), f"{body.razorpay_order_id}|{body.razorpay_payment_id}".encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, body.razorpay_signature):
        await mark_failed(order["id"], body.razorpay_order_id, body.razorpay_payment_id, "Payment signature could not be verified")
        raise HTTPException(400, "We couldn't verify this payment. If money was deducted, it will be refunded by your bank.")
    payment = await rz_request("GET", f"/payments/{body.razorpay_payment_id}")
    if payment.get("order_id") != body.razorpay_order_id or payment.get("status") not in ("captured", "authorized"):
        raise HTTPException(400, "Payment is not complete yet.")
    await mark_paid(order, body.razorpay_order_id, payment)
    return {"ok": True, "order_id": order["id"]}


class FailedIn(BaseModel):
    order_id: str
    razorpay_order_id: str
    razorpay_payment_id: Optional[str] = None
    reason: str = "Payment failed"


@api.post("/checkout/failed")
async def checkout_failed(body: FailedIn, member: dict = Depends(current_member)):
    order = await db.orders.find_one({"id": body.order_id, "user_id": member["user_id"]}, {"_id": 0, "id": 1})
    if not order:
        raise HTTPException(404, "Order not found")
    await mark_failed(body.order_id, body.razorpay_order_id, body.razorpay_payment_id, body.reason)
    return {"ok": True}


@api.post("/orders/{order_id}/retry")
async def retry_payment(order_id: str, member: dict = Depends(current_member)):
    order = await db.orders.find_one({"id": order_id, "user_id": member["user_id"]}, {"_id": 0})
    if not order:
        raise HTTPException(404, "Order not found")
    if order["payment_status"] == "paid" or order["status"] == "cancelled":
        raise HTTPException(400, "This order can't be paid again.")
    for line in order["items"]:
        p = await db.products.find_one({"id": line["product_id"]}, {"_id": 0, "sizes": 1, "name": 1})
        size = next((s for s in (p or {}).get("sizes", []) if s["ml"] == line["ml"]), None)
        if not size or size["stock"] < line["qty"]:
            raise HTTPException(400, f"{line['name']} {line['ml']} ml is out of stock now.")
    return await start_payment(order)


@api.post("/razorpay/webhook")
async def razorpay_webhook(request: Request):
    secret = os.environ.get("RAZORPAY_WEBHOOK_SECRET")
    raw = await request.body()
    sig = request.headers.get("x-razorpay-signature", "")
    if not secret or not hmac.compare_digest(hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest(), sig):
        raise HTTPException(400, "Invalid signature")
    evt = await request.json()
    event = evt.get("event", "")
    pay = ((evt.get("payload") or {}).get("payment") or {}).get("entity") or {}
    rz_order_id = pay.get("order_id")
    txn = await db.transactions.find_one({"razorpay_order_id": rz_order_id}, {"_id": 0}) if rz_order_id else None
    if not txn:
        return {"ok": True}
    order = await db.orders.find_one({"id": txn["order_id"]}, {"_id": 0})
    if event in ("payment.captured", "order.paid") or (event == "payment.authorized"):
        await mark_paid(order, rz_order_id, pay)
    elif event == "payment.failed":
        await mark_failed(order["id"], rz_order_id, pay.get("id"),
                          pay.get("error_description") or pay.get("error_reason") or "Payment failed",
                          pay.get("method"), method_detail(pay))
    return {"ok": True}


# ---------------- Shopper orders ----------------
@api.get("/orders")
async def my_orders(member: dict = Depends(current_member)):
    return await db.orders.find({"user_id": member["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)


@api.get("/orders/{order_id}")
async def my_order(order_id: str, member: dict = Depends(current_member)):
    order = await db.orders.find_one({"id": order_id, "user_id": member["user_id"]}, {"_id": 0})
    if not order:
        raise HTTPException(404, "Order not found")
    attempts = await db.transactions.find({"order_id": order_id}, {"_id": 0, "user_id": 0}).sort("created_at", -1).to_list(50)
    return {**order, "attempts": attempts}


# ---------------- Admin ----------------
admin = APIRouter(prefix="/api/admin", dependencies=[Depends(require_admin)])


class SizeIn(BaseModel):
    ml: int = Field(ge=1, le=1000)
    price: int = Field(ge=1)
    sale_price: Optional[int] = Field(None, ge=1)
    stock: int = Field(ge=0)


class NotesIn(BaseModel):
    top: List[str] = []
    heart: List[str] = []
    base: List[str] = []


class ProductIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    category: Literal["men", "women", "unisex"]
    family: Literal["floral", "woody", "citrus", "oriental", "fresh"]
    description: str = ""
    notes: NotesIn = NotesIn()
    images: List[str] = []
    sizes: List[SizeIn] = Field(min_length=1)
    featured: bool = False
    bestseller_pick: bool = False
    hidden: bool = False
    discount_percent: int = Field(0, ge=0, le=90)
    sale_start: Optional[str] = None
    sale_end: Optional[str] = None


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-") or "perfume"


@admin.get("/products")
async def admin_products():
    settings = await with_bestsellers(await get_settings())
    return [price_product(p, settings) for p in await db.products.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)]


@admin.post("/products")
async def admin_create_product(body: ProductIn):
    slug = slugify(body.name)
    if await db.products.find_one({"slug": slug}):
        slug = f"{slug}-{uuid.uuid4().hex[:4]}"
    doc = {**body.model_dump(), "id": str(uuid.uuid4()), "slug": slug, "sold": 0, "created_at": now_iso()}
    await db.products.insert_one(doc.copy())
    return doc


@admin.put("/products/{pid}")
async def admin_update_product(pid: str, body: ProductIn):
    before = await db.products.find_one({"id": pid}, {"_id": 0, "sizes": 1})
    res = await db.products.find_one_and_update({"id": pid}, {"$set": body.model_dump()}, projection={"_id": 0},
                                                return_document=ReturnDocument.AFTER)
    if not res:
        raise HTTPException(404, "Product not found")
    was_out = {s["ml"] for s in (before or {}).get("sizes", []) if s["stock"] <= 0}
    if any(s["stock"] > 0 and s["ml"] in was_out for s in res["sizes"]) and not res.get("hidden"):
        background(process_stock_alerts(8))
    return res


class StockIn(BaseModel):
    ml: int
    stock: int = Field(ge=0, le=100000)


@admin.put("/products/{pid}/stock")
async def admin_set_stock(pid: str, body: StockIn):
    before = await db.products.find_one({"id": pid, "sizes.ml": body.ml}, {"_id": 0, "sizes": 1, "hidden": 1})
    if not before:
        raise HTTPException(404, "That perfume size was not found")
    await db.products.update_one({"id": pid}, {"$set": {"sizes.$[s].stock": body.stock}}, array_filters=[{"s.ml": body.ml}])
    was = next(s["stock"] for s in before["sizes"] if s["ml"] == body.ml)
    if was <= 0 < body.stock and not before.get("hidden"):
        background(process_stock_alerts(8))
    return {"id": pid, "ml": body.ml, "stock": body.stock}


MIME_TYPES = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp", "gif": "image/gif"}


@admin.post("/upload")
async def admin_upload(file: UploadFile = File(...), member: dict = Depends(require_admin)):
    data = await file.read()
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(413, "Image is too large (max 8 MB).")
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in (file.filename or "") else ""
    if ext not in MIME_TYPES:
        raise HTTPException(400, "Please upload a JPG, PNG, WEBP or GIF image.")
    path = f"{APP_NAME}/products/{uuid.uuid4()}.{ext}"
    try:
        result = await run_in_threadpool(put_object, path, data, MIME_TYPES[ext])
    except requests.HTTPError as e:
        code = e.response.status_code if e.response is not None else 500
        msg = {402: "Storage is out of credits.", 439: "Storage quota reached.", 403: "Storage access is turned off."}.get(code, "Upload failed. Please try again.")
        raise HTTPException(502, msg)
    await db.files.insert_one({"id": str(uuid.uuid4()), "owner_id": member["user_id"], "storage_path": result["path"],
                               "original_filename": file.filename, "content_type": MIME_TYPES[ext],
                               "size": result.get("size"), "is_deleted": False, "created_at": now_iso()})
    return {"url": f"/api/images/{result['path']}"}


class CatDisc(BaseModel):
    percent: int = Field(0, ge=0, le=90)
    start: Optional[str] = None
    end: Optional[str] = None


class AnnouncementIn(BaseModel):
    text: str = Field(min_length=1, max_length=200)
    end: Optional[str] = None
    link_type: Literal["none", "shop", "sale", "category", "product", "offer"] = "none"
    link_value: str = Field("", max_length=200)


class SettingsIn(BaseModel):
    announcement: str = Field("", max_length=200)
    announcement_end: Optional[str] = None
    announcements: List[AnnouncementIn] = Field(default_factory=list, max_length=10)
    shipping_fee: int = Field(ge=0)
    free_shipping_threshold: int = Field(ge=0)
    category_discounts: dict[Literal["men", "women", "unisex"], CatDisc]


@admin.get("/settings")
async def admin_get_settings():
    return await get_settings()


@admin.put("/settings")
async def admin_put_settings(body: SettingsIn):
    await db.settings.update_one({"id": "store"}, {"$set": body.model_dump()}, upsert=True)
    return await get_settings()


class CouponIn(BaseModel):
    code: str = Field(min_length=3, max_length=24, pattern=r"^[A-Za-z0-9_-]+$")
    type: Literal["percent", "flat"]
    value: int = Field(ge=1)
    min_order: Optional[int] = Field(None, ge=0)
    expires_at: Optional[str] = None
    usage_limit: Optional[int] = Field(None, ge=1)
    once_per_user: bool = False
    exclude_sale: bool = False
    active: bool = True


@admin.get("/coupons")
async def admin_coupons():
    return await db.coupons.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


@admin.post("/coupons")
async def admin_create_coupon(body: CouponIn):
    if body.type == "percent" and body.value > 90:
        raise HTTPException(400, "Percent off can be at most 90.")
    code = body.code.upper()
    if await db.coupons.find_one({"code": code}):
        raise HTTPException(400, "A coupon with this code already exists.")
    doc = {**body.model_dump(), "code": code, "id": str(uuid.uuid4()), "used_count": 0, "created_at": now_iso()}
    await db.coupons.insert_one(doc.copy())
    return doc


@admin.put("/coupons/{cid}")
async def admin_update_coupon(cid: str, body: CouponIn):
    data = {**body.model_dump(), "code": body.code.upper()}
    if await db.coupons.find_one({"code": data["code"], "id": {"$ne": cid}}):
        raise HTTPException(400, "A coupon with this code already exists.")
    res = await db.coupons.find_one_and_update({"id": cid}, {"$set": data}, projection={"_id": 0},
                                               return_document=ReturnDocument.AFTER)
    if not res:
        raise HTTPException(404, "Coupon not found")
    return res


class OfferIn(BaseModel):
    title: str = Field(min_length=2, max_length=80)
    text: str = Field("", max_length=200)
    image: str = ""
    link_type: Literal["shop", "sale", "category", "product"] = "shop"
    link_value: str = ""
    end_date: Optional[str] = None
    show_home: bool = True
    active: bool = True
    sort: int = 0


class BannerIn(BaseModel):
    image: str = Field(min_length=1)
    mobile_image: str = ""
    alt: str = Field("", max_length=160)
    link_type: Literal["shop", "sale", "category", "product", "offer"] = "shop"
    link_value: str = ""
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    active: bool = True
    sort: int = 0


@admin.get("/banners")
async def admin_banners():
    return await db.banners.find({"deleted": {"$ne": True}}, {"_id": 0}).sort("sort", 1).to_list(100)


@admin.post("/banners")
async def admin_create_banner(body: BannerIn):
    doc = {**body.model_dump(), "id": str(uuid.uuid4()), "created_at": now_iso()}
    await db.banners.insert_one(doc.copy())
    return doc


@admin.put("/banners/{bid}")
async def admin_update_banner(bid: str, body: BannerIn):
    res = await db.banners.find_one_and_update({"id": bid}, {"$set": body.model_dump()}, projection={"_id": 0},
                                               return_document=ReturnDocument.AFTER)
    if not res:
        raise HTTPException(404, "Banner not found")
    return res


@admin.delete("/banners/{bid}")
async def admin_delete_banner(bid: str):
    await db.banners.update_one({"id": bid}, {"$set": {"deleted": True, "active": False}})
    return {"ok": True}


@admin.get("/offers")
async def admin_offers():
    return await db.offers.find({"deleted": {"$ne": True}}, {"_id": 0}).sort("sort", 1).to_list(200)


@admin.post("/offers")
async def admin_create_offer(body: OfferIn):
    doc = {**body.model_dump(), "id": str(uuid.uuid4()), "created_at": now_iso()}
    await db.offers.insert_one(doc.copy())
    return doc


@admin.put("/offers/{oid}")
async def admin_update_offer(oid: str, body: OfferIn):
    res = await db.offers.find_one_and_update({"id": oid}, {"$set": body.model_dump()}, projection={"_id": 0},
                                              return_document=ReturnDocument.AFTER)
    if not res:
        raise HTTPException(404, "Offer not found")
    return res


@admin.delete("/offers/{oid}")
async def admin_delete_offer(oid: str):
    await db.offers.update_one({"id": oid}, {"$set": {"deleted": True, "active": False}})
    return {"ok": True}


@admin.get("/orders")
async def admin_orders(status: Optional[str] = None):
    q = {"status": status} if status else {}
    return await db.orders.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)


class StatusIn(BaseModel):
    status: Literal["paid", "shipped", "delivered", "cancelled"]


@admin.patch("/orders/{oid}/status")
async def admin_order_status(oid: str, body: StatusIn):
    order = await db.orders.find_one({"id": oid}, {"_id": 0})
    if not order:
        raise HTTPException(404, "Order not found")
    if body.status != "cancelled" and order["payment_status"] != "paid":
        raise HTTPException(400, "Only paid orders can be shipped or delivered.")
    upd = {"status": body.status, "updated_at": now_iso()}
    if body.status == "delivered" and order["status"] != "delivered":
        upd["delivered_at"] = now_iso()
    await db.orders.update_one({"id": oid}, {"$set": upd})
    if body.status != order["status"] and body.status in order_emails.STATUS_COPY:
        email_later(order_emails.send_status_update(order, body.status), oid, body.status)
    return {**order, "status": body.status}


@admin.get("/dashboard")
async def admin_dashboard():
    paid = await db.orders.find({"payment_status": "paid", "status": {"$ne": "cancelled"}}, {"_id": 0, "total": 1}).to_list(10000)
    products = await db.products.find({}, {"_id": 0, "id": 1, "name": 1, "sizes": 1, "slug": 1, "hidden": 1}).to_list(500)
    waiting = {}
    async for a in db.stock_alerts.find({"status": "pending"}, {"_id": 0, "product_id": 1, "ml": 1}):
        waiting[(a["product_id"], a["ml"])] = waiting.get((a["product_id"], a["ml"]), 0) + 1
    low = sorted([{"id": p["id"], "slug": p["slug"], "name": p["name"], "ml": s["ml"], "stock": s["stock"], "hidden": bool(p.get("hidden")),
                   "waiting": waiting.get((p["id"], s["ml"]), 0)}
                  for p in products for s in p.get("sizes", []) if s["stock"] <= LOW_STOCK_MAX],
                 key=lambda x: (x["stock"], x["name"], x["ml"]))
    recent = await db.orders.find({}, {"_id": 0}).sort("created_at", -1).to_list(6)
    return {"total_sales": sum(o["total"] for o in paid), "orders": len(paid),
            "pending": await db.orders.count_documents({"payment_status": {"$ne": "paid"}}),
            "products": len(products), "low_stock": low, "recent": recent}


def txn_query(status, method, date_from, date_to, q) -> dict:
    query: dict = {}
    if status:
        query["status"] = status
    if method:
        query["method"] = method
    if date_from or date_to:
        query["created_at"] = {}
        if date_from:
            query["created_at"]["$gte"] = date_from
        if date_to:
            query["created_at"]["$lte"] = date_to + "T99"
    if q:
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"order_number": rx}, {"razorpay_payment_id": rx}, {"razorpay_order_id": rx}, {"email": rx}]
    return query


@admin.get("/transactions")
async def admin_transactions(status: Optional[str] = None, method: Optional[str] = None,
                             date_from: Optional[str] = None, date_to: Optional[str] = None, q: Optional[str] = None):
    rows = await db.transactions.find(txn_query(status, method, date_from, date_to, q), {"_id": 0}).sort("created_at", -1).to_list(2000)
    ok = [r for r in rows if r["status"] == "paid"]
    collected = sum(r["amount"] for r in ok)
    return {"items": rows, "summary": {"collected": collected, "success": len(ok),
                                       "failed": sum(1 for r in rows if r["status"] == "failed"),
                                       "pending": sum(1 for r in rows if r["status"] == "created"),
                                       "average": round(collected / len(ok)) if ok else 0}}


@admin.get("/transactions/export")
async def admin_transactions_export(status: Optional[str] = None, method: Optional[str] = None,
                                    date_from: Optional[str] = None, date_to: Optional[str] = None, q: Optional[str] = None):
    rows = await db.transactions.find(txn_query(status, method, date_from, date_to, q), {"_id": 0}).sort("created_at", -1).to_list(10000)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Date (UTC)", "Order", "Name", "Email", "Amount (INR)", "Method", "Razorpay Order ID", "Razorpay Payment ID", "Status", "Failure reason"])
    for r in rows:
        w.writerow([r["created_at"], r["order_number"], r.get("name"), r.get("email"), r["amount"], r.get("method_detail") or "",
                    r["razorpay_order_id"], r.get("razorpay_payment_id") or "", {"created": "pending"}.get(r["status"], r["status"]),
                    r.get("failure_reason") or ""])
    return Response(content=buf.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": f"attachment; filename=transactions-{today()}.csv"})


@admin.get("/transactions/{tid}")
async def admin_transaction(tid: str):
    t = await db.transactions.find_one({"id": tid}, {"_id": 0})
    if not t:
        raise HTTPException(404, "Transaction not found")
    return {"transaction": t, "order": await db.orders.find_one({"id": t["order_id"]}, {"_id": 0})}


# ---------------- Reviews (admin) ----------------
@admin.get("/reviews")
async def admin_reviews():
    return await db.reviews.find({}, {"_id": 0, "user_id": 0}).sort("created_at", -1).to_list(1000)


class HideIn(BaseModel):
    hidden: bool


@admin.patch("/reviews/{rid}")
async def admin_hide_review(rid: str, body: HideIn):
    r = await db.reviews.find_one_and_update({"id": rid}, {"$set": {"hidden": body.hidden}}, projection={"_id": 0, "user_id": 0},
                                             return_document=ReturnDocument.AFTER)
    if not r:
        raise HTTPException(404, "Review not found")
    await refresh_rating(r["product_id"])
    return r


# ---------------- Users (admin) ----------------
@api.get("/users")
async def list_users(member: dict = Depends(require_admin)):
    users = await db.users.find(IN_ENV, {"_id": 0, "cart": 0, "wishlist": 0, "cart_site_url": 0}).sort("created_at", -1).to_list(1000)
    return {"roles": ROLES, "users": [{**u, "role": effective_role(u.get("role"))} for u in users]}


class RoleIn(BaseModel):
    role: str


@api.patch("/users/{user_id}/role")
async def set_role(user_id: str, body: RoleIn, member: dict = Depends(require_admin)):
    if body.role not in ROLES:
        raise HTTPException(400, "Unknown role")
    target = await db.users.find_one({"user_id": user_id, **IN_ENV}, {"_id": 0})
    if not target:
        raise HTTPException(404, "User not found")
    if effective_role(target.get("role")) == "admin" and body.role != "admin":
        if await db.users.count_documents({"role": "admin", **IN_ENV}) <= 1:
            raise HTTPException(400, "The store needs at least one admin.")
    await db.users.update_one({"user_id": user_id}, {"$set": {"role": body.role}})
    return {"ok": True}


app.include_router(api)
app.include_router(admin)
app.include_router(clerk_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')


@app.on_event("startup")
async def startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    await seed(db)


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()

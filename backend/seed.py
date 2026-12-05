"""Idempotent starter data: sample catalogue, offers, coupon and store settings."""
import uuid
from datetime import datetime, timedelta, timezone


def _d(days: int) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days)).date().isoformat()


def _p(slug, name, category, family, desc, top, heart, base, images, prices, stock=(24, 14), featured=False, **extra):
    return {
        "slug": slug, "name": name, "category": category, "family": family, "description": desc,
        "notes": {"top": top, "heart": heart, "base": base}, "images": images,
        "sizes": [{"ml": 50, "price": prices[0], "sale_price": None, "stock": stock[0]},
                  {"ml": 100, "price": prices[1], "sale_price": None, "stock": stock[1]}],
        "featured": featured, "hidden": False, "discount_percent": 0, "sale_start": None, "sale_end": None,
        "sold": extra.pop("sold", 0), "sample": True, **extra,
    }


PRODUCTS = [
    _p("atlantic-cliff", "Atlantic Cliff", "men", "fresh", "Sample description: a bracing sea-spray fragrance with salt, sage and driftwood — made for windswept mornings.",
       ["Sea Salt", "Bergamot"], ["Sage", "Lavender"], ["Driftwood", "Ambrette"], ["/images/p5.jpg", "/images/men.jpg"], (2499, 3999), featured=True, sold=48),
    _p("peat-and-leather", "Peat & Leather", "men", "woody", "Sample description: smoky peat and soft leather warmed by a trail of tobacco leaf.",
       ["Black Pepper", "Cardamom"], ["Leather", "Tobacco Leaf"], ["Peat Smoke", "Vetiver"], ["/images/p6.jpg", "/images/p7.jpg"], (2799, 4499), sold=31),
    _p("connemara-vetiver", "Connemara Vetiver", "men", "woody", "Sample description: green vetiver and cedar over damp moss, quietly confident.",
       ["Grapefruit", "Juniper"], ["Vetiver", "Cedar"], ["Oakmoss", "Musk"], ["/images/p8.jpg", "/images/p5.jpg"], (2299, 3699), stock=(3, 10), sold=22),
    _p("midnight-oud", "Midnight Oud", "men", "oriental", "Sample description: a deep evening scent of oud, saffron and dark amber.",
       ["Saffron", "Pink Pepper"], ["Oud", "Rose"], ["Amber", "Benzoin"], ["/images/p7.jpg", "/images/p6.jpg"], (3299, 5299), featured=True, sold=40),
    _p("wild-clover", "Wild Clover", "women", "floral", "Sample description: a meadow of clover, white tea and honeyed blossom after spring rain.",
       ["Wild Clover", "Pear"], ["White Tea", "Jasmine"], ["Honey", "Soft Musk"], ["/images/p1.jpg", "/images/women.jpg"], (2399, 3899), featured=True, sold=55),
    _p("rose-of-tralee", "Rose of Tralee", "women", "floral", "Sample description: dewy damask rose and lychee wrapped in creamy sandalwood.",
       ["Lychee", "Pink Pepper"], ["Damask Rose", "Peony"], ["Sandalwood", "Cashmere Wood"], ["/images/women.jpg", "/images/p1.jpg"], (2699, 4299), sold=37, discount_percent=20),
    _p("galway-citrus-bloom", "Galway Citrus Bloom", "women", "citrus", "Sample description: sparkling blood orange and neroli with a soft orange-blossom heart.",
       ["Blood Orange", "Mandarin"], ["Neroli", "Orange Blossom"], ["White Musk", "Vanilla"], ["/images/p3.jpg", "/images/p2.jpg"], (1999, 3299), sold=19),
    _p("velvet-heather", "Velvet Heather", "women", "oriental", "Sample description: heather honey, iris and warm vanilla — a velvet wrap of a scent.",
       ["Plum", "Heather"], ["Iris", "Tuberose"], ["Vanilla", "Tonka"], ["/images/p4.jpg", "/images/hero.jpg"], (2899, 4699), featured=True, sold=29),
    _p("emerald-mist", "Emerald Mist", "unisex", "fresh", "Sample description: our signature — green fig leaf, rain-soaked moss and a hint of mint.",
       ["Fig Leaf", "Mint"], ["Irish Moss", "Green Tea"], ["Cedar", "Ambroxan"], ["/images/hero.jpg", "/images/unisex.jpg"], (2599, 4199), featured=True, sold=61),
    _p("burren-stone", "Burren Stone", "unisex", "woody", "Sample description: mineral and dry, with incense, flint and pale woods.",
       ["Aldehydes", "Elemi"], ["Incense", "Flint Accord"], ["Papyrus", "Guaiac Wood"], ["/images/unisex.jpg", "/images/p2.jpg"], (2799, 4499), sold=17),
    _p("amber-hearth", "Amber Hearth", "unisex", "oriental", "Sample description: a fireside amber with cinnamon bark, labdanum and smoked vanilla.",
       ["Cinnamon", "Clove"], ["Labdanum", "Myrrh"], ["Amber", "Smoked Vanilla"], ["/images/p2.jpg", "/images/p4.jpg"], (2999, 4799), sold=26),
    _p("shannon-neroli", "Shannon Neroli", "unisex", "citrus", "Sample description: luminous neroli and lemon zest over a clean, skin-like musk.",
       ["Lemon Zest", "Petitgrain"], ["Neroli", "Orange Flower"], ["Clean Musk", "Ambrette"], ["/images/p3.jpg", "/images/unisex.jpg"], (2199, 3499), sold=24),
]


async def seed(db):
    now = datetime.now(timezone.utc).isoformat()
    for p in PRODUCTS:
        if not await db.products.find_one({"slug": p["slug"]}):
            doc = {**p, "id": str(uuid.uuid4()), "created_at": now}
            if p["slug"] == "midnight-oud":
                doc["sizes"][1]["sale_price"] = 4499
            await db.products.insert_one(doc)
    if not await db.settings.find_one({"id": "store"}):
        await db.settings.insert_one({
            "id": "store", "announcement": "Flat 10% off your first order — code WELCOME10",
            "shipping_fee": 99, "free_shipping_threshold": 1999,
            "category_discounts": {c: {"percent": 0, "start": None, "end": None} for c in ("men", "women", "unisex")},
        })
    if not await db.coupons.find_one({"code": "WELCOME10"}):
        await db.coupons.insert_one({
            "id": str(uuid.uuid4()), "code": "WELCOME10", "type": "percent", "value": 10, "min_order": 999,
            "expires_at": None, "usage_limit": None, "once_per_user": True, "exclude_sale": False,
            "active": True, "used_count": 0, "created_at": now,
        })
    if await db.banners.count_documents({}) == 0:
        await db.banners.insert_one({"id": str(uuid.uuid4()), "sort": 0, "active": True, "created_at": now,
                                     "image": "https://customer-assets-v7afamib.emergentagent.net/job_irishperfumes-shop--2z9fcx6e/artifacts/bed4879235fe1368_homepage-banner-1.jpg",
                                     "mobile_image": "", "alt": "Irish Perfumes — Fragrance that defines you, for men and women",
                                     "link_type": "shop", "link_value": ""})
    if await db.offers.count_documents({}) == 0:
        offers = [
            ("The Festive Edit", "Sample offer: up to 20% off selected perfumes for the season.", "/images/spritz.jpg", "sale", "", _d(30)),
            ("Unisex Week", "Sample offer: discover fragrances made to be shared.", "/images/unisex.jpg", "category", "unisex", _d(14)),
            ("Your First Bottle", "Sample offer: 10% off your first order with code WELCOME10.", "/images/floral.jpg", "shop", "", _d(60)),
        ]
        for i, (t, txt, img, lt, lv, end) in enumerate(offers):
            await db.offers.insert_one({"id": str(uuid.uuid4()), "title": t, "text": txt, "image": img, "link_type": lt,
                                        "link_value": lv, "end_date": end, "show_home": True, "active": True,
                                        "sort": i, "created_at": now})

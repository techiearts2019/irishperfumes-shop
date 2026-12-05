"""Clickable announcements: each message can link to an offer, category, product, sale grid or shop."""
from clerk_helpers import call, user

_, at = user("admin+clerk_test@example.com")
_, mt = user("shopper+clerk_test@example.com")
st, orig = call("GET", "/admin/settings", at)
assert st == 200, orig
st, prods = call("GET", "/admin/products", at)
slug = prods[0]["slug"]
st, offers = call("GET", "/admin/offers", at)
live_offer = next((o for o in offers if o.get("active")), None)

body = {k: orig.get(k) for k in ("shipping_fee", "free_shipping_threshold", "category_discounts")}
body.update(announcement="", announcement_end=None)
msgs = [
    {"text": "TEST_cat", "link_type": "category", "link_value": "women"},
    {"text": "TEST_prod", "link_type": "product", "link_value": slug},
    {"text": "TEST_sale", "link_type": "sale", "link_value": ""},
    {"text": "TEST_none", "link_type": "none", "link_value": ""},
    {"text": "TEST_legacy"},
    {"text": "TEST_code use welcome10 today"},
    {"text": "TEST_nocode WELCOME100 is not a coupon"},
]
if live_offer:
    msgs.append({"text": "TEST_offer", "link_type": "offer", "link_value": live_offer["id"]})
body["announcements"] = msgs
try:
    st, r = call("PUT", "/admin/settings", mt, body)
    assert st == 403, (st, r)
    st, r = call("PUT", "/admin/settings", at, dict(body, announcements=[{"text": "x", "link_type": "bogus"}]))
    assert st == 422, (st, r)
    st, r = call("PUT", "/admin/settings", at, body)
    assert st == 200, (st, r)
    st, pub = call("GET", "/store")
    hrefs = {m["text"]: m["href"] for m in pub["announcements"]}
    print(hrefs)
    assert hrefs["TEST_cat"] == "/shop?category=women"
    assert hrefs["TEST_prod"] == f"/product/{slug}"
    assert hrefs["TEST_sale"] == "/offers#sale"
    assert hrefs["TEST_none"] == "" and hrefs["TEST_legacy"] == ""
    if live_offer:
        assert hrefs["TEST_offer"].startswith("/"), hrefs["TEST_offer"]
    codes = {m["text"]: m["code"] for m in pub["announcements"]}
    assert codes["TEST_code use welcome10 today"] == "WELCOME10", codes
    assert codes["TEST_nocode WELCOME100 is not a coupon"] == "" and codes["TEST_cat"] == "", codes
    print("PASS announcement links + codes")
finally:
    restore = dict(body, announcements=orig.get("announcements") or [])
    st, _ = call("PUT", "/admin/settings", at, restore)
    print("restored", st, call("GET", "/store")[1]["announcements"])

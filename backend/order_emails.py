"""Server-side order email templates and senders (recipients always come from stored orders)."""
import logging
import os
from datetime import datetime, timezone
from html import escape
from urllib.parse import urlparse

try:
    from backend.emailer import EMAIL_FROM_NAME, send_email
except ModuleNotFoundError:
    from emailer import EMAIL_FROM_NAME, send_email

logger = logging.getLogger(__name__)
INK, CREAM, MUTED, ROSE = "#012967", "#FAF8F5", "#6E645E", "#9A4F5B"

STATUS_COPY = {
    "shipped": ("Your order is on its way", "Good news — your perfumes have shipped and are on their way to you."),
    "delivered": ("Your order has been delivered", "Your perfumes have been delivered. We hope you love them."),
    "cancelled": ("Your order has been cancelled", "Your order has been cancelled. If you paid, any refund is handled by the store and your bank. Reply to this email if you have questions."),
}


def safe_site(url: str | None) -> str | None:
    """Only absolute https URLs are used for links (G3)."""
    if not url:
        return None
    p = urlparse(url)
    return f"https://{p.hostname}" if p.scheme == "https" and p.hostname else None


def inr(v) -> str:
    return f"&#8377;{int(round(v or 0)):,}"


def _row(label, value, color="#2C2825", bold=False):
    w = "font-weight:bold;" if bold else ""
    return (f'<tr><td style="padding:4px 0;font-size:14px;color:{MUTED}">{label}</td>'
            f'<td align="right" style="padding:4px 0;font-size:14px;color:{color};{w}">{value}</td></tr>')


def _items(order):
    rows = "".join(
        f'<tr><td style="padding:8px 0;border-bottom:1px solid #EEE6DC;font-size:14px;color:#2C2825">'
        f'{escape(i["name"])} &middot; {int(i["ml"])} ml &times; {int(i["qty"])}</td>'
        f'<td align="right" style="padding:8px 0;border-bottom:1px solid #EEE6DC;font-size:14px">{inr(i["line_total"])}</td></tr>'
        for i in order["items"])
    return f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{rows}</table>'


def _totals(order):
    rows = _row("Subtotal", inr(order.get("original_subtotal")))
    if order.get("sale_savings"):
        rows += _row("Sale savings", "&minus;" + inr(order["sale_savings"]), ROSE)
    if order.get("coupon_code"):
        rows += _row(f"Coupon {escape(order['coupon_code'])}", "&minus;" + inr(order.get("coupon_discount")), ROSE)
    rows += _row("Shipping", inr(order["shipping"]) if order.get("shipping") else "Free")
    rows += _row("Total paid", inr(order["total"]), INK, True)
    return f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px">{rows}</table>'


def _address(order):
    a = order["address"]
    parts = ", ".join(escape(x) for x in [a.get("line1"), a.get("line2"), a.get("city"), a.get("state"), a.get("pincode")] if x)
    return (f'<p style="margin:16px 0 0;font-size:13px;color:{MUTED}"><strong style="color:#2C2825">Ship to:</strong> '
            f'{escape(a["name"])}, {escape(a["phone"])}<br>{parts}</p>')


def _button(href, label):
    return (f'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 8px"><tr>'
            f'<td style="background:{INK};border-radius:999px"><a href="{escape(href)}" '
            f'style="display:inline-block;padding:12px 26px;color:{CREAM};text-decoration:none;font-size:14px">{label}</a></td></tr></table>')


def _layout(heading, intro, inner):
    return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{CREAM}">'
            f'<tr><td align="center" style="padding:32px 12px">'
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:16px">'
            f'<tr><td style="padding:28px 28px 8px;font-family:Georgia,serif;font-size:13px;letter-spacing:4px;color:{INK}">IRISH PERFUMES</td></tr>'
            f'<tr><td style="padding:8px 28px 28px;font-family:Arial,Helvetica,sans-serif;color:#2C2825">'
            f'<h1 style="margin:0 0 8px;font-family:Georgia,serif;font-weight:normal;font-size:26px;color:{INK}">{heading}</h1>'
            f'<p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#5A524C">{intro}</p>{inner}</td></tr>'
            f'<tr><td style="padding:16px 28px 24px;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:{MUTED};border-top:1px solid #EEE6DC">'
            f'Sent by {escape(EMAIL_FROM_NAME)}. We never ask for your password or card details by email. '
            f'Questions? Reply to this email.</td></tr></table></td></tr></table>')


def _order_link(order):
    site = safe_site(order.get("site_url"))
    return _button(f"{site}/orders/{order['id']}", "View your order") if site else ""


async def send_review_request(order: dict, products: list[dict]) -> None:
    """`products` are the not-yet-reviewed perfumes from this order: [{name, slug}]."""
    name = escape(order["address"]["name"].split(" ")[0])
    site = safe_site(order.get("site_url"))
    rows = ""
    for p in products:
        link = (f'<a href="{escape(site)}/product/{escape(p["slug"])}#reviews" style="color:{INK};font-size:13px">Rate it &rarr;</a>'
                if site else "")
        rows += (f'<tr><td style="padding:10px 0;border-bottom:1px solid #EEE6DC;font-family:Georgia,serif;font-size:18px;color:{INK}">'
                 f'{escape(p["name"])}</td><td align="right" style="padding:10px 0;border-bottom:1px solid #EEE6DC">{link}</td></tr>')
    stars = f'<p style="margin:0 0 12px;font-size:22px;letter-spacing:4px;color:#C29B38">&#9733;&#9733;&#9733;&#9733;&#9733;</p>'
    html = _layout("How are you finding your new scent?",
                   f"Hi {name}, your order {escape(order['order_number'])} arrived a few days ago. A quick star rating and a line or two "
                   "helps other shoppers find their perfect perfume.",
                   stars + f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{rows}</table>')
    await send_email(to=[order["email"]], subject="How are you finding your Irish Perfumes order?",
                     html=html, idempotency_key=f"review-request-{order['id']}")


async def send_bag_reminder(user: dict, quote: dict) -> None:
    first = escape((user.get("name") or "").split(" ")[0]) or "there"
    site = safe_site(user.get("cart_site_url"))
    rows = "".join(
        f'<tr><td style="padding:8px 0;border-bottom:1px solid #EEE6DC;font-size:14px;color:#2C2825">'
        f'{escape(l["name"])} &middot; {int(l["ml"])} ml &times; {int(l["qty"])}</td>'
        f'<td align="right" style="padding:8px 0;border-bottom:1px solid #EEE6DC;font-size:14px">{inr(l["line_total"])}'
        f'{" (on sale)" if l.get("on_sale") else ""}</td></tr>'
        for l in quote["lines"])
    total = _row("Bag total", inr(quote["subtotal"]), INK, True)
    btn = _button(f"{site}/checkout", "Return to your bag") if site else ""
    html = _layout("Your perfumes are waiting",
                   f"Hi {first}, you left a few lovely scents in your bag. They're saved for you whenever you're ready — "
                   "stock can run low on popular sizes.",
                   f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{rows}{total}</table>{btn}'
                   f'<p style="margin:16px 0 0;font-size:12px;color:{MUTED}">We send just one reminder for each bag.</p>')
    await send_email(to=[user["email"]], subject="You left something lovely in your bag",
                     html=html, idempotency_key=f"bag-reminder-{user['user_id']}-{user['cart_updated_at']}")


async def send_back_in_stock(alert: dict, product: dict, price: int) -> None:
    site = safe_site(alert.get("site_url"))
    btn = _button(f"{site}/product/{product['slug']}", "Shop it now") if site else ""
    html = _layout(f"{escape(product['name'])} is back in stock",
                   f"Good news — the {int(alert['ml'])} ml bottle of {escape(product['name'])} you saved is available again "
                   f"at {inr(price)}. Stock is limited, so it may sell out again.", btn)
    await send_email(to=[alert["email"]], subject=f"{product['name']} {int(alert['ml'])} ml is back in stock",
                     html=html, idempotency_key=f"back-in-stock-{alert['id']}-{alert.get('round', 0)}")


async def send_order_confirmation(order: dict) -> None:
    name = escape(order["address"]["name"].split(" ")[0])
    pay = order.get("payment") or {}
    meta = (f'<p style="margin:0 0 12px;font-size:13px;color:{MUTED}">Order <strong style="color:#2C2825">{escape(order["order_number"])}</strong>'
            f'{" &middot; paid by " + escape(pay["method_detail"]) if pay.get("method_detail") else ""}'
            f'{" &middot; payment ID " + escape(pay["razorpay_payment_id"]) if pay.get("razorpay_payment_id") else ""}</p>')
    html = _layout("Thank you — your order is confirmed",
                   f"Hi {name}, we've received your payment and are preparing your perfumes. We'll email you again when your order ships.",
                   meta + _items(order) + _totals(order) + _address(order) + _order_link(order))
    await send_email(to=[order["email"]], subject=f"Your Irish Perfumes order {order['order_number']} is confirmed",
                     html=html, idempotency_key=f"order-confirm-{order['id']}")


async def send_status_update(order: dict, status: str) -> None:
    if status not in STATUS_COPY:
        return
    heading, intro = STATUS_COPY[status]
    name = escape(order["address"]["name"].split(" ")[0])
    html = _layout(heading, f"Hi {name}, {intro[0].lower() + intro[1:]}",
                   f'<p style="margin:0 0 12px;font-size:13px;color:{MUTED}">Order <strong style="color:#2C2825">{escape(order["order_number"])}</strong></p>'
                   + _items(order) + _address(order) + _order_link(order))
    await send_email(to=[order["email"]], subject=f"{heading} — {order['order_number']}",
                     html=html, idempotency_key=f"order-{status}-{order['id']}")


async def send_admin_alert(order: dict) -> None:
    admins = [e.strip() for e in os.environ.get("ADMIN_EMAIL", "").split(",") if e.strip()]
    if not admins:
        return
    site = safe_site(order.get("site_url"))
    link = _button(f"{site}/admin/orders", "Open orders in admin") if site else ""
    when = datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M UTC")
    html = _layout(f"New order {escape(order['order_number'])} — {inr(order['total'])}",
                   f"A new paid order was placed by {escape(order['address']['name'])} ({escape(order['email'])}) on {when}.",
                   _items(order) + _totals(order) + _address(order) + link)
    await send_email(to=admins, subject=f"New order {order['order_number']} — Rs. {int(order['total']):,}",
                     html=html, idempotency_key=f"admin-alert-{order['id']}")


async def run_safely(coro, db, order_id: str, flag: str) -> None:
    """Background send: never breaks the payment/status flow; records the outcome on the order."""
    try:
        await coro
        await db.orders.update_one({"id": order_id}, {"$set": {f"emails.{flag}": "sent"}})
    except Exception as exc:
        logger.warning("Email %s for order %s failed: %s", flag, order_id, exc)
        await db.orders.update_one({"id": order_id}, {"$set": {f"emails.{flag}": "failed"}})

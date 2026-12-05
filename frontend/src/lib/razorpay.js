import { authed } from "@/lib/api";

const loadScript = () =>
  new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });

// Opens the Razorpay window for a server-created payment; resolves "paid" | "failed" | "dismissed".
export async function payWithRazorpay(p, getToken) {
  if (!(await loadScript())) throw new Error("Couldn't load the payment window. Check your connection and try again.");
  return new Promise((resolve, reject) => {
    let failed = false;
    const rzp = new window.Razorpay({
      key: p.key_id,
      amount: p.amount,
      currency: p.currency,
      name: "Irish Perfumes",
      description: `Order ${p.order_number}`,
      order_id: p.razorpay_order_id,
      prefill: { name: p.name, email: p.email, contact: p.contact },
      theme: { color: "#244235" },
      handler: async (resp) => {
        try {
          await authed(getToken, "post", "/checkout/verify", { order_id: p.order_id, ...resp });
          resolve("paid");
        } catch (e) {
          reject(e);
        }
      },
      modal: { ondismiss: () => resolve(failed ? "failed" : "dismissed") },
    });
    rzp.on("payment.failed", (resp) => {
      failed = true;
      const err = resp?.error || {};
      authed(getToken, "post", "/checkout/failed", {
        order_id: p.order_id,
        razorpay_order_id: err?.metadata?.order_id || p.razorpay_order_id,
        razorpay_payment_id: err?.metadata?.payment_id || null,
        reason: err?.description || "Payment failed",
      }).catch(() => {});
    });
    rzp.open();
  });
}

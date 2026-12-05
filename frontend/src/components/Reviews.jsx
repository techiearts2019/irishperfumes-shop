import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { Show, useAuth } from "@clerk/react";
import { toast } from "sonner";
import { Stars, StarInput } from "@/components/Stars";
import { API, authed, errMsg, fmtDay } from "@/lib/api";

const ReviewForm = ({ slug, onSaved }) => {
  const { getToken } = useAuth();
  const [state, setState] = useState(null);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    authed(getToken, "get", `/products/${slug}/my-review`).then((r) => {
      setState(r.data);
      if (r.data?.review) { setRating(r.data.review.rating); setText(r.data.review.text || ""); }
    }).catch(() => setState({ can_review: false }));
  }, [slug, getToken]);

  if (!state) return null;
  if (!state.can_review) return <p className="text-sm text-[#6E645E]" data-testid="review-not-eligible">Reviews can be written by shoppers who have bought this perfume.</p>;
  const submit = async () => {
    if (!rating) return toast.error("Please choose a star rating.");
    setBusy(true);
    try {
      await authed(getToken, "post", `/products/${slug}/reviews`, { rating, text });
      toast.success(state.review ? "Your review was updated" : "Thank you for your review");
      setState((s) => ({ ...s, review: { rating, text } }));
      onSaved();
    } catch (e) { toast.error(errMsg(e)); }
    setBusy(false);
  };
  return (
    <div className="rounded-[24px] bg-white border border-[#E8E0D6] p-6" data-testid="review-form">
      <p className="font-display text-2xl text-[#012967]">{state.review ? "Edit your review" : "Write a review"}</p>
      <div className="mt-3"><StarInput value={rating} onChange={setRating} /></div>
      <textarea data-testid="review-text" rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)}
        placeholder="How does it wear? What do you love about it?"
        className="mt-4 w-full rounded-xl border border-[#E8E0D6] bg-[#FAF8F5] px-4 py-3 text-sm outline-none focus:border-[#012967]" />
      <div className="flex items-center justify-between mt-3">
        <span className="text-xs text-[#6E645E]">{text.length}/500</span>
        <button data-testid="review-submit" disabled={busy} onClick={submit} className="rounded-full bg-[#012967] text-white px-6 py-2.5 text-sm disabled:opacity-50">{busy ? "Saving…" : state.review ? "Update review" : "Post review"}</button>
      </div>
    </div>
  );
};

export const Reviews = ({ slug }) => {
  const [data, setData] = useState(null);
  const load = useCallback(() => {
    axios.get(`${API}/products/${slug}/reviews`).then((r) => setData(r.data)).catch(() => setData(null));
  }, [slug]);
  useEffect(() => { load(); }, [load]);
  const items = Array.isArray(data?.items) ? data.items : [];
  const count = data?.count ?? 0;

  return (
    <section className="mt-24 grid lg:grid-cols-12 gap-10" data-testid="reviews-section" id="reviews">
      <div className="lg:col-span-4">
        <h2 className="font-display text-4xl text-[#012967]">Reviews</h2>
        {count > 0 ? (
          <div className="mt-5">
            <div className="flex items-center gap-3"><span className="font-display text-5xl text-[#012967]" data-testid="reviews-average">{data.average}</span><div><Stars value={data.average} /><p className="text-xs text-[#6E645E] mt-1" data-testid="reviews-count">{count} review{count > 1 ? "s" : ""}</p></div></div>
            <div className="mt-5 space-y-1.5">
              {[5, 4, 3, 2, 1].map((s) => {
                const n = data.distribution?.[s] ?? 0;
                return (
                  <div key={s} className="flex items-center gap-3 text-xs text-[#6E645E]">
                    <span className="w-3">{s}</span>
                    <div className="flex-1 h-1.5 rounded-full bg-[#EEE6DC] overflow-hidden"><div className="h-full bg-[#C29B38] rounded-full" style={{ width: `${(n * 100) / count}%` }} /></div>
                    <span className="w-5 text-right">{n}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : <p className="mt-4 text-sm text-[#6E645E]" data-testid="reviews-empty">No reviews yet.</p>}
        <div className="mt-8">
          <Show when="signed-in"><ReviewForm slug={slug} onSaved={load} /></Show>
          <Show when="signed-out"><p className="text-sm text-[#6E645E]">Bought this perfume? <Link to={`/sign-in?next=/product/${slug}`} className="underline text-[#012967]" data-testid="review-signin-link">Sign in</Link> to leave a review.</p></Show>
        </div>
      </div>
      <div className="lg:col-span-8 space-y-4">
        {items.map((r) => (
          <article key={r.id} className="rounded-[24px] bg-white border border-[#E8E0D6] p-6" data-testid={`review-${r.id}`}>
            <div className="flex items-center justify-between gap-3"><Stars value={r.rating} /><span className="text-xs text-[#6E645E]">{fmtDay(r.created_at)}</span></div>
            {r.text && <p className="mt-3 text-[15px] leading-relaxed text-[#2C2825]">{r.text}</p>}
            <p className="mt-3 text-xs text-[#6E645E]">{r.name && r.name !== "Verified buyer" ? `${r.name} · ` : ""}Verified buyer</p>
          </article>
        ))}
      </div>
    </section>
  );
};

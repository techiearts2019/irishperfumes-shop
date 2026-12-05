import { useEffect, useState } from "react";
import { toast } from "sonner";
import axios from "axios";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Check, Copy, Sparkles, Timer } from "lucide-react";
import { API } from "@/lib/api";
import { useCart } from "@/context/CartContext";
import { WINDOW, formatLeft, useRemaining } from "@/components/OfferCard";

const ROTATE_MS = 5000;
const endOf = (d) => new Date(`${d}T23:59:59+05:30`).getTime();

const Countdown = ({ end }) => {
  const left = useRemaining(end);
  if (left === null || left <= 0 || left > WINDOW) return null;
  return (
    <span className="inline-flex items-center gap-1.5 bg-white/15 rounded-full px-2.5 py-0.5 normal-case tracking-normal" data-testid="announcement-countdown">
      <Timer className="w-3.5 h-3.5 text-[#E5C77A] animate-pulse" />
      <span className="hidden sm:inline">Ends in</span>
      <span className="font-mono tabular-nums">{formatLeft(left)}</span>
    </span>
  );
};

const copyText = async (t) => {
  try { await navigator.clipboard.writeText(t); return true; } catch {
    const el = Object.assign(document.createElement("textarea"), { value: t });
    document.body.appendChild(el); el.select();
    const ok = document.execCommand("copy"); el.remove(); return ok;
  }
};

const CodeChip = ({ code, k, active }) => {
  const { coupon, setCoupon, count } = useCart();
  const [done, setDone] = useState(false);
  const applied = (coupon || "").toUpperCase() === code.toUpperCase();
  useEffect(() => {
    if (!done) return undefined;
    const t = setTimeout(() => setDone(false), 1800);
    return () => clearTimeout(t);
  }, [done]);
  const copy = async () => {
    setCoupon(code);
    setDone(true);
    const copied = await copyText(code);
    const tail = copied ? " (also copied)" : "";
    toast.success(count ? `Code ${code} applied to your bag${tail}` : `Code ${code} saved — it applies as soon as you add a perfume${tail}`);
  };
  return (
    <button type="button" onClick={copy} tabIndex={active ? 0 : -1} data-testid={`announcement-code-${k}`} aria-label={`Apply code ${code}`}
      className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[#E5C77A]/80 bg-white/10 hover:bg-white/20 active:scale-95 px-2.5 py-0.5 font-semibold tracking-[0.12em] text-white transition-[background-color,transform]">
      {code}
      {done || applied ? <Check className="w-3.5 h-3.5 text-[#E5C77A]" data-testid={`announcement-code-applied-${k}`} /> : <Copy className="w-3.5 h-3.5 text-[#E5C77A]" />}
      <span className="sr-only sm:not-sr-only sm:normal-case sm:tracking-normal sm:font-normal sm:text-[#F5EFE6]/80">{applied ? "Applied" : "Tap to apply"}</span>
    </button>
  );
};

const splitCode = (text, code) => {
  const i = code ? text.toLowerCase().indexOf(code.toLowerCase()) : -1;
  return i < 0 ? [text, ""] : [text.slice(0, i), text.slice(i + code.length)];
};

const Part = ({ href, k, children, arrow, active }) => href ? (
  <Link to={href} tabIndex={active ? 0 : -1} data-testid={`announcement-link-${k}`} className="group inline-flex items-center gap-2 hover:text-white underline-offset-4 decoration-[#E5C77A]/60 hover:underline">
    <span>{children}</span>{arrow && <ArrowRight className="w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />}
  </Link>
) : <span>{children}</span>;

const Message = ({ m, active, k }) => {
  const [before, after] = splitCode(m.text, m.code);
  const hasCode = Boolean(m.code) && m.text.toLowerCase().includes(m.code.toLowerCase());
  return (
    <motion.div className="[grid-area:1/1] flex flex-wrap items-center justify-center gap-x-3 gap-y-1" initial={false}
      animate={{ opacity: active ? 1 : 0, y: active ? 0 : 6 }} transition={{ duration: 0.45 }}
      style={{ pointerEvents: active ? "auto" : "none" }} aria-hidden={!active} data-testid={`announcement-msg-${k}`}>
      <span className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <Sparkles className="w-3.5 h-3.5 text-[#E5C77A] shrink-0" />
        {hasCode ? (
          <>
            {before.trim() && <Part href={m.href} k={k} active={active} arrow={!after.trim()}>{before.trim()}</Part>}
            <CodeChip code={m.code} k={k} active={active} />
            {after.trim() && <Part href={m.href} k={`${k}-b`} active={active} arrow>{after.trim()}</Part>}
          </>
        ) : <Part href={m.href} k={k} active={active} arrow>{m.text}</Part>}
      </span>
      <Countdown end={m.end} />
    </motion.div>
  );
};

export const AnnouncementBar = () => {
  const [msgs, setMsgs] = useState([]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    axios.get(`${API}/store`).then((r) => {
      const list = Array.isArray(r.data?.announcements) ? r.data.announcements.filter((m) => m?.text) : [];
      setMsgs(list);
    }).catch(() => {});
  }, []);

  const live = msgs.filter((m) => !m.end || endOf(m.end) > Date.now());
  const n = live.length;
  useEffect(() => {
    if (!msgs.length) return;
    const t = setInterval(() => {
      setTick((x) => x + 1);
      if (n > 1 && !paused) setI((x) => (x + 1) % n);
    }, ROTATE_MS);
    return () => clearInterval(t);
  }, [msgs.length, n, paused]);

  if (!n) return null;
  const idx = i % n;
  return (
    <div data-testid="announcement-bar" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      className="bg-[#012967] text-[#F5EFE6] text-[11px] sm:text-xs tracking-[0.16em] uppercase text-center py-2.5 px-4 grid">
      {live.map((m, k) => <Message key={`${m.text}-${k}`} m={m} k={k} active={k === idx} />)}
    </div>
  );
};

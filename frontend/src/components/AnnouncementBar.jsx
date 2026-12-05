import { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Sparkles, Timer } from "lucide-react";
import { API } from "@/lib/api";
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

const Message = ({ m, active, k }) => (
  <motion.div className="[grid-area:1/1] flex flex-wrap items-center justify-center gap-x-3 gap-y-1" initial={false}
    animate={{ opacity: active ? 1 : 0, y: active ? 0 : 6 }} transition={{ duration: 0.45 }}
    style={{ pointerEvents: active ? "auto" : "none" }} aria-hidden={!active} data-testid={`announcement-msg-${k}`}>
    {m.href ? (
      <Link to={m.href} tabIndex={active ? 0 : -1} data-testid={`announcement-link-${k}`}
        className="group inline-flex items-center gap-2 hover:text-white underline-offset-4 decoration-[#E5C77A]/60 hover:underline">
        <Sparkles className="w-3.5 h-3.5 text-[#E5C77A] shrink-0" /><span>{m.text}</span>
        <ArrowRight className="w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
      </Link>
    ) : (
      <span className="inline-flex items-center gap-2"><Sparkles className="w-3.5 h-3.5 text-[#E5C77A] shrink-0" /><span>{m.text}</span></span>
    )}
    <Countdown end={m.end} />
  </motion.div>
);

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

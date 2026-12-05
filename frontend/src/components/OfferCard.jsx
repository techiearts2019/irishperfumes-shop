import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Clock, Timer } from "lucide-react";
import { imgSrc, offerLink, fmtDay } from "@/lib/api";

export const WINDOW = 48 * 3600 * 1000;
const endOf = (d) => new Date(`${d}T23:59:59+05:30`).getTime();
const pad = (n) => String(n).padStart(2, "0");

export const useRemaining = (endDate) => {
  const [now, setNow] = useState(Date.now());
  const left = endDate ? endOf(endDate) - now : null;
  const ticking = left !== null && left > 0 && left <= WINDOW;
  useEffect(() => {
    if (!endDate) return;
    const t = setInterval(() => setNow(Date.now()), ticking ? 1000 : 60000);
    return () => clearInterval(t);
  }, [endDate, ticking]);
  return left;
};

export const formatLeft = (left) => {
  const s = Math.floor(left / 1000);
  const d = Math.floor(s / 86400);
  return `${d ? `${d}d ` : ""}${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
};

const EndBadge = ({ o }) => {
  const left = useRemaining(o.end_date);
  if (left === null) return null;
  const base = "self-start mb-auto inline-flex items-center gap-1.5 text-[11px] tracking-widest uppercase rounded-full px-3 py-1";
  if (left <= 0) return <span className={`${base} bg-[#FAF8F5]/90 text-[#6E645E]`} data-testid={`offer-ended-${o.id}`}>Offer ended</span>;
  if (left > WINDOW) return <span className={`${base} bg-[#FAF8F5]/90 text-[#012967]`}><Clock className="w-3 h-3" /> Ends {fmtDay(o.end_date)}</span>;
  const time = formatLeft(left);
  return (
    <span className={`${base} bg-[#012967] text-white shadow-[0_8px_20px_-8px_rgba(1,41,103,0.6)]`} data-testid={`offer-countdown-${o.id}`} aria-live="off">
      <Timer className="w-3.5 h-3.5 animate-pulse" /> Ends in <span className="font-mono tabular-nums tracking-normal text-xs">{time}</span>
    </span>
  );
};

export const OfferCard = ({ o, wide = false }) => (
  <Link to={offerLink(o)} data-testid={`offer-card-${o.id}`}
    className={`group relative overflow-hidden rounded-[28px] bg-[#F5EFE6] block ${wide ? "min-h-[320px]" : "min-h-[280px]"}`}>
    <img src={imgSrc(o.image)} alt="" className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
    <div className="absolute inset-0 bg-gradient-to-t from-[#0A1430]/85 via-[#0A1430]/35 to-transparent" />
    <div className="relative h-full flex flex-col justify-end p-6 sm:p-8 text-[#FAF8F5] min-h-[inherit]">
      <EndBadge o={o} />
      <h3 className="font-display text-3xl sm:text-4xl leading-tight mt-6">{o.title}</h3>
      {o.text && <p className="text-sm text-[#F5EFE6] mt-2 max-w-sm">{o.text}</p>}
      <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium">Shop now <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></span>
    </div>
  </Link>
);

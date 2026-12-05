import { useEffect, useState } from "react";
import axios from "axios";
import { Sparkles, Timer } from "lucide-react";
import { API } from "@/lib/api";
import { WINDOW, formatLeft, useRemaining } from "@/components/OfferCard";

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

export const AnnouncementBar = () => {
  const [info, setInfo] = useState({ text: "", end: null });
  useEffect(() => {
    axios.get(`${API}/store`).then((r) => setInfo({ text: r.data?.announcement || "", end: r.data?.announcement_end || null })).catch(() => {});
  }, []);
  const left = useRemaining(info.end);
  if (!info.text || (left !== null && left <= 0)) return null;
  return (
    <div data-testid="announcement-bar" className="bg-[#012967] text-[#F5EFE6] text-[11px] sm:text-xs tracking-[0.16em] uppercase text-center py-2.5 px-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
      <span className="inline-flex items-center gap-2">
        <Sparkles className="w-3.5 h-3.5 text-[#E5C77A] shrink-0" />
        <span>{info.text}</span>
      </span>
      <Countdown end={info.end} />
    </div>
  );
};

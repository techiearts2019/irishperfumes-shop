import { Link } from "react-router-dom";
import { ArrowUpRight, Clock } from "lucide-react";
import { imgSrc, offerLink, fmtDay } from "@/lib/api";

export const OfferCard = ({ o, wide = false }) => (
  <Link to={offerLink(o)} data-testid={`offer-card-${o.id}`}
    className={`group relative overflow-hidden rounded-[28px] bg-[#F5EFE6] block ${wide ? "min-h-[320px]" : "min-h-[280px]"}`}>
    <img src={imgSrc(o.image)} alt="" className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
    <div className="absolute inset-0 bg-gradient-to-t from-[#1d2a22]/85 via-[#1d2a22]/35 to-transparent" />
    <div className="relative h-full flex flex-col justify-end p-6 sm:p-8 text-[#FAF8F5] min-h-[inherit]">
      {o.end_date && (
        <span className="self-start mb-auto inline-flex items-center gap-1.5 text-[11px] tracking-widest uppercase bg-[#FAF8F5]/90 text-[#244235] rounded-full px-3 py-1">
          <Clock className="w-3 h-3" /> Ends {fmtDay(o.end_date)}
        </span>
      )}
      <h3 className="font-display text-3xl sm:text-4xl leading-tight mt-6">{o.title}</h3>
      {o.text && <p className="text-sm text-[#F5EFE6] mt-2 max-w-sm">{o.text}</p>}
      <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium">Shop now <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></span>
    </div>
  </Link>
);

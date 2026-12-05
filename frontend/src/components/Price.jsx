import { inr } from "@/lib/api";

export const Price = ({ final, original, size = "md", testid }) => {
  const off = original > final ? Math.round(((original - final) * 100) / original) : 0;
  const big = size === "lg";
  return (
    <span className="inline-flex items-baseline flex-wrap gap-x-2 gap-y-1" data-testid={testid}>
      <span className={`${big ? "text-2xl" : "text-base"} font-medium text-[#012967]`}>{inr(final)}</span>
      {off > 0 && (
        <>
          <span className={`${big ? "text-base" : "text-sm"} text-[#6E645E] line-through`}>{inr(original)}</span>
          <span className="text-[11px] font-semibold tracking-wide text-[#012967] bg-[#E3E8EF] rounded-full px-2 py-0.5">{off}% off</span>
        </>
      )}
    </span>
  );
};

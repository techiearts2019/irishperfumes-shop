import { ORDER_STATUS, PAY_STATUS } from "@/lib/api";

const STYLES = {
  paid: "bg-[#E6ECF7] text-[#012967]",
  delivered: "bg-[#E6ECF7] text-[#012967]",
  shipped: "bg-[#F5EFE6] text-[#7A5A1E]",
  pending_payment: "bg-[#F5EFE6] text-[#6E645E]",
  pending: "bg-[#F5EFE6] text-[#6E645E]",
  created: "bg-[#F5EFE6] text-[#6E645E]",
  payment_failed: "bg-[#FBE4E2] text-[#9B2C24]",
  failed: "bg-[#FBE4E2] text-[#9B2C24]",
  cancelled: "bg-[#EDEAE7] text-[#4A4440]",
};

export const StatusPill = ({ status, kind = "order", testid }) => (
  <span data-testid={testid} className={`inline-block text-[11px] font-semibold tracking-wide rounded-full px-2.5 py-1 ${STYLES[status] || STYLES.pending}`}>
    {(kind === "payment" ? PAY_STATUS : ORDER_STATUS)[status] || status}
  </span>
);

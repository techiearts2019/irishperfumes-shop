import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import { toast } from "sonner";
import { authed, errMsg } from "@/lib/api";

export const useAdmin = (path) => {
  const { getToken } = useAuth();
  const [data, setData] = useState(null);
  const call = useCallback((method, url, body, opts) => authed(getToken, method, url, body, opts), [getToken]);
  const reload = useCallback(() => {
    if (!path) return;
    call("get", path).then((r) => setData(r.data)).catch((e) => { toast.error(errMsg(e)); setData((d) => d ?? []); });
  }, [call, path]);
  useEffect(() => { reload(); }, [reload]);
  return { data, setData, reload, call };
};

export const PageHead = ({ title, sub, children }) => (
  <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
    <div><h1 className="font-display text-4xl sm:text-5xl text-[#012967]">{title}</h1>{sub && <p className="text-sm text-[#6E645E] mt-1">{sub}</p>}</div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);

export const Card = ({ children, className = "", ...rest }) => (
  <div {...rest} className={`rounded-[22px] bg-white border border-[#E8E0D6] ${className}`}>{children}</div>
);

export const Field = ({ label, children, className = "" }) => (
  <label className={`block ${className}`}><span className="text-xs text-[#6E645E]">{label}</span><div className="mt-1.5">{children}</div></label>
);

export const inputCls = "w-full rounded-xl border border-[#E8E0D6] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#012967]";

export const Btn = ({ variant = "primary", className = "", ...p }) => (
  <button {...p} className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm transition-colors disabled:opacity-50 ${variant === "primary" ? "bg-[#012967] text-white hover:bg-[#001A45]" : "border border-[#E8E0D6] bg-white hover:border-[#012967]"} ${className}`} />
);

export const Stat = ({ label, value, testid }) => (
  <Card className="p-5"><p className="eyebrow !text-[10px]">{label}</p><p className="font-display text-3xl text-[#012967] mt-2" data-testid={testid}>{value}</p></Card>
);

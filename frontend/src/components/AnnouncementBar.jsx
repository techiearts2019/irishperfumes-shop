import { useEffect, useState } from "react";
import axios from "axios";
import { Sparkles } from "lucide-react";
import { API } from "@/lib/api";

export const AnnouncementBar = () => {
  const [text, setText] = useState("");
  useEffect(() => {
    axios.get(`${API}/store`).then((r) => setText(r.data?.announcement || "")).catch(() => {});
  }, []);
  if (!text) return null;
  return (
    <div data-testid="announcement-bar" className="bg-[#244235] text-[#F5EFE6] text-[11px] sm:text-xs tracking-[0.16em] uppercase text-center py-2.5 px-4 flex items-center justify-center gap-2">
      <Sparkles className="w-3.5 h-3.5 text-[#E5C77A] shrink-0" />
      <span>{text}</span>
    </div>
  );
};

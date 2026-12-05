export const LogoMark = ({ className = "w-8 h-8" }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
    <rect x="27" y="6" width="10" height="7" rx="2" fill="#C29B38" />
    <rect x="29" y="13" width="6" height="5" fill="#244235" />
    <path d="M18 24c0-3.3 2.7-6 6-6h16c3.3 0 6 2.7 6 6v24c0 4.4-3.6 8-8 8H26c-4.4 0-8-3.6-8-8V24z" fill="none" stroke="#244235" strokeWidth="2.6" />
    <g fill="#244235">
      <circle cx="32" cy="33" r="3.8" />
      <circle cx="27.6" cy="38.4" r="3.8" />
      <circle cx="36.4" cy="38.4" r="3.8" />
      <rect x="31.1" y="39" width="1.8" height="9" rx="0.9" />
    </g>
  </svg>
);

export const Logo = () => (
  <span className="flex items-center gap-2.5">
    <LogoMark className="w-8 h-8 sm:w-9 sm:h-9" />
    <span className="leading-none">
      <span className="block font-display text-xl sm:text-2xl tracking-[0.18em] text-[#244235]">IRISH</span>
      <span className="block text-[10px] tracking-[0.42em] text-[#8C6D62] -mt-0.5">PERFUMES</span>
    </span>
  </span>
);

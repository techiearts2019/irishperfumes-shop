const WORDS = ["Eau de Parfum", "Wild Clover", "Sea Mist", "Damask Rose", "Irish Moss", "Warm Amber", "Neroli", "Vetiver"];

export const Marquee = () => (
  <section className="py-10 border-y border-[#2C2825]/[0.06] bg-[#F5EFE6] overflow-hidden" data-testid="brand-marquee" aria-hidden="true">
    <div className="flex w-max marquee-track">
      {[...WORDS, ...WORDS].map((w, i) => (
        <span key={i} className="flex items-center font-display italic text-3xl sm:text-5xl text-[#012967]/80 px-8 whitespace-nowrap">
          {w}<span className="ml-16 text-[#C29B38] not-italic text-xl">✦</span>
        </span>
      ))}
    </div>
  </section>
);

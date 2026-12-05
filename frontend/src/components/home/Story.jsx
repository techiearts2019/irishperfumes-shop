import { motion } from "framer-motion";

export const Story = () => (
  <section className="max-w-7xl mx-auto px-4 sm:px-8 py-20 sm:py-28 grid lg:grid-cols-12 gap-10 lg:gap-16 items-center" data-testid="brand-story">
    <motion.div className="lg:col-span-5" initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.8 }}>
      <div className="relative aspect-[4/5] rounded-[32px] overflow-hidden bg-[#F5EFE6]">
        <img src="/images/story.jpg" alt="Perfume ingredients" className="w-full h-full object-cover" />
      </div>
    </motion.div>
    <motion.div className="lg:col-span-7" initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.8, delay: 0.1 }}>
      <p className="eyebrow mb-4">Our story</p>
      <h2 className="font-display text-4xl sm:text-5xl leading-tight text-[#012967] max-w-xl">Scents that stay close, <em className="text-[#6F7F96]">like a memory.</em></h2>
      <p className="mt-6 text-base text-[#5A524C] leading-relaxed max-w-xl">
        [Placeholder — replace with your brand story] Irish Perfumes brings together fragrances for men, women and everyone, chosen for how they feel on skin hours after the first spray.
      </p>
      <div className="mt-10 grid grid-cols-3 gap-6 max-w-lg">
        {[["Men", "Woody & fresh"], ["Women", "Floral & soft"], ["Unisex", "Made to share"]].map(([t, s]) => (
          <div key={t} className="border-t border-[#6F7F96]/30 pt-4">
            <p className="font-display text-2xl text-[#012967]">{t}</p>
            <p className="text-xs text-[#6E645E] mt-1">{s}</p>
          </div>
        ))}
      </div>
    </motion.div>
  </section>
);

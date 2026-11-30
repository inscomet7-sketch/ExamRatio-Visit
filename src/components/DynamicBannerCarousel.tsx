import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import type { DynamicBanner, Language } from '../types/exam.ts';
import { playSoundEffect } from '../utils/soundEffects.ts';

const FALLBACK_BANNER_IMG = '/media/news/exam_prep.jpg';
const ONE_HOUR_MS = 60 * 60 * 1000;

interface DynamicBannerCarouselProps {
  banners: DynamicBanner[];
  lang?: Language;
  onNavigateBanner: (targetView?: string | null, targetUrl?: string | null) => void;
}

const CATEGORY_LABEL: Record<DynamicBanner['category'], string> = {
  exam_prep: 'Exam Preparation',
  latest_papers: 'Latest Papers',
  premium_membership: 'Premium Membership',
  study_motivation: 'Study Focus',
  important_updates: 'Important Update',
};

export function DynamicBannerCarousel({
  banners,
  onNavigateBanner,
}: DynamicBannerCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [imgFallbackIds, setImgFallbackIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (banners.length === 0) {
      setActiveIndex(0);
      return;
    }
    if (activeIndex >= banners.length) {
      setActiveIndex(0);
    }
  }, [banners.length, activeIndex]);

  // Automatic 1-hour rotation
  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % banners.length);
    }, ONE_HOUR_MS);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  if (banners.length === 0) return null;

  const current = banners[activeIndex % banners.length];
  const imgSrc =
    imgFallbackIds[current.id] || !current.imageUrl ? FALLBACK_BANNER_IMG : current.imageUrl;

  return (
    <section
      aria-label="Featured ExamRatio Banners"
      className="relative overflow-hidden rounded-2xl border border-[var(--er-border)] bg-[#0F172A] shadow-xl"
    >
      <div className="relative h-[200px] sm:h-[230px] lg:h-[256px] w-full overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={current.id}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0"
          >
            <img
              src={imgSrc}
              alt={current.title}
              referrerPolicy="no-referrer"
              onError={() =>
                setImgFallbackIds((prev) => ({
                  ...prev,
                  [current.id]: true,
                }))
              }
              className="w-full h-full object-cover select-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#0B1120]/95 via-[#0B1120]/75 to-[#0B1120]/25"
            />

            <div className="relative z-10 h-full px-5 sm:px-8 py-5 flex flex-col justify-between max-w-2xl">
              <div className="space-y-1.5 sm:space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#93C5FD]">
                  {CATEGORY_LABEL[current.category] || 'Featured'}
                </span>
                <h2 className="font-display text-lg sm:text-2xl font-extrabold text-white leading-tight line-clamp-2">
                  {current.title}
                </h2>
                {current.description && (
                  <p className="text-xs sm:text-sm text-neutral-200 line-clamp-2 max-w-xl leading-relaxed">
                    {current.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    onNavigateBanner(current.targetView, current.targetUrl);
                  }}
                  className="er-btn-primary min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>{current.ctaLabel || 'Explore Now'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        {banners.length > 1 && (
          <div className="absolute bottom-4 right-4 sm:right-6 z-20 flex items-center gap-2">
            <div className="flex items-center gap-1.5 mr-1">
              {banners.map((b, idx) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`View banner ${idx + 1}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === activeIndex ? 'w-6 bg-[#3B82F6]' : 'w-2 bg-white/40 hover:bg-white/70'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                setActiveIndex((prev) => (prev - 1 + banners.length) % banners.length)
              }
              aria-label="Previous banner"
              className="w-8 h-8 rounded-lg bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveIndex((prev) => (prev + 1) % banners.length)}
              aria-label="Next banner"
              className="w-8 h-8 rounded-lg bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

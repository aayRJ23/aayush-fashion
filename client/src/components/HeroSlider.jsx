import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";

export default function HeroSlider({ slides, onJumpCategory, onScrollTo }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!slides.length || paused) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % slides.length), 5800);
    return () => clearInterval(t);
  }, [slides.length, paused]);

  if (!slides.length) {
    return <section className="hero" />;
  }

  const slide = slides[index % slides.length];

  const handleCta = (filter, target) => {
    if (filter) onJumpCategory(filter);
    else if (target) onScrollTo(target.replace("#", ""));
  };

  return (
    <section
      className="hero"
      aria-label="Featured Collections"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <AnimatePresence mode="wait">
        <motion.article
          key={index}
          className="hero-slide"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        >
          <motion.img
            src={slide.image}
            alt={slide.eyebrow}
            style={{ objectPosition: slide.position || "center center" }}
            initial={{ scale: 1.09 }}
            animate={{ scale: 1 }}
            transition={{ duration: 6.5, ease: "easeOut" }}
          />
          <div className="hero-overlay">
            <div className="container">
              <div className="hero-content">
                <motion.div
                  className="stack-badge-strip"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.08, duration: 0.5 }}
                >
                  <Sparkles size={12} /> Full-Stack React &bull; Express &bull; MongoDB Atlas
                </motion.div>

                <motion.p
                  className="eyebrow light"
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.16, duration: 0.55 }}
                >
                  {slide.eyebrow}
                </motion.p>

                <motion.h1
                  className="hero-title"
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.24, duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  dangerouslySetInnerHTML={{ __html: slide.title }}
                />

                <motion.p
                  className="hero-sub"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.34, duration: 0.6 }}
                >
                  {slide.subtitle}
                </motion.p>

                <motion.div
                  className="hero-cta"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.44, duration: 0.55 }}
                >
                  <button
                    className="btn btn-light"
                    onClick={() => handleCta(slide.ctaFilter, slide.ctaTarget)}
                  >
                    {slide.ctaText}
                  </button>
                  <button
                    className="btn btn-ghost-light"
                    onClick={() => handleCta(slide.secondaryFilter, slide.secondaryTarget)}
                  >
                    {slide.secondaryText}
                  </button>
                </motion.div>
              </div>
            </div>
          </div>
        </motion.article>
      </AnimatePresence>

      <button
        className="hero-arrow hero-prev"
        onClick={() => setIndex((i) => (i - 1 + slides.length) % slides.length)}
        aria-label="Previous slide"
      >
        <ChevronLeft size={22} />
      </button>
      <button
        className="hero-arrow hero-next"
        onClick={() => setIndex((i) => (i + 1) % slides.length)}
        aria-label="Next slide"
      >
        <ChevronRight size={22} />
      </button>

      <div className="hero-controls">
        <div className="hero-dots" role="tablist">
          {slides.map((_, i) => (
            <button
              key={i}
              className={`hero-dot ${i === index ? "active" : ""}`}
              onClick={() => setIndex(i)}
              aria-label={`Slide ${i + 1}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

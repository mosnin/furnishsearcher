"use client";

// Skiper UI 50 · Carousel_004 · https://skiper-ui.com/registry/skiper50.json
// The listing owns the photos, fullscreen viewer and Jiggicons buttons.
import { motion, useReducedMotion } from "motion/react";
import React, { useEffect, useRef, useState } from "react";
import type { Swiper as SwiperInstance } from "swiper";
import { A11y, Autoplay, EffectCreative, Pagination } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/effect-creative";
import "swiper/css/pagination";
import "swiper/css/autoplay";

import { CaretLeft, CaretRight } from "@/components/icons";
import { cn } from "@/lib/utils";

const Carousel_004 = ({
  images,
  className,
  showPagination = false,
  showNavigation = false,
  loop = true,
  autoplay = false,
  spaceBetween = 0,
  initialSlide = 0,
  onOpen,
  onChange,
  onReady,
}: {
  images: { src: string; alt: string }[];
  className?: string;
  showPagination?: boolean;
  showNavigation?: boolean;
  loop?: boolean;
  autoplay?: boolean;
  spaceBetween?: number;
  initialSlide?: number;
  onOpen?: (index: number, trigger: HTMLButtonElement) => void;
  onChange?: (index: number) => void;
  onReady?: (instance: SwiperInstance) => void;
}) => {
  const reduced = useReducedMotion();
  const swiper = useRef<SwiperInstance | null>(null);
  const [active, setActive] = useState(initialSlide);
  const many = images.length > 1;
  const auto = autoplay && many && !reduced;
  const stopped = useRef(false);
  const stop = () => {
    stopped.current = true;
    swiper.current?.autoplay?.stop();
  };

  useEffect(() => {
    const api = swiper.current;
    if (!api || !auto) {
      api?.autoplay?.stop();
      return;
    }
    // A listing can stay open under the full-screen viewer or below the fold.
    const observer = new IntersectionObserver(([entry]) => {
      if (api.destroyed || stopped.current) return;
      if (entry.intersectionRatio < 0.2) api.autoplay.stop();
      else if (!api.autoplay.running) api.autoplay.start();
    }, { threshold: 0.2 });
    observer.observe(api.el);
    return () => observer.disconnect();
  }, [auto]);

  function step(direction: number) {
    stop();
    if (direction === 1) swiper.current?.slideNext();
    else swiper.current?.slidePrev();
  }

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, translateY: 8 }}
      animate={{ opacity: 1, translateY: 0 }}
      transition={{ duration: 0.3 }}
      className={cn("getaway-gallery", className)}
      role="region"
      aria-roledescription="carousel"
      aria-label="Property photos"
      onPointerDownCapture={stop}
      onFocusCapture={stop}
      onKeyDown={event => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        step(event.key === "ArrowRight" ? 1 : -1);
      }}
    >
      <Swiper
        onSwiper={api => {
          swiper.current = api;
          onReady?.(api);
        }}
        onRealIndexChange={api => {
          setActive(api.realIndex);
          onChange?.(api.realIndex);
        }}
        touchStartPreventDefault={false}
        initialSlide={initialSlide}
        spaceBetween={spaceBetween}
        autoplay={auto ? { delay: 5200, disableOnInteraction: true, pauseOnMouseEnter: true } : false}
        speed={reduced ? 0 : 540}
        effect={reduced ? "slide" : "creative"}
        grabCursor={many}
        slidesPerView={1}
        centeredSlides
        loop={loop && many}
        pagination={showPagination && many ? {
          clickable: true, dynamicBullets: images.length > 6, dynamicMainBullets: 3,
        } : false}
        a11y={{ paginationBulletMessage: "Show photo {{index}}", slideLabelMessage: "Photo {{index}} of {{slidesLength}}" }}
        className="Carousal_004"
        creativeEffect={{
          prev: {
            shadow: true,
            origin: "left center",
            translate: ["-5%", 0, -200],
            rotate: [0, 100, 0],
          },
          next: {
            origin: "right center",
            translate: ["5%", 0, -200],
            rotate: [0, -100, 0],
          },
        }}
        modules={[EffectCreative, Pagination, Autoplay, A11y]}
      >
        {images.map((image, index) => {
          const photo = <img src={image.src} alt={image.alt} draggable={false}
            loading={index < 5 || index === active ? "eager" : "lazy"} />;
          return (
            <SwiperSlide key={image.src + index} aria-hidden={index !== active}>
              {onOpen ? (
                <button type="button" className="getaway-photo-open"
                  tabIndex={index === active ? 0 : -1}
                  aria-label={"Open photo " + (index + 1) + " of " + images.length + ": " + image.alt}
                  onClick={event => onOpen(index, event.currentTarget)}>
                  {photo}
                </button>
              ) : photo}
            </SwiperSlide>
          );
        })}
      </Swiper>
      {showNavigation && many && (
        <>
          <button type="button" aria-label="Previous listing photo" className="getaway-photo-arrow previous" onClick={() => step(-1)}>
            <CaretLeft size={18} aria-hidden />
          </button>
          <button type="button" aria-label="Next listing photo" className="getaway-photo-arrow next" onClick={() => step(1)}>
            <CaretRight size={18} aria-hidden />
          </button>
        </>
      )}
    </motion.div>
  );
};

export { Carousel_004 };
/**
 * Skiper 50 Carousel_004 — React + Swiper
 * Built with Swiper.js - Read docs to learn more https://swiperjs.com/
 * Illustrations by AarzooAly - https://x.com/AarzooAly
 *
 * License & Usage:
 * - Free to use and modify in both personal and commercial projects.
 * - Attribution to Skiper UI is required when using the free version.
 * - No attribution required with Skiper UI Pro.
 *
 * Feedback and contributions are welcome.
 *
 * Author: @gurvinder-singh02
 * Website: https://gxuri.me
 * Twitter: https://x.com/gxuri__
 */

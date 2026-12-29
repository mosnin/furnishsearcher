"use client";

// Skiper UI 54 · Carousel_006 · https://skiper-ui.com/registry/skiper54.json
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CaretLeft, CaretRight } from "@/components/icons";
import { ListingCard, type ListingCardData } from "@/components/listing-card";
import { Carousel, type CarouselApi, CarouselContent, CarouselItem } from "@/components/ui/carousel";

// The photo recedes, while prices, save controls and the city stay usable.
export function Carousel_006({ images, heading, label }: {
  images: ListingCardData[];
  heading: ReactNode;
  label: string;
}) {
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(0);
  const [near, setNear] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    // Avoid initializing a gesture engine for every city on the first frame.
    const node = root.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setNear(true);
        observer.disconnect();
      }
    }, { rootMargin: "500px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!api || !near) return;
    const update = () => setCurrent(api.selectedScrollSnap());
    update();
    api.on("select", update).on("reInit", update);
    return () => { api.off("select", update).off("reInit", update); };
  }, [api, near]);

  return (
    <Carousel ref={root} setApi={setApi} aria-label={label}
      className="getaway-city-carousel"
      opts={{ active: near, align: "start", loop: true, slidesToScroll: 1, duration: reduced ? 0 : 23 }}>
      <header className="w-showcase-header">
        {heading}
        <div>
          <button type="button" className="w-icon-button" aria-label={"Previous properties in " + label}
            onClick={() => api?.scrollPrev(!!reduced)}>
            <CaretLeft size={18} aria-hidden />
          </button>
          <button type="button" className="w-icon-button" aria-label={"Next properties in " + label}
            onClick={() => api?.scrollNext(!!reduced)}>
            <CaretRight size={18} aria-hidden />
          </button>
        </div>
      </header>
      <CarouselContent className="getaway-city-track">
        {images.map((listing, index) => (
          <CarouselItem key={listing._id} className="getaway-city-slide"
            data-current={current === index} aria-label={(index + 1) + " of " + images.length}>
            <ListingCard listing={listing} framePhoto={photo => (
              <motion.div
                className="getaway-city-cover"
                initial={false}
                animate={{
                  clipPath: current !== index
                    ? "inset(9% 0 9% 0 round 1.4rem)"
                    : "inset(0% 0 0% 0 round 1.4rem)",
                }}
                transition={{ duration: reduced ? 0 : 0.34, ease: [0.22, 1, 0.36, 1] }}
              >
                {photo}
              </motion.div>
            )} />
          </CarouselItem>
        ))}
      </CarouselContent>
    </Carousel>
  );
}

export { Carousel_006 as Skiper54 };
/**
 * Skiper 54 Carousel_006 — React + Framer Motion
 * Built with shadcn/ui And Embla Carousel - Read docs to learn more https://ui.shadcn.com/docs/components/carousel https://embla-carousel.com/
 *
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

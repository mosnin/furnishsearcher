"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Grid3x3, ImageOff, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface PhotoGalleryProps {
  photos: string[];
  title: string;
  className?: string;
}

/**
 * Listing photos: a swipeable carousel on phones, a 1+4 grid from md up, and a
 * full-screen lightbox (Radix Dialog: focus trap, Escape, scroll lock) with
 * arrow-key and swipe navigation.
 */
export function PhotoGallery({ photos, title, className }: PhotoGalleryProps) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [mobileIndex, setMobileIndex] = useState(0);
  const count = photos.length;

  const show = (i: number) => {
    setIndex(i);
    setOpen(true);
  };

  if (count === 0) {
    return (
      <div className={cn("flex aspect-[16/9] w-full items-center justify-center rounded-xl bg-muted text-muted-foreground md:aspect-auto md:h-[420px]", className)}>
        <ImageOff className="h-10 w-10 opacity-40" aria-hidden="true" />
        <span className="sr-only">No photos yet</span>
      </div>
    );
  }

  const side = photos.slice(1, 5);

  return (
    <div className={className}>
      {/* Phone: swipe carousel */}
      <div className="relative -mx-4 sm:mx-0 md:hidden">
        <div
          className="flex aspect-[4/3] snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] sm:rounded-xl [&::-webkit-scrollbar]:hidden"
          onScroll={(e) => {
            const el = e.currentTarget;
            setMobileIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
          }}
        >
          {photos.map((src, i) => (
            <button
              key={i}
              type="button"
              onClick={() => show(i)}
              className="relative h-full w-full shrink-0 snap-start bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              aria-label={`Open photo ${i + 1} of ${count}`}
            >
              <Image src={src} alt={i === 0 ? title : ""} fill priority={i === 0} sizes="100vw" className="object-cover" />
            </button>
          ))}
        </div>
        <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-foreground/70 px-2.5 py-1 text-xs font-medium text-background">
          {mobileIndex + 1} / {count}
        </span>
      </div>

      {/* md+: 1 + 4 grid */}
      <div
        className={cn(
          "relative hidden h-[420px] gap-2 overflow-hidden rounded-xl md:grid lg:h-[460px]",
          side.length >= 4 ? "grid-cols-4 grid-rows-2" : side.length >= 1 ? "grid-cols-3 grid-rows-2" : "grid-cols-1"
        )}
      >
        <button
          type="button"
          onClick={() => show(0)}
          className={cn(
            "group relative overflow-hidden bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            side.length >= 4 ? "col-span-2 row-span-2" : side.length >= 1 ? "col-span-2 row-span-2" : ""
          )}
          aria-label={`Open photo 1 of ${count}`}
        >
          <Image src={photos[0]} alt={title} fill priority sizes="(max-width: 1280px) 60vw, 720px" className="zoom-media object-cover" />
        </button>
        {side.slice(0, side.length >= 4 ? 4 : 2).map((src, i) => (
          <button
            key={i}
            type="button"
            onClick={() => show(i + 1)}
            className={cn(
              "group relative overflow-hidden bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              side.length === 1 && "row-span-2"
            )}
            aria-label={`Open photo ${i + 2} of ${count}`}
          >
            <Image src={src} alt="" fill sizes="(max-width: 1280px) 25vw, 360px" className="zoom-media object-cover" />
          </button>
        ))}
        {count > 1 && (
          <button
            type="button"
            onClick={() => show(0)}
            className="press absolute bottom-4 right-4 inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground shadow-sm transition-colors duration-fast hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Grid3x3 className="h-4 w-4" aria-hidden="true" />
            Show all {count} photos
          </button>
        )}
      </div>

      <Lightbox photos={photos} title={title} open={open} onOpenChange={setOpen} index={index} onIndex={setIndex} />
    </div>
  );
}

function Lightbox({
  photos,
  title,
  open,
  onOpenChange,
  index,
  onIndex,
}: {
  photos: string[];
  title: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  index: number;
  onIndex: (i: number) => void;
}) {
  const count = photos.length;
  const touchX = useRef<number | null>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const prev = () => onIndex((index - 1 + count) % count);
  const next = () => onIndex((index + 1) % count);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") onIndex((index - 1 + count) % count);
      if (e.key === "ArrowRight") onIndex((index + 1) % count);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, index, count, onIndex]);

  useEffect(() => {
    if (!open) return;
    const el = thumbs.current?.children[index] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [index, open]);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/95 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 flex flex-col text-white focus:outline-none"
          onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchX.current === null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) > 50) (dx > 0 ? prev : next)();
          }}
        >
          <DialogPrimitive.Title className="sr-only">Photos of {title}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Use the left and right arrow keys to move between photos.</DialogPrimitive.Description>
          <div className="flex h-14 shrink-0 items-center justify-between px-2 sm:px-4">
            <DialogPrimitive.Close
              className="press inline-flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-fast hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              aria-label="Close photos"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </DialogPrimitive.Close>
            <p className="text-sm tabular-nums text-white/80" aria-live="polite">
              {index + 1} / {count}
            </p>
            <span className="w-11" />
          </div>
          <div className="relative min-h-0 flex-1">
            <Image key={index} src={photos[index]} alt={`${title}, photo ${index + 1}`} fill sizes="100vw" className="object-contain" />
            {count > 1 && (
              <>
                <button
                  type="button"
                  onClick={prev}
                  aria-label="Previous photo"
                  className="press absolute left-2 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 transition-colors duration-fast hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:inline-flex sm:left-4"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={next}
                  aria-label="Next photo"
                  className="press absolute right-2 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 transition-colors duration-fast hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:inline-flex sm:right-4"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
          {count > 1 && (
            <div ref={thumbs} className="flex shrink-0 gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {photos.map((src, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => onIndex(i)}
                  aria-label={`Show photo ${i + 1}`}
                  aria-current={i === index}
                  className={cn(
                    "relative h-14 w-20 shrink-0 overflow-hidden rounded-md bg-white/10 transition-opacity duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                    i === index ? "opacity-100 ring-2 ring-white" : "opacity-50 hover:opacity-80"
                  )}
                >
                  <Image src={src} alt="" fill sizes="80px" className="object-cover" />
                </button>
              ))}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export default PhotoGallery;

"use client";

import { useEffect, useRef, useState } from "react";
import type { Swiper } from "swiper";
import { CaretLeft, CaretRight } from "@/components/icons";
import { Modal, Button } from "@/components/ui-system/primitives";
import { Carousel_004 } from "@/components/v1/skiper50";
import { cn } from "@/lib/utils";
import "./getaway-gallery.css";

interface PhotoGalleryProps {
  photos: string[];
  captions?: string[];
  title: string;
  className?: string;
}

export function PhotoGallery({ photos, captions = [], title, className }: PhotoGalleryProps) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const opener = useRef<HTMLElement | null>(null);
  const gallery = useRef<Swiper | null>(null);
  const viewer = useRef<Swiper | null>(null);
  const first = useRef(0);
  const images = photos.map((src, i) => ({
    src, alt: captions[i] || title + ", photo " + (i + 1),
  }));

  const show = (i: number, trigger: HTMLButtonElement) => {
    opener.current = trigger;
    first.current = i;
    gallery.current?.autoplay?.stop();
    setIndex(i);
    setOpen(true);
  };

  function changeOpen(next: boolean) {
    if (!next && gallery.current && !gallery.current.destroyed) {
      if (photos.length > 1) gallery.current.slideToLoop(index, 0);
      // The focused photo can be different after swiping the full-screen view.
      if (opener.current?.classList.contains("getaway-photo-open")) {
        opener.current = gallery.current.slides.find(slide =>
          Number(slide.dataset.swiperSlideIndex) === index)?.querySelector("button") ?? opener.current;
      }
    }
    setOpen(next);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "ArrowLeft") viewer.current?.slidePrev();
      else viewer.current?.slideNext();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  if (!photos.length) {
    return <div className={cn("public-gallery-empty", className)}>No property photos have been added.</div>;
  }

  return (
    <>
      <div className={cn("public-gallery getaway-property-photos", className)} data-count={photos.length} id="photos">
        <Carousel_004
          key={photos[0]}
          images={images} showPagination showNavigation loop autoplay spaceBetween={0}
          onOpen={show} onReady={api => { gallery.current = api; }}
        />
        <Button variant="secondary" className="public-gallery-all"
          onClick={e => show(gallery.current?.realIndex ?? 0, e.currentTarget)}>
          Show all photos
        </Button>
      </div>
      <Modal open={open} onOpenChange={changeOpen}
        title={title + " · " + (index + 1) + " of " + photos.length}
        className="public-photo-dialog" finalFocus={opener}>
        <figure className="public-gallery-stage" tabIndex={0} aria-label="Property photo viewer">
          {open && (
            <Carousel_004 images={images} initialSlide={first.current} onChange={setIndex}
              onReady={api => { viewer.current = api; }} />
          )}
          {captions[index] && <figcaption>{captions[index]}</figcaption>}
        </figure>
        <div className="public-gallery-controls">
          <Button variant="secondary" disabled={photos.length < 2}
            onClick={() => viewer.current?.slidePrev()} aria-label="Previous photo">
            <CaretLeft size={15} />
          </Button>
          <span aria-live="polite">{index + 1} / {photos.length}</span>
          <Button variant="secondary" disabled={photos.length < 2}
            onClick={() => viewer.current?.slideNext()} aria-label="Next photo">
            <CaretRight size={15} />
          </Button>
        </div>
      </Modal>
    </>
  );
}

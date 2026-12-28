"use client";

import { useEffect, useRef, useState } from "react";

export default function Hero() {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const media = video.current;
    if (!media) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compact = window.matchMedia("(max-width: 760px)");
    const play = () => {
      if (document.hidden || reduced.matches) { media.pause(); return; }
      if (!media.paused || !media.getAttribute("src")) return;
      // On iOS the muted property must already be set when playback starts.
      media.muted = true;
      media.defaultMuted = true;
      media.playsInline = true;
      void media.play().catch(() => {
        if (media.paused) setPlaying(false);
      });
    };
    const load = () => {
      setPlaying(false);
      if (reduced.matches) {
        media.pause();
        media.removeAttribute("src");
        media.load();
        return;
      }
      media.src = compact.matches
        ? "/media/getaway-mobile.mp4"
        : "/media/getaway-wide.mp4";
      play();
    };
    load();
    reduced.addEventListener("change", load);
    compact.addEventListener("change", load);
    // Some phones allow inline video only after a gesture or returning to the tab.
    document.addEventListener("pointerup", play, { passive: true });
    document.addEventListener("visibilitychange", play);
    return () => {
      reduced.removeEventListener("change", load);
      compact.removeEventListener("change", load);
      document.removeEventListener("pointerup", play);
      document.removeEventListener("visibilitychange", play);
      media.pause();
    };
  }, []);

  return (
    <section className="w-hero">
      <picture>
        <source
          media="(max-width: 760px)"
          srcSet="/media/getaway-mobile.webp"
          type="image/webp"
        />
        <source srcSet="/media/getaway-wide.webp" type="image/webp" />
        <img
          className="w-hero-media"
          src="/media/getaway-wide.webp"
          fetchPriority="high"
          alt=""
        />
      </picture>
      <video
        ref={video}
        className="w-hero-media"
        muted
        autoPlay
        playsInline
        loop
        preload="none"
        aria-hidden="true"
        disablePictureInPicture
        style={{ opacity: playing ? 1 : 0, pointerEvents: "none" }}
        onPlaying={() => setPlaying(true)}
        onError={() => setPlaying(false)}
        onEmptied={() => setPlaying(false)}
      />
      <div className="w-hero-shade" />
      <div className="w-hero-copy">
        <h1>The future of monthly stays is direct</h1>
        <p>
          Furnished homes for your next chapter, connected directly with
          property owners
        </p>
      </div>
    </section>
  );
}

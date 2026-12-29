"use client";

import { useEffect, useRef, useState } from "react";

const compactQuery = "(max-width: 760px)";
type Playback = "poster" | "video" | "animation";

export default function Hero() {
  const stage = useRef<HTMLElement>(null);
  const media = useRef<HTMLVideoElement>(null);
  const [animation, setAnimation] = useState("");
  const [playback, setPlayback] = useState<Playback>("poster");

  useEffect(() => {
    const hero = stage.current;
    if (!hero || !media.current) return;
    const player = media.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compact = window.matchMedia(compactQuery);
    const asset = (file: string) =>
      "/media/" + (compact.matches ? "mobile/" : "wide/") + file + "?v=5";
    let inView = true;
    let suspended = document.hidden;
    let disposed = false;
    let fallback = false;
    let retried = false;
    let generation = 0;
    let timer: number | undefined;
    let resumeAt = 0;
    let lastTime = -1;
    const ready = () => !disposed && !suspended && !document.hidden && inView && !reduced.matches;

    function pause() {
      ++generation;
      window.clearTimeout(timer);
      player.pause();
    }

    // A blocked autoplay attempt can be temporary on iOS. The animated
    // fallback is only displayed until a fresh foreground play succeeds.
    function useAnimation() {
      if (!ready() || fallback) return;
      pause();
      fallback = true;
      setAnimation(asset("loop.webp"));
      setPlayback("animation");
    }

    function watch() {
      window.clearTimeout(timer);
      const attempt = generation;
      timer = window.setTimeout(() => {
        if (generation !== attempt || !ready() || fallback) return;
        if (retried) return useAnimation();
        retried = true;
        start(true);
      }, 3500);
    }

    function progress() {
      if (!ready() || player.paused || player.readyState < 2 || player.currentTime === lastTime) return;
      lastTime = player.currentTime;
      retried = false;
      fallback = false;
      setPlayback("video");
      setAnimation("");
      watch();
    }

    function restorePosition() {
      if (resumeAt > 0 && resumeAt < player.duration) player.currentTime = resumeAt;
      resumeAt = 0;
    }

    function start(reload = false) {
      if (!ready()) return;
      const video = player;
      const attempt = ++generation;
      fallback = false;
      lastTime = -1;
      video.defaultMuted = video.muted = true;
      video.playsInline = true;
      if (reload || video.error || !video.getAttribute("src")) {
        if (video.currentTime > 0) resumeAt = video.currentTime;
        video.poster = asset("poster.webp");
        video.src = asset("getaway.mp4");
        video.load();
      }
      watch();
      void video.play().catch((error) => {
        if (attempt !== generation || !ready()) return;
        if (error.name === "NotAllowedError" || retried) useAnimation();
        else {
          retried = true;
          start(true);
        }
      });
    }

    function configure() {
      pause();
      setAnimation("");
      setPlayback("poster");
      fallback = retried = false;
      if (reduced.matches) {
        player.removeAttribute("src");
        player.load();
      } else if (ready()) {
        start(true);
      } else {
        player.removeAttribute("src");
      }
    }

    // Some mobile media pipelines seek early when native looping is enabled.
    // Let the final crossfade finish before rewinding the same decoded clip.
    function repeat() {
      if (!ready() || fallback) return;
      player.currentTime = 0;
      start();
    }
    function suspend() {
      suspended = true;
      pause();
    }
    function resume() {
      suspended = false;
      if (!ready()) return;
      retried = false;
      // Drop any stale low-frame-rate layer when returning from another tab.
      if (fallback) {
        setAnimation("");
        setPlayback("poster");
      }
      start(fallback);
    }
    const onVisibility = () => document.hidden ? suspend() : resume();
    const onInteraction = () => {
      if (ready() && (fallback || player.paused)) start();
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (inView === entry.isIntersecting) return;
      inView = entry.isIntersecting;
      if (!inView) pause();
      else if (ready()) resume();
    });
    observer.observe(hero);
    player.setAttribute("webkit-playsinline", "");
    player.setAttribute("muted", "");
    player.addEventListener("ended", repeat);
    player.addEventListener("loadedmetadata", restorePosition);
    player.addEventListener("playing", progress);
    player.addEventListener("timeupdate", progress);
    player.addEventListener("error", useAnimation);
    compact.addEventListener("change", configure);
    reduced.addEventListener("change", configure);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("pointerup", onInteraction, { passive: true });
    document.addEventListener("touchend", onInteraction, { passive: true });
    window.addEventListener("focus", onInteraction);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", resume);
    configure();

    return () => {
      disposed = true;
      pause();
      observer.disconnect();
      player.removeEventListener("ended", repeat);
      player.removeEventListener("loadedmetadata", restorePosition);
      player.removeEventListener("playing", progress);
      player.removeEventListener("timeupdate", progress);
      player.removeEventListener("error", useAnimation);
      compact.removeEventListener("change", configure);
      reduced.removeEventListener("change", configure);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("pointerup", onInteraction);
      document.removeEventListener("touchend", onInteraction);
      window.removeEventListener("focus", onInteraction);
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("pageshow", resume);
      player.removeAttribute("src");
      player.load();
    };
  }, []);

  return (
    <section ref={stage} className="w-hero" data-playback={playback}>
      <picture>
        <source media={compactQuery} srcSet="/media/mobile/poster.webp?v=5" />
        <img className="w-hero-media" src="/media/wide/poster.webp?v=5" fetchPriority="high" alt="" />
      </picture>
      <video ref={media} className="w-hero-media" muted playsInline preload="auto"
        data-active={playback === "video"} aria-hidden="true" disablePictureInPicture disableRemotePlayback />
      {animation && (
        <img className="w-hero-media w-hero-motion" src={animation}
          fetchPriority="high" alt="" onError={() => { setAnimation(""); setPlayback("poster"); }} />
      )}
      <div className="w-hero-shade" />
      <div className="w-hero-dissolve" aria-hidden="true" />
      <div className="w-hero-copy">
        <h1>Where’s your next <span>getaway? <span className="getaway-sun" aria-hidden>☀️</span></span></h1>
        <p>Rent a furnished home by the month, directly from the owner.</p>
      </div>
    </section>
  );
}

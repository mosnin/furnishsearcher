"use client";

import { useEffect, useRef, useState } from "react";

const compactQuery = "(max-width: 760px)";
const scenes = ["palms", "skyline", "ibiza", "pyrenees"] as const;
type Playback = "poster" | "video" | "animation";

export default function Hero() {
  const stage = useRef<HTMLElement>(null);
  const [fallbackSrc, setFallbackSrc] = useState("");
  const [playback, setPlayback] = useState<Playback>("poster");

  useEffect(() => {
    const hero = stage.current;
    if (!hero) return;
    const players = Array.from(hero.querySelectorAll("video"));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compact = window.matchMedia(compactQuery);
    let visible = true;
    let disposed = false;
    let scene = 0;
    let active = 0;
    let attempt = 0;
    let lastTime = -1;
    let timer: number | undefined;
    const current = () => players[active];
    const ready = () => !disposed && !reduced.matches && visible && !document.hidden;
    const asset = (file: string) =>
      "/media/" + (compact.matches ? "mobile/" : "wide/") + file + "?v=2";
    const src = (index: number) => asset(scenes[index] + ".mp4");

    function pause() {
      ++attempt;
      window.clearTimeout(timer);
      current().pause();
    }
    function fallback() {
      if (!ready()) return;
      pause();
      // Same moving footage, including the white transitions, when iOS disallows autoplay.
      setFallbackSrc(asset("loop.webp"));
      setPlayback("animation");
    }
    function play() {
      if (!ready()) return;
      const player = current();
      const id = ++attempt;
      player.muted = true;
      player.dataset.active = "true";
      window.clearTimeout(timer);
      timer = window.setTimeout(fallback, 3200);
      void player.play().catch(() => { if (id === attempt) fallback(); });
    }
    function start() {
      pause();
      setPlayback("poster");
      for (const player of players) {
        player.dataset.active = "false";
        player.removeAttribute("src");
        player.load();
      }
      if (reduced.matches) return;
      scene = active = 0;
      lastTime = -1;
      current().poster = asset("poster.webp");
      // Begin on a fully exposed frame. Subsequent passes fade in from white.
      current().src = src(0) + "#t=1";
      play();
    }
    function progress(event: Event) {
      const player = current();
      if (event.target !== player || !ready() || player.paused ||
          player.currentTime === lastTime || player.readyState < 2) return;
      lastTime = player.currentTime;
      setPlayback("video");
      window.clearTimeout(timer);
      timer = window.setTimeout(fallback, 2500);
      // Only load the next clip once the first frame is on screen.
      const next = players[1 - active];
      const upcoming = src((scene + 1) % scenes.length);
      if (next.getAttribute("src") !== upcoming) {
        next.removeAttribute("poster");
        next.src = upcoming;
        next.load();
      }
    }
    function advance(event: Event) {
      if (event.target !== current() || !ready()) return;
      current().dataset.active = "false";
      active = 1 - active;
      scene = (scene + 1) % scenes.length;
      lastTime = -1;
      if (current().getAttribute("src") !== src(scene)) current().src = src(scene);
      play();
    }
    function onError(event: Event) {
      if (event.target === current()) fallback();
    }
    function resume() {
      if (ready() && current().paused && !current().error) play();
    }
    function visibility() {
      if (document.hidden || !visible) pause();
      else resume();
    }
    for (const player of players) {
      player.defaultMuted = player.muted = true;
      player.playsInline = true;
      player.setAttribute("webkit-playsinline", "");
      player.setAttribute("muted", "");
      player.addEventListener("timeupdate", progress);
      player.addEventListener("ended", advance);
      player.addEventListener("error", onError);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      visibility();
    });
    observer.observe(hero);
    compact.addEventListener("change", start);
    reduced.addEventListener("change", start);
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("touchend", resume, { passive: true });
    document.addEventListener("pointerup", resume, { passive: true });
    window.addEventListener("pageshow", resume);
    start();
    return () => {
      disposed = true;
      pause();
      observer.disconnect();
      for (const player of players) {
        player.removeEventListener("timeupdate", progress);
        player.removeEventListener("ended", advance);
        player.removeEventListener("error", onError);
        player.removeAttribute("src");
        player.load();
      }
      compact.removeEventListener("change", start);
      reduced.removeEventListener("change", start);
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("touchend", resume);
      document.removeEventListener("pointerup", resume);
      window.removeEventListener("pageshow", resume);
    };
  }, []);

  return (
    <section ref={stage} className="w-hero" data-playback={playback}>
      <picture>
        <source media={compactQuery} srcSet="/media/mobile/poster.webp?v=2" />
        <img className="w-hero-media" src="/media/wide/poster.webp?v=2" fetchPriority="high" alt="" />
      </picture>
      {[0, 1].map((slot) => (
        <video key={slot} className="w-hero-media" muted playsInline preload="auto"
          aria-hidden="true" disablePictureInPicture disableRemotePlayback />
      ))}
      {playback === "animation" && (
        <img className="w-hero-media w-hero-motion" src={fallbackSrc}
          fetchPriority="high" alt="" onError={() => setPlayback("poster")} />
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

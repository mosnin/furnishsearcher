"use client";

import { Pause, Play } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

const compactQuery = "(max-width: 760px)";
const scenes = ["palms", "skyline", "ibiza", "pyrenees"] as const;
type Playback = "poster" | "video" | "animation" | "paused";

export default function Hero() {
  const stage = useRef<HTMLElement>(null);
  const toggle = useRef<() => void>(() => {});
  const [fallbackSrc, setFallbackSrc] = useState("");
  const [playback, setPlayback] = useState<Playback>("poster");

  useEffect(() => {
    const hero = stage.current;
    if (!hero) return;
    const players = Array.from(hero.querySelectorAll("video"));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compact = window.matchMedia(compactQuery);
    let stopped = reduced.matches;
    let visible = true;
    let disposed = false;
    let scene = 0;
    let active = 0;
    let attempt = 0;
    let lastTime = -1;
    let timer: number | undefined;
    const current = () => players[active];
    const ready = () => !disposed && !stopped && visible && !document.hidden;
    const src = (index: number) =>
      "/media/" + (compact.matches ? "mobile/" : "wide/") + scenes[index] + ".mp4";

    function pause() {
      ++attempt;
      window.clearTimeout(timer);
      current().pause();
    }
    function fallback() {
      if (!ready()) return;
      pause();
      // Same moving footage, including the white transitions, when iOS disallows autoplay.
      setFallbackSrc(compact.matches ? "/media/mobile/loop.webp" : "/media/wide/loop.webp");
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
      if (stopped) {
        setPlayback("paused");
        return;
      }
      scene = active = 0;
      lastTime = -1;
      setPlayback("poster");
      players[1].dataset.active = "false";
      players[1].removeAttribute("src");
      current().poster = compact.matches ? "/media/mobile/poster.webp" : "/media/wide/poster.webp";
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
    function preference() {
      stopped = reduced.matches;
      start();
    }
    toggle.current = () => {
      stopped = !stopped;
      if (stopped) {
        pause();
        setPlayback("paused");
      } else if (!current().getAttribute("src") || current().error) start();
      else play();
    };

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
    reduced.addEventListener("change", preference);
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
      reduced.removeEventListener("change", preference);
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("touchend", resume);
      document.removeEventListener("pointerup", resume);
      window.removeEventListener("pageshow", resume);
    };
  }, []);

  const paused = playback === "paused";
  const Icon = paused ? Play : Pause;
  return (
    <section ref={stage} className="w-hero" data-playback={playback}>
      <picture>
        <source media={compactQuery} srcSet="/media/mobile/poster.webp" />
        <img className="w-hero-media" src="/media/wide/poster.webp" fetchPriority="high" alt="" />
      </picture>
      {[0, 1].map((slot) => (
        <video key={slot} className="w-hero-media" muted playsInline preload="auto"
          aria-hidden="true" disablePictureInPicture disableRemotePlayback />
      ))}
      {playback === "animation" && (
        <img className="w-hero-media w-hero-motion" src={fallbackSrc}
          fetchPriority="high" alt="" onError={() => toggle.current()} />
      )}
      <div className="w-hero-shade" />
      <div className="w-hero-dissolve" aria-hidden="true" />
      <div className="w-hero-copy">
        <h1>The future of monthly stays is direct</h1>
        <p>Furnished homes for your next chapter, connected directly with property owners</p>
      </div>
      <button type="button" className="w-hero-toggle" onClick={() => toggle.current()}
        aria-label={paused ? "Play background video" : "Pause background video"}>
        <Icon weight="fill" size={14} aria-hidden />
      </button>
    </section>
  );
}

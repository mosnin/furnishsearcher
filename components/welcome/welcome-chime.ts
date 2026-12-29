"use client";

import { useEffect } from "react";
import aurora from "@/components/sounds/aurora";
import { preloadSound, unlockSound, useSound } from "@/components/sounds/react-bits-sound";

// Aurora has a rising pink noise layer. Keep the chimes and the original
// settings, and use the same noise-free recipe if the MP3 can't decode.
const chime = { ...aurora, layers: aurora.layers.filter(layer => layer.type !== "noise") };
const tuning = {
  pitch: -7, tone: 0.57, length: 0.87, space: 0.78, punch: 0.6, variation: 0.16,
  renderedSrc: "/sounds/aurora-clear.mp3",
};

export const prepareChime = () => preloadSound(chime, tuning);

export function useWelcomeChime(started: boolean) {
  const play = useSound(chime, tuning);
  useEffect(() => {
    const restore = () => { if (!document.hidden) unlockSound(); };
    // Also handles a standalone replay with no prior activation. Retrying
    // resumes the existing audio graph, without scheduling another chime.
    const lifetime = new AbortController();
    const opts = { capture: true, passive: true, signal: lifetime.signal };
    for (const event of ["pointerup", "touchend", "click", "keydown", "visibilitychange"]) {
      document.addEventListener(event, restore, opts);
    }
    return () => lifetime.abort();
  }, []);
  useEffect(() => {
    if (!started) return;
    const lifetime = new AbortController();
    play(lifetime.signal);
    return () => lifetime.abort();
  }, [play, started]);
}

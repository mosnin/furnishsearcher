"use client";

import { Player, type PlayerRef } from "@remotion/player";
import { useEffect, useRef } from "react";
import { Brand } from "@/components/brand";
import { preloadSound, useSound } from "@/components/sounds/react-bits-sound";
import aurora from "@/components/sounds/aurora";
import { film, GetawayWelcome, shots, places } from "./film";

const tuning = { pitch: -7, tone: 0.57, length: 0.87, space: 0.78, punch: 0.6, variation: 0.16 };

let media: Promise<unknown> | undefined;
export function prepareMedia() {
  if (!media) {
    const urls = [...places.map(place => place.photo), ...shots, "/brand/getaway-mark.svg", "/brand/getaway-wordmark.svg"];
    media = Promise.all(urls.map(src => {
      const image = new Image();
      image.src = src;
      return image.decode().catch(() => undefined);
    }));
    try { preloadSound(aurora, tuning); } catch { /* The film can run silently. */ }
  }
  return media;
}

export function WelcomePlayer({ visible, onStart, onFinish }: {
  visible: boolean; onStart: () => void; onFinish: () => void;
}) {
  const player = useRef<PlayerRef>(null);
  const played = useRef(false);
  const play = useSound(aurora, tuning);
  useEffect(() => {
    const current = player.current;
    if (!current) return;
    if (!visible) {
      if (played.current) current.pause();
      return;
    }
    let active = true;
    current.addEventListener("ended", onFinish);
    const start = () => {
      if (!active) return;
      active = false;
      current.play();
      if (!played.current) {
        played.current = true;
        onStart();
        play();
      }
    };
    // Start once the destination photos are available, even on a cold cache.
    const timer = window.setTimeout(start, 2000);
    void prepareMedia().then(start, start);
    return () => {
      active = false;
      window.clearTimeout(timer);
      current.removeEventListener("ended", onFinish);
    };
  }, [visible, onStart, onFinish, play]);

  return (
    <div className="getaway-welcome-film" data-welcome="playing" aria-hidden>
      <Player ref={player} component={GetawayWelcome} durationInFrames={film.durationInFrames}
        fps={film.fps} compositionWidth={film.width} compositionHeight={film.height}
        controls={false} loop={false} clickToPlay={false} allowFullscreen={false}
        doubleClickToFullscreen={false} spaceKeyToPlayOrPause={false}
        numberOfSharedAudioTags={0} style={{ width: "100%", background: "transparent" }}
        errorFallback={() => <Brand size={42} />} />
    </div>
  );
}

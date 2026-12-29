"use client";

import { Player, type PlayerRef } from "@remotion/player";
import { useEffect, useRef } from "react";
import { Brand } from "@/components/brand";
import { useSound } from "@/components/sounds/react-bits-sound";
import aurora from "@/components/sounds/aurora";
import { film, GetawayWelcome, shots, places } from "./film";

const tuning = { pitch: -7, tone: 0.57, length: 0.87, space: 0.78, punch: 0.6, variation: 0.16 };

export function WelcomePlayer({ running, onFinish }: { running: boolean; onFinish: () => void }) {
  const player = useRef<PlayerRef>(null);
  const played = useRef(false);
  const play = useSound(aurora, tuning);
  useEffect(() => {
    for (const src of [...places.map(place => place.photo), ...shots, "/brand/getaway-mark.svg", "/brand/getaway-wordmark.svg"]) {
      const image = new Image();
      image.src = src;
      void image.decode().catch(() => undefined);
    }
  }, []);
  useEffect(() => {
    const current = player.current;
    if (!running || !current) return;
    current.addEventListener("ended", onFinish);
    if (!played.current) {
      played.current = true;
      current.play();
      play();
    }
    return () => current.removeEventListener("ended", onFinish);
  }, [running, onFinish, play]);

  if (!running) return null;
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

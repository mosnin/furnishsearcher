"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { Play } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// The player bundle loads only after the guest asks to play.
const MuxPlayerReact = dynamic(() => import("@mux/mux-player-react"), {
  ssr: false,
  loading: () => <Skeleton className="absolute inset-0 rounded-none" />,
});

export const muxPoster = (playbackId: string, width = 1280) =>
  `https://image.mux.com/${encodeURIComponent(playbackId)}/thumbnail.webp?width=${width}&fit_mode=smartcrop`;

interface MuxVideoProps {
  playbackId: string;
  title: string;
  /** "16:9" style or a number; defaults to 16:9. */
  aspectRatio?: string | number | null;
  durationSec?: number | null;
  className?: string;
}

function ratio(a: MuxVideoProps["aspectRatio"]) {
  if (typeof a === "number" && a > 0) return a;
  if (typeof a === "string") {
    const [w, h] = a.split(":").map(Number);
    if (w > 0 && h > 0) return w / h;
  }
  return 16 / 9;
}

const fmtDuration = (s: number) => {
  const total = Math.round(s);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

/** Poster first, Mux Player on demand (playsInline, no autoplay before the click). */
export function MuxVideo({ playbackId, title, aspectRatio, durationSec, className }: MuxVideoProps) {
  const [active, setActive] = useState(false);
  const r = ratio(aspectRatio);
  return (
    <div className={cn("relative w-full overflow-hidden rounded-xl bg-foreground", className)} style={{ aspectRatio: String(Math.max(r, 4 / 5)) }}>
      {active ? (
        <MuxPlayerReact
          playbackId={playbackId}
          streamType="on-demand"
          metadata={{ video_title: title }}
          playsInline
          autoPlay
          poster={muxPoster(playbackId)}
          accentColor="hsl(var(--primary))"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        />
      ) : (
        <button
          type="button"
          onClick={() => setActive(true)}
          className="group absolute inset-0 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          aria-label={`Play video tour: ${title}`}
        >
          <Image src={muxPoster(playbackId)} alt="" fill sizes="(max-width: 1024px) 100vw, 768px" className="zoom-media object-cover" />
          <span className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" aria-hidden="true" />
          <span className="press relative inline-flex h-16 w-16 items-center justify-center rounded-full bg-card/95 text-foreground shadow-lg transition-transform duration-base ease-out-expo group-hover:scale-105">
            <Play className="ml-1 h-7 w-7 fill-current" aria-hidden="true" />
          </span>
          {durationSec ? (
            <span className="absolute bottom-3 right-3 rounded-md bg-black/70 px-2 py-0.5 text-xs font-medium tabular-nums text-white">
              {fmtDuration(durationSec)}
            </span>
          ) : null}
        </button>
      )}
    </div>
  );
}

export default MuxVideo;

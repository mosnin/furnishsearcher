"use client";

import dynamic from "next/dynamic";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import styles from "./listing-video.module.css";

// The player reads `window` when imported and is large, so it never renders on
// the server and its code loads only where a video exists. The `lazy` entry
// also waits until the player scrolls into view before loading the element.
const MuxPlayer = dynamic(() => import("@mux/mux-player-react/lazy"), {
  ssr: false,
  loading: () => <span className={styles.placeholder} aria-hidden="true" />,
});

/** "16:9" -> "16 / 9" for CSS aspect-ratio; anything else falls back to 16 / 9. */
export function cssAspectRatio(ratio: string | undefined) {
  const match = ratio?.match(/^(\d{1,4}):(\d{1,4})$/);
  if (!match || Number(match[1]) === 0 || Number(match[2]) === 0)
    return "16 / 9";
  return `${match[1]} / ${match[2]}`;
}

/** One Mux video, monochrome controls, sized to the video's own ratio. */
export function VideoPlayer({
  playbackId,
  title,
  aspectRatio,
  className,
}: {
  playbackId: string;
  title: string;
  aspectRatio?: string;
  className?: string;
}) {
  return (
    <div
      className={[styles.frame, className].filter(Boolean).join(" ")}
      style={{ aspectRatio: cssAspectRatio(aspectRatio) }}
    >
      <MuxPlayer
        loading="viewport"
        playbackId={playbackId}
        streamType="on-demand"
        title={title}
        accentColor="#ffffff"
        primaryColor="#ffffff"
        secondaryColor="#00000066"
        disableTracking
        className={styles.player}
      />
    </div>
  );
}

/**
 * The listing's video tour for the public listing page (area F2 mounts it in the
 * listing detail). Renders nothing until there is a ready, reviewed video, so it
 * can sit in the page unconditionally. It uses the property page's own section
 * rhythm (`.w-property-section`: hairline, 38px padding, 23px heading).
 */
export function ListingVideo({
  listingId,
  title,
  className,
}: {
  listingId: Id<"listings">;
  /** Listing title, for the player's accessible name. */
  title: string;
  className?: string;
}) {
  const videos = useQuery(api.media.forListing, { listingId });
  const video = videos?.[0];
  if (!video) return null;
  return (
    <section
      className={["w-property-section", className].filter(Boolean).join(" ")}
      aria-label="Video tour"
    >
      <h2>Video tour</h2>
      <VideoPlayer
        playbackId={video.playbackId}
        aspectRatio={video.aspectRatio}
        title={`Video tour of ${title}`}
      />
    </section>
  );
}

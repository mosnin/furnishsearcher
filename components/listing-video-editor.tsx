"use client";

import { useEffect, useRef, useState } from "react";
import { useAction, useQuery } from "convex/react";
import { toast } from "sonner";
import { FilmStrip, Trash, UploadSimple } from "@phosphor-icons/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button, Modal, Status } from "@/components/ui-system/primitives";
import { VideoPlayer } from "@/components/listing-video";
import { errorMessage } from "@/lib/errors";
import {
  MAX_VIDEO_BYTES,
  MAX_VIDEO_SECONDS,
  formatVideoDuration,
} from "@/lib/mux";
import styles from "./listing-video-editor.module.css";

type Transfer =
  | { phase: "idle" }
  | { phase: "starting" }
  | { phase: "uploading"; percent: number }
  | { phase: "sent" };

/** Sends the file straight to Mux's signed upload URL, reporting progress. */
function putFile(
  url: string,
  file: File,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable)
        onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(new Error("The video upload did not finish. Try again."));
    request.onerror = () =>
      reject(new Error("The video upload did not finish. Try again."));
    request.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", () => request.abort(), { once: true });
    request.send(file);
  });
}

/** Reads the duration from the file itself, so a long video is refused early. */
function readDuration(file: File) {
  return new Promise<number | undefined>((resolve) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    let settled = false;
    const done = (value: number | undefined) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(value);
    };
    // Some browsers never report metadata for codecs they cannot play; the
    // server still enforces the limit, so give up quietly after a few seconds.
    const timer = window.setTimeout(() => done(undefined), 5000);
    video.preload = "metadata";
    video.onloadedmetadata = () =>
      done(Number.isFinite(video.duration) ? video.duration : undefined);
    video.onerror = () => done(undefined);
    video.src = url;
  });
}

/**
 * Video tour section of the listing editor (edit page). The owner or an admin
 * uploads one video straight to Mux; webhooks move it to ready. Any change to a
 * ready video sends the listing back to staff review (decision D7), which the
 * copy states before the owner acts. Renders nothing when Mux is not
 * configured and the listing has no video.
 */
export function ListingVideoEditor({
  listingId,
  listingTitle,
  live = false,
  onBusyChange,
}: {
  listingId: Id<"listings">;
  listingTitle: string;
  /** The listing is approved at its current revision, so a ready video shows. */
  live?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const editor = useQuery(api.media.forEditor, { listingId });
  const createUpload = useAction(api.media.createVideoUpload);
  const removeVideo = useAction(api.media.deleteVideo);
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [transfer, setTransfer] = useState<Transfer>({ phase: "idle" });
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);

  const busy = transfer.phase === "starting" || transfer.phase === "uploading";
  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange]);
  useEffect(() => () => abort.current?.abort(), []);

  const video = editor?.videos[0];
  // The server row moves on through webhooks; drop the local "sent" state
  // once it has.
  useEffect(() => {
    if (transfer.phase === "sent" && video && video.status !== "waiting_upload")
      setTransfer({ phase: "idle" });
  }, [transfer.phase, video]);

  if (editor === undefined)
    return (
      <section className={styles.section} aria-busy="true">
        <span className={`ds-skeleton ${styles.skeleton}`} />
      </section>
    );
  if (editor === null || (!editor.enabled && !video)) return null;

  async function choose(file: File | undefined) {
    if (input.current) input.current.value = "";
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      toast.error("Choose a video file, such as MP4 or MOV.");
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      toast.error("Videos can be up to 1 GB.");
      return;
    }
    const seconds = await readDuration(file);
    if (seconds !== undefined && seconds > MAX_VIDEO_SECONDS + 1) {
      toast.error(
        `Videos can be up to ${MAX_VIDEO_SECONDS / 60} minutes long.`,
      );
      return;
    }
    setTransfer({ phase: "starting" });
    const controller = new AbortController();
    abort.current = controller;
    let started: Id<"listingVideos"> | null = null;
    try {
      const upload = await createUpload({ listingId });
      if (!upload.enabled) {
        toast.error("Video uploads are not available yet.");
        setTransfer({ phase: "idle" });
        return;
      }
      started = upload.videoId;
      setTransfer({ phase: "uploading", percent: 0 });
      await putFile(
        upload.uploadUrl,
        file,
        (percent) => setTransfer({ phase: "uploading", percent }),
        controller.signal,
      );
      setTransfer({ phase: "sent" });
    } catch (error) {
      setTransfer({ phase: "idle" });
      // The file never reached Mux: drop the reserved row and cancel the Mux
      // upload, so the slot frees up instead of showing "processing" for an
      // hour until Mux times the upload out.
      if (started)
        void removeVideo({ videoId: started }).catch(() => undefined);
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.error(
        errorMessage(error, "The video upload did not finish. Try again."),
      );
    } finally {
      abort.current = null;
    }
  }

  async function remove() {
    if (!video) return;
    setRemoving(true);
    try {
      await removeVideo({ videoId: video._id });
      setConfirming(false);
      toast.success(
        video.status === "ready"
          ? "Video removed. The listing is back in staff review."
          : "Video removed",
      );
    } catch (error) {
      toast.error(
        errorMessage(error, "Could not remove the video. Try again."),
      );
    } finally {
      setRemoving(false);
    }
  }

  const processing =
    transfer.phase === "sent" ||
    video?.status === "processing" ||
    (video?.status === "waiting_upload" && !busy);
  const duration = formatVideoDuration(video?.durationSeconds);
  // A reserved upload this page did not send: the owner left mid-upload.
  const unfinished =
    video?.status === "waiting_upload" && transfer.phase !== "sent";

  return (
    <section className={styles.section} aria-labelledby="listing-video-title">
      <header className={styles.header}>
        <div>
          <h3 id="listing-video-title">Video tour</h3>
          <p>
            One video, up to {MAX_VIDEO_SECONDS / 60} minutes. Video changes
            save right away, and a new or removed video sends the listing back
            to staff review.
          </p>
        </div>
        {video && !busy && (
          <Status
            tone={
              video.status === "ready"
                ? "positive"
                : video.status === "errored"
                  ? "critical"
                  : "caution"
            }
          >
            {video.status === "ready"
              ? "Ready"
              : video.status === "errored"
                ? "Not usable"
                : unfinished
                  ? "Not finished"
                  : "Processing"}
          </Status>
        )}
      </header>

      {busy && (
        <div className={styles.progress} role="status">
          <div className={styles.progressLabel}>
            <span>
              {transfer.phase === "starting"
                ? "Preparing upload…"
                : `Uploading video… ${transfer.percent}%`}
            </span>
            <Button
              variant="ghost"
              onClick={() => abort.current?.abort()}
              disabled={transfer.phase === "starting"}
            >
              Cancel
            </Button>
          </div>
          <div className="ds-progress-track" aria-hidden="true">
            <span
              style={{
                width: `${transfer.phase === "uploading" ? transfer.percent : 2}%`,
              }}
            />
          </div>
        </div>
      )}

      {!busy && video?.status === "ready" && video.playbackId && (
        <div className={styles.ready}>
          <VideoPlayer
            playbackId={video.playbackId}
            aspectRatio={video.aspectRatio}
            title={`Video tour of ${listingTitle}`}
            className={styles.preview}
          />
          <div className={styles.row}>
            <span className={styles.meta}>
              {duration ? `${duration} · ` : ""}
              {live
                ? "Shown on the listing page"
                : "Shown after staff approve this revision"}
            </span>
            <Button variant="secondary" onClick={() => setConfirming(true)}>
              <Trash size={14} />
              Remove video
            </Button>
          </div>
        </div>
      )}

      {!busy && processing && video && video.status !== "ready" && (
        <div className={styles.row}>
          <span className={styles.meta} role="status">
            {unfinished
              ? "This upload has not finished. If you left this page while it was uploading, remove it and upload the video again."
              : "Mux is preparing the video. This usually takes a minute or two; this page updates by itself."}
          </span>
          <Button variant="secondary" onClick={() => setConfirming(true)}>
            <Trash size={14} />
            Remove
          </Button>
        </div>
      )}

      {!busy && video?.status === "errored" && (
        <div className={styles.row}>
          <span className={styles.error} role="alert">
            {video.error ?? "This video could not be used."}
          </span>
          <Button variant="secondary" onClick={remove} disabled={removing}>
            <Trash size={14} />
            {removing ? "Removing…" : "Remove"}
          </Button>
        </div>
      )}

      {!busy && !processing && (!video || video.status === "errored") && (
        <div className={styles.empty}>
          <FilmStrip size={20} aria-hidden="true" />
          <div>
            <strong>Add a short walkthrough</strong>
            <span>MP4 or MOV, up to 1 GB. Landscape works best.</span>
          </div>
          <Button
            variant="secondary"
            disabled={!editor.enabled}
            onClick={() => input.current?.click()}
          >
            <UploadSimple size={14} />
            {video ? "Upload another video" : "Upload video"}
          </Button>
          <input
            ref={input}
            type="file"
            accept="video/*"
            hidden
            aria-label="Choose a video file"
            onChange={(event) => choose(event.target.files?.[0])}
          />
        </div>
      )}

      <Modal
        open={confirming}
        onOpenChange={(open) => !removing && setConfirming(open)}
        title="Remove this video?"
        description={
          video?.status === "ready"
            ? "The listing goes back to staff review, and stays hidden from travelers until it is approved again."
            : "The upload stops and the video is deleted."
        }
      >
        <footer className="ds-dialog-footer">
          <Button
            variant="secondary"
            onClick={() => setConfirming(false)}
            disabled={removing}
          >
            Keep video
          </Button>
          <Button variant="danger" onClick={remove} disabled={removing}>
            {removing ? "Removing…" : "Remove video"}
          </Button>
        </footer>
      </Modal>
    </section>
  );
}

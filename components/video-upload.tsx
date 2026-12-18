"use client";

import { useId, useRef, useState } from "react";
import { useAction, useQuery } from "convex/react";
import { CheckCircle2, CircleAlert, Film, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { xhrUpload } from "@/components/photo-upload";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

export type VideoStatus = "waiting_upload" | "processing" | "ready" | "errored";

export interface VideoRow {
  _id: string;
  status: VideoStatus;
  durationSec?: number;
  createdAt: number;
  error?: string;
}

const MAX_VIDEO_BYTES = 2 * 1024 * 1024 * 1024;
const MAX_VIDEOS = 3;

const STATUS: Record<VideoStatus, { label: string; tone: string; icon: typeof Film }> = {
  waiting_upload: { label: "Waiting for upload", tone: "text-muted-foreground", icon: Loader2 },
  processing: { label: "Processing", tone: "text-warning", icon: Loader2 },
  ready: { label: "Ready", tone: "text-success", icon: CheckCircle2 },
  errored: { label: "Failed", tone: "text-destructive", icon: CircleAlert },
};

function duration(sec?: number) {
  if (!sec) return null;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Presentational: status list + picker. `progress` is 0..1 while uploading, null otherwise. */
export function VideoUploadView({
  enabled,
  videos,
  progress,
  deletingId,
  onPick,
  onDelete,
}: {
  enabled: boolean | undefined;
  videos: VideoRow[] | undefined;
  progress: number | null;
  deletingId?: string | null;
  onPick: (file: File) => void;
  onDelete: (id: string) => void;
}) {
  const inputId = useId();
  const ref = useRef<HTMLInputElement>(null);

  if (enabled === undefined || videos === undefined) {
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-14 rounded-xl" />
      </div>
    );
  }
  if (!enabled) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-dashed border-border bg-muted/30 p-5">
        <Film className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
        <div>
          <p className="text-sm font-medium text-foreground">Video tours aren&apos;t available yet</p>
          <p className="mt-0.5 text-sm text-muted-foreground">Your listing works without one. We&apos;ll let hosts know when video tours open up.</p>
        </div>
      </div>
    );
  }

  const active = videos.filter((v) => v.status !== "errored").length;
  const canAdd = active < MAX_VIDEOS && progress === null;

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center rounded-xl border-2 border-dashed border-border bg-muted/30 px-6 py-8 text-center">
        <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-primary">
          <Film className="h-5 w-5" aria-hidden />
        </span>
        <p className="text-sm font-medium text-foreground">A 30 to 90 second walkthrough helps guests decide faster</p>
        <p className="mt-1 text-xs text-muted-foreground">MP4 or MOV, up to 2 GB. Up to {MAX_VIDEOS} videos. Videos are processed before guests can see them.</p>
        {progress !== null ? (
          <div className="mt-4 w-full max-w-xs" aria-live="polite">
            <div
              className="h-2 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-label="Video upload progress"
              aria-valuenow={Math.round(progress * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="h-full origin-left bg-primary transition-transform duration-base" style={{ transform: `scaleX(${progress})` }} />
            </div>
            <p className="mt-1 text-xs tabular-nums text-muted-foreground">Uploading… {Math.round(progress * 100)}%</p>
          </div>
        ) : (
          <Button type="button" className="press mt-4 h-11 gap-2" disabled={!canAdd} onClick={() => ref.current?.click()}>
            <Upload className="h-4 w-4" aria-hidden /> Upload video
          </Button>
        )}
        <label htmlFor={inputId} className="sr-only">
          Listing video
        </label>
        <input
          id={inputId}
          ref={ref}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,video/*"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            if (!f.type.startsWith("video/")) return void toast.error("Choose a video file.");
            if (f.size > MAX_VIDEO_BYTES) return void toast.error("Videos can be up to 2 GB.");
            onPick(f);
          }}
        />
      </div>

      {videos.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {videos.map((v, i) => {
            const meta = STATUS[v.status];
            const Icon = meta.icon;
            return (
              <li key={v._id} className="flex items-center gap-3 px-4 py-3">
                <Film className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">
                    Video {i + 1}
                    {duration(v.durationSec) && <span className="font-normal text-muted-foreground"> · {duration(v.durationSec)}</span>}
                  </p>
                  <p className={cn("flex items-center gap-1 text-xs", meta.tone)}>
                    <Icon className={cn("h-3.5 w-3.5", (v.status === "processing" || v.status === "waiting_upload") && "animate-spin")} aria-hidden />
                    {meta.label}
                    {v.status === "errored" && v.error && <span className="text-muted-foreground"> · {v.error}</span>}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="press h-11 w-11 text-muted-foreground hover:text-destructive"
                  aria-label={`Delete video ${i + 1}`}
                  disabled={deletingId === v._id}
                  onClick={() => onDelete(v._id)}
                >
                  {deletingId === v._id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Mux direct upload for a listing: createVideoUpload -> PUT with progress -> status from getForListing. */
export function VideoUpload({ listingId }: { listingId: Id<"listings"> }) {
  const data = useQuery(api.media.getForListing, { listingId });
  const createUpload = useAction(api.media.createVideoUpload);
  const deleteVideo = useAction(api.media.deleteVideo);
  const [progress, setProgress] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [disabledByServer, setDisabledByServer] = useState(false);

  const onPick = async (file: File) => {
    setProgress(0);
    try {
      const res = await createUpload({ listingId });
      if (!res.enabled) {
        setDisabledByServer(true);
        return;
      }
      await xhrUpload(res.uploadUrl, file, setProgress, "PUT");
      toast.success("Video uploaded. It will appear once processing finishes.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setProgress(null);
    }
  };

  const onDelete = async (id: string) => {
    if (!window.confirm("Delete this video? This can't be undone.")) return;
    setDeletingId(id);
    try {
      await deleteVideo({ videoId: id as Id<"listingVideos"> });
      toast.success("Video deleted");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <VideoUploadView
      enabled={disabledByServer ? false : data?.enabled}
      videos={data?.videos as VideoRow[] | undefined}
      progress={progress}
      deletingId={deletingId}
      onPick={onPick}
      onDelete={onDelete}
    />
  );
}

export default VideoUpload;

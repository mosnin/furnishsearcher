"use client";

import { useCallback, useLayoutEffect, useId, useRef, useState, type DragEvent } from "react";
import { useConvex, useMutation } from "convex/react";
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ListingThumb } from "@/components/bookings/media";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

/** A stored photo: `value` is what the backend receives (storage id or https URL), `url` is for display. */
export interface PhotoItem {
  value: string;
  url: string;
}

export type Uploader = (file: File, onProgress: (fraction: number) => void) => Promise<PhotoItem>;

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/heic";

/** PUT/POST a file with upload progress (fetch has no upload progress). */
export function xhrUpload(url: string, file: File, onProgress: (f: number) => void, method: "POST" | "PUT" = "POST") {
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    if (file.type) xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve(xhr.responseText) : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection and try again."));
    xhr.send(file);
  });
}

/** Uploads to Convex storage: generateUploadUrl -> POST -> storage id; display URL via files.getUrl. */
export function useConvexUploader(): Uploader {
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const convex = useConvex();
  return useCallback(
    async (file, onProgress) => {
      const uploadUrl = await generateUploadUrl();
      const body = await xhrUpload(uploadUrl, file, onProgress);
      const { storageId } = JSON.parse(body) as { storageId: Id<"_storage"> };
      const url = await convex.query(api.files.getUrl, { storageId });
      if (!url) throw new Error("Upload finished but the file could not be found.");
      return { value: storageId, url };
    },
    [generateUploadUrl, convex]
  );
}

export function validateImage(file: File): string | null {
  if (!file.type.startsWith("image/")) return `${file.name} is not an image.`;
  if (file.size > MAX_PHOTO_BYTES) return `${file.name} is larger than 10 MB.`;
  return null;
}

interface Pending {
  id: string;
  name: string;
  preview: string;
  progress: number;
}

/**
 * Multi-photo uploader: drop or pick many files, reorder (drag or arrow buttons),
 * first photo is the cover, remove. Controlled via `value` / `onChange`.
 */
export function PhotoUpload({
  value,
  onChange,
  uploader,
  max = 30,
  className,
  invalid,
  describedBy,
}: {
  value: PhotoItem[];
  onChange: (next: PhotoItem[]) => void;
  uploader: Uploader;
  max?: number;
  className?: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  }, [value]);

  const remaining = max - value.length - pending.length;

  const addFiles = async (files: File[]) => {
    const accepted: File[] = [];
    for (const f of files) {
      const err = validateImage(f);
      if (err) toast.error(err);
      else accepted.push(f);
    }
    if (accepted.length > remaining) {
      toast.error(`You can add ${Math.max(0, remaining)} more photo${remaining === 1 ? "" : "s"} (max ${max}).`);
      accepted.splice(Math.max(0, remaining));
    }
    await Promise.all(
      accepted.map(async (file) => {
        const id = `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`;
        const preview = URL.createObjectURL(file);
        setPending((p) => [...p, { id, name: file.name, preview, progress: 0 }]);
        try {
          const item = await uploader(file, (f) => setPending((p) => p.map((x) => (x.id === id ? { ...x, progress: f } : x))));
          // Several uploads can finish before the parent re-renders; append to the
          // freshest list (not the render-time `value`) so none overwrite each other.
          const next = [...latest.current, item];
          latest.current = next;
          onChange(next);
        } catch (e) {
          toast.error(errorMessage(e, `Couldn't upload ${file.name}.`));
        } finally {
          URL.revokeObjectURL(preview);
          setPending((p) => p.filter((x) => x.id !== id));
        }
      })
    );
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= value.length || from === to) return;
    const next = [...value];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (dragIndex !== null) return;
    void addFiles(Array.from(e.dataTransfer.files));
  };

  return (
    <div className={cn("space-y-4", className)}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (dragIndex === null) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors duration-fast",
          dragOver ? "border-primary bg-primary/5" : invalid ? "border-destructive/50" : "border-border bg-muted/30"
        )}
      >
        <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-primary">
          <ImagePlus className="h-5 w-5" aria-hidden />
        </span>
        <p className="text-sm font-medium text-foreground">Drag photos here or</p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={remaining <= 0}
          aria-describedby={describedBy}
          className="press mt-2 inline-flex min-h-[44px] items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50"
        >
          Choose photos
        </button>
        <label htmlFor={inputId} className="sr-only">
          Upload listing photos
        </label>
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            void addFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <p className="mt-2 text-xs text-muted-foreground">
          JPG, PNG or WebP, up to 10 MB each. {value.length} of {max} added.
        </p>
      </div>

      {(value.length > 0 || pending.length > 0) && (
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label="Photos, in display order">
          {value.map((photo, i) => (
            <li
              key={photo.value}
              draggable
              onDragStart={() => setDragIndex(i)}
              onDragEnd={() => setDragIndex(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (dragIndex !== null) move(dragIndex, i);
                setDragIndex(null);
              }}
              className={cn(
                "group overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-opacity duration-fast",
                dragIndex === i && "opacity-50"
              )}
            >
              <div className="relative">
                <ListingThumb src={photo.url} alt={`Photo ${i + 1}`} sizes="(min-width:1024px) 220px, 45vw" className="aspect-[4/3] w-full" />
                {i === 0 && (
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-background/95 px-2 py-0.5 text-xs font-semibold text-foreground shadow-sm">
                    <Star className="h-3 w-3 fill-current text-warning" aria-hidden /> Cover
                  </span>
                )}
              </div>
              {/* Buttons share the row on phones (cards are ~150px wide); fixed squares from md up. */}
              <div className="flex items-center gap-0.5 p-1">
                <IconBtn label={`Move photo ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                  <ArrowLeft className="h-4 w-4" aria-hidden />
                </IconBtn>
                <IconBtn label={`Move photo ${i + 1} later`} disabled={i === value.length - 1} onClick={() => move(i, i + 1)}>
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </IconBtn>
                {i !== 0 && (
                  <IconBtn label={`Make photo ${i + 1} the cover`} onClick={() => move(i, 0)}>
                    <Star className="h-4 w-4" aria-hidden />
                  </IconBtn>
                )}
                <IconBtn label={`Remove photo ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))} danger className="md:ml-auto">
                  <Trash2 className="h-4 w-4" aria-hidden />
                </IconBtn>
              </div>
            </li>
          ))}
          {pending.map((p) => (
            <li key={p.id} className="overflow-hidden rounded-xl border border-border bg-card shadow-sm" aria-label={`Uploading ${p.name}`}>
              <div className="relative">
                <ListingThumb src={p.preview} alt="" sizes="220px" className="aspect-[4/3] w-full opacity-60" />
                <span className="absolute inset-0 flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden />
                </span>
              </div>
              <div className="p-2">
                <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(p.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full origin-left bg-primary transition-transform duration-base" style={{ transform: `scaleX(${p.progress})` }} />
                </div>
                <p className="mt-1 truncate text-xs text-muted-foreground">{p.name}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  danger,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "press inline-flex h-11 min-w-0 flex-1 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-fast md:h-9 md:w-9 md:flex-none",
        "hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-30",
        danger && "hover:bg-destructive/10 hover:text-destructive",
        className
      )}
    >
      {children}
    </button>
  );
}

export default PhotoUpload;

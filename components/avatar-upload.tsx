"use client";

import { useId, useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ListingThumb, initials } from "@/components/bookings/media";
import { validateImage, type PhotoItem, type Uploader } from "@/components/photo-upload";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

const SIZES = { md: "h-20 w-20", lg: "h-24 w-24" } as const;

/**
 * Round avatar with a camera button. Uploads with `uploader`, then hands the stored
 * item to `onUploaded` (which persists it, e.g. users.updateProfile({profilePhoto})).
 */
export function AvatarUpload({
  name,
  url,
  uploader,
  onUploaded,
  size = "lg",
  className,
}: {
  name: string;
  url?: string | null;
  uploader: Uploader;
  onUploaded: (item: PhotoItem) => Promise<void>;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const inputId = useId();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const err = validateImage(file);
    if (err) return void toast.error(err);
    setBusy(true);
    try {
      const item = await uploader(file, () => {});
      await onUploaded(item);
      toast.success("Photo updated");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cn("relative inline-flex", SIZES[size], className)}>
      {url ? (
        <ListingThumb src={url} alt={`${name}'s profile photo`} sizes="96px" className="h-full w-full rounded-full" />
      ) : (
        <span className="flex h-full w-full items-center justify-center rounded-full bg-secondary text-2xl font-semibold text-secondary-foreground" aria-hidden>
          {initials(name)}
        </span>
      )}
      <button
        type="button"
        onClick={() => ref.current?.click()}
        disabled={busy}
        aria-label="Change profile photo"
        className="press absolute -bottom-1 -right-1 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Camera className="h-4 w-4" aria-hidden />}
      </button>
      <label htmlFor={inputId} className="sr-only">
        Profile photo
      </label>
      <input
        id={inputId}
        ref={ref}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export default AvatarUpload;

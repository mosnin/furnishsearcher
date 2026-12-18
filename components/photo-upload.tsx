"use client";

import { useRef, useState, useEffect } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import { PHOTO_TYPES } from "@/lib/photos";
import { uploadPhotoFile } from "@/lib/upload-photo";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Camera, ImageSquare, UploadSimple, X } from "@phosphor-icons/react";
import { convexToken } from "@/lib/auth-client";
import { errorMessage } from "@/lib/errors";
import styles from "./photo-upload.module.css";

type Variant = "avatar" | "cover" | "listing";

type Props = {
  onUpload: (url: string, storageId?: Id<"_storage">) => void;
  onBusyChange?: (busy: boolean) => void;
  currentUrl?: string;
  label?: string;
  accept?: string;
  maxSizeMB?: number;
  className?: string;
  variant?: Variant;
  disabled?: boolean;
};

export function PhotoUpload({
  onUpload,
  onBusyChange,
  currentUrl,
  label,
  accept = "image/jpeg,image/png,image/webp",
  maxSizeMB = 5,
  className,
  variant = "listing",
  disabled = false,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(currentUrl ?? null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!uploading) setPreview(currentUrl ?? null);
  }, [currentUrl, uploading]);

  function openPicker() {
    if (!uploading) inputRef.current?.click();
  }

  function handleRemove(e: React.MouseEvent) {
    e.stopPropagation();
    setPreview(null);
    onUpload("");
    if (inputRef.current) inputRef.current.value = "";
  }

  async function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const maxBytes = maxSizeMB * 1024 * 1024;
    if (!PHOTO_TYPES.includes(file.type)) {
      toast.error("Use JPEG, PNG or WebP photos.");
      e.target.value = "";
      return;
    }
    if (file.size >= maxBytes) {
      toast.error(`File is too large. Maximum size is ${maxSizeMB} MB.`);
      e.target.value = "";
      return;
    }

    // Show local preview immediately
    const localUrl = URL.createObjectURL(file);
    setPreview(localUrl);
    setUploading(true);
    onBusyChange?.(true);

    try {
      const token = await convexToken();
      const { url, storageId } = await uploadPhotoFile(file, token);

      // 4. Notify parent and replace local blob URL with permanent one
      setPreview(url);
      onUpload(url, storageId);
    } catch (err) {
      console.error(err);
      toast.error(errorMessage(err, "Could not upload the photo. Try again."));
      setPreview(currentUrl ?? null);
    } finally {
      setUploading(false);
      onBusyChange?.(false);
      URL.revokeObjectURL(localUrl);
      // Reset so same file can be re-selected if needed
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const input = (
    <input
      ref={inputRef}
      type="file"
      tabIndex={-1}
      disabled={disabled || uploading}
      accept={accept}
      className="sr-only"
      onChange={handleChange}
      aria-hidden="true"
    />
  );
  const busyOverlay = uploading && (
    <span className={styles.busy} role="status">
      Uploading…
    </span>
  );
  const remove = preview && !uploading && (
    <button
      type="button"
      disabled={disabled}
      onClick={handleRemove}
      aria-label={variant === "cover" ? "Remove cover photo" : "Remove photo"}
      className={styles.remove}
    >
      <X size={12} weight="bold" />
    </button>
  );
  const emptyIcon =
    variant === "avatar" ? (
      <Camera size={22} />
    ) : variant === "cover" ? (
      <UploadSimple size={24} />
    ) : (
      <ImageSquare size={22} />
    );

  return (
    <div className={cn(styles.root, className)} data-variant={variant}>
      <button
        type="button"
        disabled={disabled || uploading}
        onClick={openPicker}
        aria-label={
          label ??
          (variant === "avatar"
            ? "Upload avatar"
            : variant === "cover"
              ? "Upload cover photo"
              : "Upload listing photo")
        }
        className={styles.target}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- local blob previews and storage URLs
          <img src={preview} alt="" className={styles.image} />
        ) : (
          <span className={styles.empty}>
            {emptyIcon}
            {variant !== "avatar" && (
              <span>
                {label ??
                  (variant === "cover" ? "Upload cover photo" : "Upload photo")}
              </span>
            )}
          </span>
        )}
        {preview && !uploading && (
          <span className={styles.hover} aria-hidden="true">
            {variant === "avatar" ? (
              <Camera size={18} />
            ) : (
              <UploadSimple size={18} />
            )}
            {variant !== "avatar" && <span>Replace</span>}
          </span>
        )}
        {busyOverlay}
      </button>
      {remove}
      {input}
    </div>
  );
}

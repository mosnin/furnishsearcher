import Image from "next/image";
import { Home } from "lucide-react";
import { cn } from "@/lib/utils";

/** Hosts allowed by next.config.ts images.remotePatterns; anything else renders unoptimized. */
const OPTIMIZABLE = [/^images\.unsplash\.com$/, /^img\.clerk\.com$/, /\.convex\.cloud$/, /\.convex\.site$/, /^image\.mux\.com$/, /\.r2\.dev$/, /^imagedelivery\.net$/];

function optimizable(src: string) {
  try {
    const u = new URL(src);
    return u.protocol === "https:" && OPTIMIZABLE.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

/** Listing photo in a fixed box (parent decides size). Placeholder icon when missing. */
export function ListingThumb({
  src,
  alt,
  sizes,
  className,
  zoom = false,
  priority = false,
}: {
  src: string | null | undefined;
  alt: string;
  sizes: string;
  className?: string;
  /** Adds .zoom-media (scale on parent .group hover). */
  zoom?: boolean;
  priority?: boolean;
}) {
  return (
    <div className={cn("relative overflow-hidden bg-muted", className)}>
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          unoptimized={!optimizable(src)}
          className={cn("object-cover", zoom && "zoom-media")}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-muted-foreground" aria-hidden>
          <Home className="h-1/3 max-h-8 w-1/3 max-w-8" />
        </div>
      )}
    </div>
  );
}

const AVATAR_SIZE = { xs: 24, sm: 32, md: 40, lg: 56 } as const;

export function initials(name: string | undefined) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Round avatar with initials fallback and optional presence dot. */
export function PersonAvatar({
  name,
  src,
  size = "md",
  online,
  className,
}: {
  name: string | undefined;
  src?: string | null;
  size?: keyof typeof AVATAR_SIZE;
  /** true = green presence dot; undefined = no dot. */
  online?: boolean;
  className?: string;
}) {
  const px = AVATAR_SIZE[size];
  return (
    <span className={cn("relative inline-flex shrink-0", className)} style={{ width: px, height: px }}>
      <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-secondary text-secondary-foreground">
        {src ? (
          <Image src={src} alt="" width={px} height={px} unoptimized={!optimizable(src)} className="h-full w-full object-cover" />
        ) : (
          <span aria-hidden className={cn("font-semibold", size === "xs" ? "text-[10px]" : size === "lg" ? "text-lg" : "text-xs")}>
            {initials(name)}
          </span>
        )}
      </span>
      {online !== undefined && (
        <span
          aria-hidden
          className={cn(
            "absolute bottom-0 right-0 rounded-full ring-2 ring-background transition-colors duration-base",
            size === "lg" ? "h-3.5 w-3.5" : "h-2.5 w-2.5",
            online ? "bg-success" : "bg-muted-foreground/40"
          )}
        />
      )}
    </span>
  );
}

"use client";

import { useState } from "react";
import Image from "next/image";
import { Home } from "lucide-react";
import { cn } from "@/lib/utils";

/** Hosts allowed by next.config.ts images.remotePatterns; other https hosts render unoptimized. */
const OPTIMIZABLE = [/^images\.unsplash\.com$/, /^img\.clerk\.com$/, /\.convex\.cloud$/, /\.convex\.site$/, /^image\.mux\.com$/, /\.r2\.dev$/, /^imagedelivery\.net$/];
export function optimizable(src: string) {
  try {
    const host = new URL(src).hostname;
    return OPTIMIZABLE.some((r) => r.test(host));
  } catch {
    return false;
  }
}

export function Thumb({
  src,
  alt = "",
  className,
  sizes = "64px",
}: {
  src?: string | null;
  alt?: string;
  className?: string;
  sizes?: string;
}) {
  // Fall back to the placeholder when a host photo fails to load (dead URL, blocked host),
  // instead of showing the browser's broken-image icon and overflowing alt text.
  const [failed, setFailed] = useState<string | null>(null);
  const ok = !!src && failed !== src;
  return (
    <span className={cn("relative block shrink-0 overflow-hidden rounded-lg bg-secondary ring-1 ring-inset ring-border", className ?? "h-12 w-16")}>
      {ok ? (
        <Image src={src} alt={alt} fill sizes={sizes} unoptimized={!optimizable(src)} className="object-cover" onError={() => setFailed(src)} />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-muted-foreground" aria-hidden>
          <Home className="h-4 w-4" />
        </span>
      )}
    </span>
  );
}

export function initials(name?: string | null) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function UserAvatar({ src, name, size = 32 }: { src?: string | null; name?: string | null; size?: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary text-xs font-medium text-secondary-foreground"
      style={{ width: size, height: size }}
      aria-hidden
    >
      {src && failed !== src ? (
        <Image
          src={src}
          alt=""
          width={size}
          height={size}
          unoptimized={!optimizable(src)}
          className="h-full w-full object-cover"
          onError={() => setFailed(src)}
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}

/** Avatar + name + secondary line (email), truncating. */
export function PersonCell({
  name,
  email,
  avatar,
  sub,
}: {
  name?: string | null;
  email?: string | null;
  avatar?: string | null;
  sub?: React.ReactNode;
}) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <UserAvatar src={avatar} name={name ?? email} />
      <span className="min-w-0">
        <span className="block truncate font-medium text-foreground">{name || "Unnamed"}</span>
        {email ? <span className="block truncate text-xs text-muted-foreground">{email}</span> : null}
        {sub}
      </span>
    </span>
  );
}

import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

type MarkProps = { className?: string; size?: number };

function Vector({ asset, width, height, className }: {
  asset: "mark" | "wordmark";
  width: number;
  height: number;
  className?: string;
}) {
  const mask = "url(/brand/getaway-" + asset + ".svg) center / contain no-repeat";
  return (
    <span
      aria-hidden="true"
      className={className}
      style={{ display: "block", width, height, backgroundColor: "currentColor", mask, WebkitMask: mask }}
    />
  );
}

export function GetawayMark({ className, size = 36 }: MarkProps) {
  return <Vector asset="mark" width={size} height={size} className={className} />;
}

export function Brand({ className, size = 36, markOnly = false, style }: MarkProps & {
  markOnly?: boolean;
  style?: CSSProperties;
}) {
  return (
    <span className={cn("getaway-brand", className)} role="img" aria-label="Getaway"
      style={{ display: "inline-flex", alignItems: "center", color: "inherit", lineHeight: 1, ...style }}>
      {!markOnly && <Vector asset="wordmark" className="getaway-wordmark" width={Math.round(size * 566 / 136)} height={size} />}
      <GetawayMark size={size} className={markOnly ? undefined : "getaway-compact"} />
    </span>
  );
}

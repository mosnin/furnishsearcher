import type { ReactNode } from "react";
import { WordReveal } from "@/components/motion";
import { cn } from "@/lib/utils";

/**
 * Standard header for marketing pages: eyebrow, h1, lead paragraph, optional actions.
 * `animate` turns the headline into the page's single WordReveal.
 */
export function PageHero({
  eyebrow,
  title,
  description,
  actions,
  animate = false,
  align = "left",
  children,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  animate?: boolean;
  align?: "left" | "center";
  children?: ReactNode;
  className?: string;
}) {
  const centered = align === "center";
  const headingClass =
    "text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl";
  return (
    <section className={cn("border-b border-border bg-gradient-to-b from-muted/70 to-background", className)}>
      <div
        className={cn(
          "mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8",
          centered && "flex flex-col items-center text-center"
        )}
      >
        {eyebrow ? <p className="text-sm font-semibold text-muted-foreground">{eyebrow}</p> : null}
        <div className={cn("mt-2 max-w-3xl", centered && "mx-auto")}>
          {animate ? <WordReveal text={title} className={headingClass} /> : <h1 className={headingClass}>{title}</h1>}
        </div>
        {description ? (
          <div className={cn("mt-4 max-w-2xl text-pretty text-lg text-muted-foreground", centered && "mx-auto")}>
            {description}
          </div>
        ) : null}
        {actions ? (
          <div className={cn("mt-8 flex flex-col gap-3 sm:flex-row sm:items-center", centered && "justify-center")}>
            {actions}
          </div>
        ) : null}
        {children}
      </div>
    </section>
  );
}

/** Page section wrapper with the shared horizontal rhythm. */
export function Section({
  children,
  className,
  muted = false,
  id,
  labelledBy,
  width = "default",
}: {
  children: ReactNode;
  className?: string;
  muted?: boolean;
  id?: string;
  labelledBy?: string;
  width?: "narrow" | "default";
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={cn(muted && "border-y border-border bg-muted/40", className)}
    >
      <div
        className={cn(
          "mx-auto px-4 py-14 sm:px-6 sm:py-20 lg:px-8",
          width === "narrow" ? "max-w-3xl" : "max-w-6xl"
        )}
      >
        {children}
      </div>
    </section>
  );
}

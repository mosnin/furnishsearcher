import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Consistent section heading: optional eyebrow, title, description and trailing action. */
export function SectionHeader({
  id,
  eyebrow,
  title,
  description,
  action,
  align = "left",
  as: Tag = "h2",
  className,
}: {
  id?: string;
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  align?: "left" | "center";
  as?: "h1" | "h2";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        align === "center" ? "items-center text-center" : "sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div className={cn("max-w-2xl", align === "center" && "mx-auto")}>
        {eyebrow ? <p className="text-sm font-semibold text-muted-foreground">{eyebrow}</p> : null}
        <Tag id={id} className={cn("text-balance font-semibold tracking-tight text-foreground", Tag === "h1" ? "mt-2 text-3xl sm:text-4xl" : "mt-1 text-2xl sm:text-3xl")}>
          {title}
        </Tag>
        {description ? <p className="mt-3 text-pretty text-base text-muted-foreground">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

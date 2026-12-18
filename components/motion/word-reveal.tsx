import { Fragment, type ElementType } from "react";
import { cn } from "@/lib/utils";

/**
 * Headline that reveals word by word (blur + rise, 45ms stagger). Pure CSS,
 * server-renderable; text stays in the DOM for SEO and screen readers.
 */
export function WordReveal({
  text,
  as: Tag = "h1",
  className,
  delay = 0,
}: {
  text: string;
  as?: ElementType;
  className?: string;
  delay?: number;
}) {
  const words = text.split(" ");
  return (
    <Tag className={cn("word-reveal", className)} style={{ ["--base-delay" as string]: `${delay}ms` }} aria-label={text}>
      {words.map((word, i) => (
        <Fragment key={i}>
          <span aria-hidden style={{ ["--i" as string]: i }}>{word}</span>
          {i < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </Tag>
  );
}

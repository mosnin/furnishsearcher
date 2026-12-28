import type { ReactNode } from "react";
import Link from "next/link";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import { Reveal } from "@/components/public-experience/motion";
import { cn } from "@/lib/utils";

export function PublicFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <Navbar />
      <div className="public-content">{children}</div>
      <Footer />
    </>
  );
}

export function PublicHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="public-content-header">
      <h1>{title}</h1>
      {description && <p>{description}</p>}
      {children}
    </header>
  );
}

/** A content-page section that reveals once when it scrolls into view (01 section 12). */
export function ContentSection({
  title,
  description,
  children,
  className,
  id,
}: {
  title?: string;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <Reveal as="section" className={cn("public-content-section", className)}>
      {id ? <span id={id} className="public-content-anchor" /> : null}
      {title && <h2>{title}</h2>}
      {description && <p>{description}</p>}
      {children}
    </Reveal>
  );
}

/** Cards in the content grid, each revealed with a short stagger. */
export function ContentGrid({
  children,
  columns = 3,
}: {
  children: ReactNode[];
  columns?: 2 | 3;
}) {
  return (
    <div className={cn("public-content-grid", columns === 2 && "public-content-grid--two")}>
      {children.map((child, index) => (
        <Reveal key={index} index={index} className="public-content-cell">
          {child}
        </Reveal>
      ))}
    </div>
  );
}

/** A content card: a titled panel with body text and an optional footer action. */
export function ContentCard({
  title,
  children,
  action,
  as: Heading = "h3",
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  as?: "h2" | "h3";
}) {
  return (
    <div className="ds-panel public-content-card">
      <Heading>{title}</Heading>
      {children}
      {action && <div className="public-content-card-action">{action}</div>}
    </div>
  );
}

/** Primary and secondary pill links, Getaway's standard public CTA pair. */
export function ContentActions({
  primary,
  secondary,
}: {
  primary?: { href: string; label: string };
  secondary?: { href: string; label: string };
}) {
  return (
    <div className="public-content-actions">
      {primary && (
        <Link className="w-black-button" href={primary.href}>
          {primary.label}
        </Link>
      )}
      {secondary && (
        <Link className="w-outline-button" href={secondary.href}>
          {secondary.label}
        </Link>
      )}
    </div>
  );
}

/** A question list with Getaway-styled disclosure markers. */
export function ContentFaq({ items }: { items: { q: string; a: ReactNode }[] }) {
  return (
    <div className="public-faq">
      {items.map((item) => (
        <details key={item.q}>
          <summary>{item.q}</summary>
          <p>{item.a}</p>
        </details>
      ))}
    </div>
  );
}

import type { ReactNode } from "react";
import { Check } from "@phosphor-icons/react/dist/ssr";
import { ContentActions, PublicFrame } from "@/components/public-page";
import { Reveal, ScrollProgress } from "@/components/public-experience/motion";

/**
 * Long-form guide layout (/guides/*): the legal reading column without a
 * contents list, a reading progress bar, and a closing call to action.
 */
export function GuideArticle({
  eyebrow,
  title,
  lead,
  children,
  cta,
}: {
  eyebrow: string;
  title: string;
  lead: string;
  children: ReactNode;
  cta: { title: string; body: string; primary: { href: string; label: string }; secondary?: { href: string; label: string } };
}) {
  return (
    <PublicFrame>
      <ScrollProgress />
      <main className="w-legal w-legal--article">
        <header className="w-legal-header">
          <small className="w-guide-eyebrow">{eyebrow}</small>
          <h1>{title}</h1>
          <p className="w-guide-lead">{lead}</p>
        </header>
        <article className="w-legal-text">{children}</article>
        <Reveal as="section" className="w-guide-cta">
          <h2>{cta.title}</h2>
          <p>{cta.body}</p>
          <ContentActions primary={cta.primary} secondary={cta.secondary} />
        </Reveal>
      </main>
    </PublicFrame>
  );
}

export function GuideSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      {children}
    </section>
  );
}

/** A two-column checklist with ink check marks. */
export function GuideChecklist({ items }: { items: string[] }) {
  return (
    <ul className="w-guide-checklist">
      {items.map((item) => (
        <li key={item}>
          <Check size={16} weight="bold" aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Short titled points in a two-column grid. */
export function GuidePoints({ items }: { items: { title: string; body: string }[] }) {
  return (
    <div className="w-guide-points">
      {items.map((item) => (
        <div key={item.title}>
          <h3>{item.title}</h3>
          <p>{item.body}</p>
        </div>
      ))}
    </div>
  );
}

/** Numbered steps. */
export function GuideSteps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="w-guide-steps">
      {items.map((item, index) => (
        <li key={index}>
          <span aria-hidden="true">{index + 1}</span>
          <div>{item}</div>
        </li>
      ))}
    </ol>
  );
}

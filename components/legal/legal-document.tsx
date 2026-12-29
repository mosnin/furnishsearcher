import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ProgressiveBlur } from "@/components/v1/skiper41";
import { Skiper89 } from "@/components/v1/skiper89";
import { PublicFrame } from "@/components/public-page";
import { ScrollProgress } from "@/components/public-experience/motion";
import {
  formatLegalDate,
  isLegalPublished,
  legalDoc,
  legalHref,
  legalMailbox,
  type LegalSlug,
} from "@/lib/legal";

export type LegalSection = { id: string; title: string; content: ReactNode };

/** Page metadata for a legal document. Drafts ask search engines not to index them. */
export function legalMetadata(slug: LegalSlug, description: string): Metadata {
  const doc = legalDoc(slug);
  return {
    title: doc.title,
    description,
    alternates: { canonical: legalHref(slug) },
    ...(doc.status === "draft"
      ? { robots: { index: false, follow: false } }
      : {}),
  };
}

/**
 * Getaway's legal layout: title and date, a contents list (sticky beside the text
 * on wide screens) and numbered sections, with a reading progress bar under the
 * header. Every document numbers its section headings the way its contents
 * list does, so the two always agree.
 */
export function LegalDocument({
  slug,
  lead,
  sections,
}: {
  slug: LegalSlug;
  lead?: ReactNode;
  sections: LegalSection[];
}) {
  const doc = legalDoc(slug);
  const reader = slug === "privacy" || slug === "terms";
  return (
    <PublicFrame>
      {reader ? (
        <>
          <Skiper89 />
          <div className="getaway-reading-edges" aria-hidden>
            <ProgressiveBlur position="top" backgroundColor="#fff" height="24px" blurAmount="3px" />
            <ProgressiveBlur position="bottom" backgroundColor="#fff" height="44px" blurAmount="4px" />
          </div>
        </>
      ) : <ScrollProgress />}
      <main className="w-legal">
        <header className="w-legal-header">
          <h1>{doc.title}</h1>
          <p>
            Last updated <time dateTime={doc.updated}>{formatLegalDate(doc.updated)}</time>
          </p>
        </header>
        <div className="w-legal-body">
          <nav className="w-legal-toc scroll-fade-y" aria-label="Contents">
            <h2>Contents</h2>
            <ol>
              {sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>{section.title}</a>
                </li>
              ))}
            </ol>
          </nav>
          <article className="w-legal-text">
            {lead && <div className="w-legal-lead">{lead}</div>}
            {sections.map((section) => (
              <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`}>
                <h2 id={`${section.id}-title`}>{section.title}</h2>
                {section.content}
              </section>
            ))}
          </article>
        </div>
      </main>
    </PublicFrame>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p>{children}</p>;
}

export function H3({ children }: { children: ReactNode }) {
  return <h3>{children}</h3>;
}

export function UL({ items, ordered = false }: { items: ReactNode[]; ordered?: boolean }) {
  const List = ordered ? "ol" : "ul";
  return (
    <List>
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </List>
  );
}

/** A defined term followed by its text, for "Access: …" style lists and paragraphs. */
export function Term({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <strong>{label}</strong> {children}
    </>
  );
}

/**
 * A link to another legal document. While the target is a draft it renders as
 * plain text, so drafts stay unlinked until counsel approves them (D9).
 */
export function DocLink({ slug, children }: { slug: LegalSlug; children?: ReactNode }) {
  const label = children ?? legalDoc(slug).title;
  if (!isLegalPublished(slug)) return <>{label}</>;
  return <Link href={legalHref(slug)}>{label}</Link>;
}

/** A configured mailbox (D5), or "Getaway support" linking to the contact form when none is configured. */
export function Mail({ kind = "support" }: { kind?: "support" | "privacy" }) {
  const address = legalMailbox(kind);
  if (address) return <a href={`mailto:${address}`}>{address}</a>;
  return <Link href="/contact">Getaway support</Link>;
}

export function LegalTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="w-legal-table" role="region" aria-label={head.filter(Boolean).join(", ")} tabIndex={0}>
      <table>
        <thead>
          <tr>
            {head.map((cell, index) => (
              <th key={index} scope="col">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, index) =>
                index === 0 ? (
                  <th key={index} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={index}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

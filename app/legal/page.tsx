import type { Metadata } from "next";
import Link from "next/link";
import { PublicFrame } from "@/components/public-page";
import { legalHref, publishedLegalDocs } from "@/lib/legal";
import "@/components/public-experience/account.css";

export const metadata: Metadata = {
  title: "Legal",
  description: "Read the policies for using Getaway.",
};

export default function LegalPage() {
  return (
    <PublicFrame>
      <main className="w-legal-index">
        <h1>Legal</h1>
        <p>
          Browse our policies to understand how we protect your data and set expectations for using Getaway.
        </p>
        <div>
          {publishedLegalDocs().map((doc) => (
            <section className="w-legal-index-row" key={doc.slug}>
              <div>
                <h2>{doc.title}</h2>
                <p className="w-legal-index-summary">{doc.summary}</p>
              </div>
              <Link
                className="w-account-pill"
                href={legalHref(doc.slug)}
                aria-label={`Read the ${doc.title}`}
              >
                Read
              </Link>
            </section>
          ))}
        </div>
      </main>
    </PublicFrame>
  );
}

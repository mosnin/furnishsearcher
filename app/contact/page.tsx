import type { Metadata } from "next";
import Link from "next/link";
import { PublicFrame, PublicHeader } from "@/components/public-page";
import ContactForm from "./contact-form";

export const metadata: Metadata = {
  title: "Contact us",
  description: "Get in touch with Getaway. We help travelers and property owners with questions and issues.",
};

const NOTES = [
  {
    title: "Support cases",
    body: "Messages sent while signed in appear with their replies in your dashboard.",
    link: { href: "/dashboard/support", label: "View your cases" },
  },
  {
    title: "Report a listing",
    body: "For an urgent listing issue, choose “Report a listing” as the subject.",
  },
  {
    title: "Before you write",
    body: "Guides for travelers and property owners may already answer your question.",
    link: { href: "/resources", label: "Browse resources" },
  },
];

export default function ContactPage() {
  return (
    <PublicFrame>
      <main className="public-content-width">
        <PublicHeader
          title="Contact us"
          description="Send a message to the Getaway team. Submit a case at any time and follow it in your dashboard."
        />
        <div className="w-contact-layout">
          <section className="w-form-panel" aria-labelledby="contact-form-title">
            <h2 id="contact-form-title" className="w-contact-title">
              Send us a message
            </h2>
            <ContactForm />
          </section>
          <aside className="w-contact-notes" aria-label="Other ways to get help">
            {NOTES.map((note) => (
              <section key={note.title}>
                <h3>{note.title}</h3>
                <p>{note.body}</p>
                {note.link && <Link href={note.link.href}>{note.link.label}</Link>}
              </section>
            ))}
          </aside>
        </div>
      </main>
    </PublicFrame>
  );
}

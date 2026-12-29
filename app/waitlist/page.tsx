import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CalendarBlank, ChatCircle, HouseLine, Receipt } from "@phosphor-icons/react/dist/ssr";
import { AuthSky } from "@/components/auth-sky";
import { Brand } from "@/components/brand";
import { WaitlistForm } from "./waitlist-form";
import "./waitlist.css";

export const metadata: Metadata = {
  title: "Join the waitlist",
  description: "Find furnished monthly stays directly from owners. Join the Getaway waitlist as a traveler, a property owner or both.",
  alternates: { canonical: "/waitlist" },
};

const benefits = [
  {
    icon: CalendarBlank,
    title: "Monthly pricing up front",
    body: "Compare rent, deposits and included utilities without converting nightly rates.",
  },
  {
    icon: Receipt,
    title: "No traveler booking fees",
    body: "Some sites add a service fee at checkout. On Getaway, travelers can search, message and request a stay for free.",
  },
  {
    icon: ChatCircle,
    title: "Talk directly with the owner",
    body: "Ask about pets, parking or a different move-in date before you commit.",
  },
  {
    icon: HouseLine,
    title: "More than a listing board",
    body: "Owners can manage availability, reply to inquiries, send offers and share documents in one place.",
  },
];

export default async function WaitlistPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const { from } = await searchParams;
  // Only collect known referral paths, never arbitrary query strings.
  const source = from === "home" ? "announcement" : from === "footer" ? "footer" : "direct";

  return (
    <main className="getaway-auth waitlist-page">
      <AuthSky />
      <header className="waitlist-nav">
        <Link className="waitlist-back" href="/" aria-label="Back to Getaway">
          <ArrowLeft size={19} aria-hidden />
        </Link>
        <Link href="/" className="public-brand"><Brand size={40} /></Link>
      </header>
      <div className="waitlist-sheet">
        <section className="waitlist-signup">
          <WaitlistForm source={source} />
        </section>
        <section className="waitlist-benefits" aria-labelledby="why-getaway">
          <h2 id="why-getaway">Why Getaway?</h2>
          <ul>
            {benefits.map(({ icon: Icon, title, body }) => (
              <li key={title}>
                <span><Icon size={22} aria-hidden /></span>
                <div><h3>{title}</h3><p>{body}</p></div>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <Link className="ds-caption" href="/contact">Contact Getaway</Link>
    </main>
  );
}

import Link from "next/link";
import { SiteShell } from "@/components/site-shell";
import { GuideLayout, type GuideSection } from "@/components/marketing/guide-layout";
import { pageMetadata } from "@/components/marketing/seo";

const PATH = "/guides/corporate-housing";
const TITLE = "Corporate housing guide";
const DESCRIPTION =
  "A practical guide to furnished housing for employees on assignment, interns and relocating staff: budgeting, lease terms, paperwork and what to check before booking.";

export const metadata = pageMetadata({ path: PATH, title: TITLE, description: DESCRIPTION, type: "article" });

const sections: GuideSection[] = [
  {
    id: "when",
    title: "When furnished monthly housing makes sense",
    content: (
      <>
        <p>
          Furnished monthly rentals fit assignments that last from one month to a year: project placements, training programs, internships,
          temporary transfers and the first months of a relocation. Compared with extended-stay hotels, they usually offer more space, a full
          kitchen and in-home laundry, which matter more the longer the stay.
        </p>
      </>
    ),
  },
  {
    id: "budget",
    title: "Building a budget",
    content: (
      <>
        <p>Compare options on total monthly cost, not the headline rent. Include:</p>
        <ul>
          <li>monthly rent and any cleaning or one-time fees;</li>
          <li>utilities and internet, if not included;</li>
          <li>parking and transportation to the office or site;</li>
          <li>the security deposit and when it is returned; and</li>
          <li>the cost of the cancellation policy if the assignment ends early.</li>
        </ul>
        <p>
          Use search filters for price, bedrooms and included utilities, then compare a short list side by side. Our{" "}
          <Link href="/market-insights" className="font-medium text-primary underline underline-offset-2">market insights</Link> show average monthly
          prices from active listings on the platform, which can help set expectations by city.
        </p>
      </>
    ),
  },
  {
    id: "terms",
    title: "Lease terms to confirm",
    content: (
      <ul>
        <li><strong>Who signs.</strong> Decide whether the employee or the company is the party to the rental agreement, and make sure the host agrees.</li>
        <li><strong>Occupants.</strong> List everyone who will stay, including family members, and confirm the home&rsquo;s occupancy limit.</li>
        <li><strong>Dates and extensions.</strong> Confirm minimum and maximum stay, and how extensions are handled if the assignment runs long.</li>
        <li><strong>Early termination.</strong> Check the listing&rsquo;s cancellation policy and the notice required to leave early.</li>
        <li><strong>Payment.</strong> Agree when rent is due, how it is paid and who receives receipts. Never pay by wire or gift card to an unverified host.</li>
        <li><strong>Deposit.</strong> Confirm the amount, how it is held, and the timeline for return after move-out.</li>
      </ul>
    ),
  },
  {
    id: "paperwork",
    title: "Paperwork and taxes",
    content: (
      <>
        <p>
          Keep the rental agreement, payment receipts and correspondence in one place. Expense reporting is simpler when invoices or receipts show
          the property address, dates and amounts.
        </p>
        <p>
          Under current federal tax law, most employees cannot deduct moving expenses, and employer-paid moving and temporary housing benefits are
          generally treated as taxable wages unless a specific exclusion applies. Members of the Armed Forces moving under orders are the main
          exception. Rules for temporary work assignments depend on how long the assignment is expected to last, so coordinate with your payroll
          or tax team before the move.
        </p>
      </>
    ),
  },
  {
    id: "checklist",
    title: "Before you book",
    content: (
      <ul>
        <li>Check the commute at real working hours.</li>
        <li>Confirm a dedicated workspace and internet speed if the employee will work from home.</li>
        <li>Ask about building access, parking permits and package delivery.</li>
        <li>Read recent reviews from completed stays.</li>
        <li>Message the host with any questions before sending a booking request, and keep the conversation on the platform.</li>
      </ul>
    ),
  },
];

export default function CorporateHousingGuidePage() {
  return (
    <SiteShell>
      <GuideLayout
        path={PATH}
        eyebrow="Corporate housing"
        title={TITLE}
        description={DESCRIPTION}
        sections={sections}
        cta={{
          title: "Find housing for your next assignment",
          body: "Search furnished homes by city, budget, size and what the stay needs.",
          primary: { label: "Search homes", href: "/search" },
          secondary: { label: "Talk to us about partnering", href: "/affiliates" },
        }}
      />
    </SiteShell>
  );
}

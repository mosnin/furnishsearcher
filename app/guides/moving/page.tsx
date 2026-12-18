import { SiteShell } from "@/components/site-shell";
import { GuideLayout, type GuideSection } from "@/components/marketing/guide-layout";
import { pageMetadata } from "@/components/marketing/seo";

const PATH = "/guides/moving";
const TITLE = "Relocation guide: start with a furnished home";
const DESCRIPTION =
  "Moving to a new city? How a furnished monthly rental gives you time to learn neighborhoods before you sign a long lease or buy, and how to plan the move.";

export const metadata = pageMetadata({ path: PATH, title: TITLE, description: DESCRIPTION, type: "article" });

const sections: GuideSection[] = [
  {
    id: "why",
    title: "Why start with a furnished rental",
    content: (
      <>
        <p>
          Choosing a neighborhood from a distance is hard. A furnished rental for one to three months gives you a base while you learn commute
          times, visit neighborhoods at different hours and see homes in person before committing to a 12-month lease or a purchase.
        </p>
        <p>
          It also separates two stressful events. You can move yourself first and move your belongings later, once you know where they are going.
        </p>
      </>
    ),
  },
  {
    id: "timeline",
    title: "A simple timeline",
    content: (
      <ul>
        <li><strong>6 to 8 weeks out:</strong> set a budget, shortlist neighborhoods, and start searching for a furnished place near work or school.</li>
        <li><strong>4 to 6 weeks out:</strong> message hosts, confirm terms, and book your furnished stay. Get quotes for storage and movers.</li>
        <li><strong>2 to 4 weeks out:</strong> arrange mail forwarding, schedule movers or storage, and pack what you need for the first months.</li>
        <li><strong>First month:</strong> explore neighborhoods, tour long-term rentals or homes, and decide where your belongings will go.</li>
        <li><strong>Before your stay ends:</strong> give the notice your rental requires if you are leaving early, and schedule delivery of your things.</li>
      </ul>
    ),
  },
  {
    id: "storage",
    title: "Storage and your belongings",
    content: (
      <>
        <p>
          Many movers offer storage-in-transit, holding your belongings for a period between pickup and delivery. Compare that with a self-storage
          unit near your new city. Either way, keep an inventory and photos of valuable items.
        </p>
        <p>Pack a separate set of essentials for the furnished stay: documents, work equipment, seasonal clothing and anything you use daily.</p>
      </>
    ),
  },
  {
    id: "choosing",
    title: "Choosing the right furnished home",
    content: (
      <ul>
        <li>Pick a location that makes exploring easy, near transit or central to the neighborhoods you are considering.</li>
        <li>Choose flexible terms: a cancellation policy and notice period that let you leave once you find a permanent home.</li>
        <li>If you are moving with pets, use the pets filter and confirm any pet fees and rules in advance.</li>
        <li>If you work remotely, confirm a workspace and the internet connection.</li>
      </ul>
    ),
  },
  {
    id: "money",
    title: "Costs to plan for",
    content: (
      <>
        <p>
          Budget for the furnished stay, the move itself, storage, deposits on your eventual long-term home, and some overlap if your current lease
          runs into the move. If your employer is paying for any of this, ask how relocation benefits will be handled on your paycheck. Under
          current federal law, most employees cannot deduct moving expenses, and employer reimbursements are generally taxable.
        </p>
      </>
    ),
  },
];

export default function MovingGuidePage() {
  return (
    <SiteShell>
      <GuideLayout
        path={PATH}
        eyebrow="Relocation"
        title={TITLE}
        description={DESCRIPTION}
        sections={sections}
        cta={{
          title: "Find a home base in your new city",
          body: "Search furnished homes for a month or more while you settle in.",
          primary: { label: "Search homes", href: "/search" },
          secondary: { label: "Browse cities", href: "/cities" },
        }}
      />
    </SiteShell>
  );
}

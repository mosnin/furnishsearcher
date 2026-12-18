import Link from "next/link";
import { SiteShell } from "@/components/site-shell";
import { GuideLayout, type GuideSection } from "@/components/marketing/guide-layout";
import { pageMetadata } from "@/components/marketing/seo";

const PATH = "/guides/travel-nurse";
const TITLE = "Travel nurse housing guide";
const DESCRIPTION =
  "How to find, evaluate and secure furnished housing for a travel nursing contract: what to look for, what to ask, how to avoid scams and what to pack.";

export const metadata = pageMetadata({ path: PATH, title: TITLE, description: DESCRIPTION, type: "article" });

const sections: GuideSection[] = [
  {
    id: "why-furnished",
    title: "Why furnished monthly rentals work for contracts",
    content: (
      <>
        <p>
          Travel contracts commonly run around 13 weeks, sometimes with extensions. That is too long to live comfortably in a hotel and too short
          for a standard 12-month lease. A furnished monthly rental gives you a full kitchen, a real bed and space to rest between shifts, with
          terms that match the length of your assignment.
        </p>
        <p>
          Start looking as soon as your contract is signed. Homes near major hospitals can be in demand, and the best options usually go to people
          who can confirm dates quickly.
        </p>
      </>
    ),
  },
  {
    id: "what-to-look-for",
    title: "What to look for",
    content: (
      <ul>
        <li><strong>Commute at shift times.</strong> Check the drive or transit time at your actual start and end times, including nights and weekends.</li>
        <li><strong>Sleep conditions.</strong> If you work nights, ask about blackout curtains, street noise and neighbors&rsquo; schedules.</li>
        <li><strong>Parking.</strong> Confirm whether parking is included, where it is, and whether it is safe to walk to at night.</li>
        <li><strong>Laundry.</strong> In-unit or on-site laundry makes a big difference after long shifts.</li>
        <li><strong>A real kitchen.</strong> Cooking for yourself saves money over a contract. Confirm cookware, utensils and appliances are included.</li>
        <li><strong>Internet.</strong> If you need to complete training modules or video calls, ask for the provider and speed.</li>
        <li><strong>Flexible end dates.</strong> Ask whether you can extend if your contract does, and what notice is needed to leave early.</li>
      </ul>
    ),
  },
  {
    id: "searching",
    title: "Searching effectively",
    content: (
      <>
        <p>
          Describe what you need in plain language, for example{" "}
          <Link href="/search?q=furnished%201%20bedroom%20near%20downtown%20pets%20ok%20under%20%242%2C500" className="font-medium text-primary underline underline-offset-2">
            &ldquo;furnished 1 bedroom near downtown, pets ok, under $2,500&rdquo;
          </Link>
          . The search reads the location, budget, size and must-haves from your description, and you can refine with filters or switch to the map
          to check distance to your facility.
        </p>
        <p>Save a search to get an email when new homes that match are listed.</p>
      </>
    ),
  },
  {
    id: "questions",
    title: "Questions to ask the host",
    content: (
      <ul>
        <li>Is the total monthly cost the listed price, or are utilities, internet, parking or cleaning extra?</li>
        <li>What is the security deposit, and when and how is it returned?</li>
        <li>What is the cancellation policy, and what happens if my contract is cancelled or moved?</li>
        <li>Can I extend if my contract is extended? How much notice do you need?</li>
        <li>Will we sign a written rental agreement? Can I see it before I commit?</li>
        <li>How do check-in and keys work if I arrive late at night?</li>
        <li>Who do I contact for maintenance, and how quickly are issues handled?</li>
      </ul>
    ),
  },
  {
    id: "scams",
    title: "Avoiding rental scams",
    content: (
      <>
        <p>Scammers target traveling professionals because they often book housing remotely. Be cautious if a host:</p>
        <ul>
          <li>asks you to pay by wire transfer, gift card, cryptocurrency or a payment app before you have a signed agreement;</li>
          <li>says they are out of the country and cannot show the home or verify ownership;</li>
          <li>pressures you to pay quickly to &ldquo;hold&rdquo; a home, or the price is far below similar listings; or</li>
          <li>asks you to continue the conversation on another app or send verification codes.</li>
        </ul>
        <p>
          Keep your conversation and agreed terms in the platform&rsquo;s messages so there is a record, and report anything suspicious from the
          listing or message.
        </p>
      </>
    ),
  },
  {
    id: "money",
    title: "Budgeting and stipends",
    content: (
      <>
        <p>
          Compare the full monthly cost of each option: rent, utilities, internet, parking, cleaning fees and any deposit. A slightly higher rent
          that includes utilities and parking can cost less overall.
        </p>
        <p>
          If your pay package includes a housing stipend, keep copies of your rental agreement and receipts. The tax treatment of stipends depends
          on your circumstances, including whether you maintain a tax home, so check with a tax professional who works with travel clinicians.
        </p>
      </>
    ),
  },
  {
    id: "packing",
    title: "What to pack",
    content: (
      <ul>
        <li>Scrubs, work shoes and any personal clinical equipment</li>
        <li>Copies of your license, certifications, immunization records and contract</li>
        <li>Pillow and a set of sheets if you have allergies or strong preferences</li>
        <li>Laptop, chargers and a power strip</li>
        <li>A small first-aid kit and a supply of any prescription medications</li>
        <li>Blackout eye mask and earplugs for daytime sleep</li>
        <li>A few kitchen basics you rely on, like a good knife or coffee setup</li>
      </ul>
    ),
  },
];

export default function TravelNurseGuidePage() {
  return (
    <SiteShell>
      <GuideLayout
        path={PATH}
        eyebrow="Travel nurses"
        title={TITLE}
        description={DESCRIPTION}
        sections={sections}
        cta={{
          title: "Find a place for your next contract",
          body: "Describe the stay you need and see matching furnished homes.",
          primary: { label: "Search homes", href: "/search" },
          secondary: { label: "Get early access", href: "/waitlist?source=guide-travel-nurse" },
        }}
      />
    </SiteShell>
  );
}

import type { Metadata } from "next";
import { LegalTable } from "@/components/legal/legal-document";
import { GuideArticle, GuidePoints, GuideSection } from "@/components/guide-article";

export const metadata: Metadata = {
  title: "Corporate housing guide",
  description:
    "What corporate housing is, how it compares with extended-stay hotels, how to choose a furnished rental for a work stay, and tax questions to raise with a professional.",
};

const COMPARISON = [
  ["Space", "A single room, sometimes with a small sitting area", "A full apartment or home, often with separate rooms"],
  ["Kitchen", "Often a mini fridge and microwave", "Usually a full kitchen for cooking your own meals"],
  ["Cost", "Nightly rates, sometimes with weekly discounts", "A monthly price; confirm utilities and fees"],
  ["Flexibility", "Night by night, with no minimum stay", "Usually a 30-day minimum, month to month or a fixed term"],
  ["Work space", "A desk in the bedroom, if any", "Often room for a separate work area"],
  ["Laundry", "On-site laundry or a paid service", "In-unit or on-site laundry in many listings"],
  ["Pets", "Policies vary and fees can apply", "Policies vary by owner; confirm before you book"],
  ["Privacy", "Housekeeping and shared common areas", "Your own private space"],
];

const HOW_TO_CHOOSE = [
  {
    title: "Define your stay length",
    body: "For a short trip, a hotel can make sense. For a stay of 30 days or more, compare the total monthly cost of a furnished rental with a hotel's rate for the same dates.",
  },
  {
    title: "Consider how you work",
    body: "If you work from your stay, a separate workspace matters. Ask the owner about the desk, the internet provider and the connection speed.",
  },
  {
    title: "Compare the total cost",
    body: "Add rent, utilities, parking and other fees, and weigh cooking at home against dining out. Confirm what is included before you sign.",
  },
  {
    title: "Check location and commute",
    body: "Look at the commute to your office at the hours you will travel, and at access to groceries, a pharmacy and other services you use.",
  },
];

const TAX = [
  {
    title: "Employer-provided housing",
    body: "When an employer pays for housing, its value may be taxable income to the employee unless an exception applies. Ask a tax professional how this applies to your situation.",
  },
  {
    title: "Home office deduction",
    body: "Self-employed people who use part of a home exclusively and regularly for work may qualify for a home office deduction. Employees generally cannot claim it.",
  },
  {
    title: "Moving expenses",
    body: "Rules for deducting moving expenses have changed in recent years and differ for military members. Check the current rules before you plan around them.",
  },
  {
    title: "Per diem allowances",
    body: "Some employers reimburse housing under a per diem allowance. Reimbursement up to the applicable federal rate is generally not taxable; amounts above it may be.",
  },
];

export default function CorporateHousingGuidePage() {
  return (
    <GuideArticle
      eyebrow="Corporate housing guide"
      title="Corporate housing, explained"
      lead="What corporate housing is, how it compares with extended-stay hotels, how to choose a place, and tax questions to raise with a professional."
      cta={{
        title: "Browse furnished rentals",
        body: "Find furnished monthly housing for your next assignment or relocation, and talk directly with the owner.",
        primary: { href: "/search", label: "Browse rentals" },
        secondary: { href: "/housing-request", label: "Create a housing request" },
      }}
    >
      <GuideSection id="what" title="What is corporate housing?">
        <p>
          Corporate housing means furnished apartments, condos or homes rented for a few months at a time, usually 30
          days or longer, by business travelers, relocating employees and professionals on temporary assignments.
        </p>
        <p>
          Unlike a traditional lease, it comes ready to move in: furniture, bedding and kitchenware are in place, and
          utilities and internet are often included in the monthly price. Confirm what a listing includes before you
          commit.
        </p>
        <p>
          It is used for project assignments, by people between home purchases, by consultants on long engagements and by
          anyone who needs temporary housing during a renovation or after a life event.
        </p>
      </GuideSection>
      <GuideSection id="compare" title="Corporate housing and extended-stay hotels">
        <p>The most common question is how a furnished rental compares with an extended-stay hotel. In general:</p>
        <LegalTable
          head={["", "Extended-stay hotel", "Furnished rental"]}
          rows={COMPARISON.map(([aspect, hotel, rental]) => [aspect, hotel, rental])}
        />
        <p>Every property is different. Check the listing and ask the owner about anything that matters to you.</p>
      </GuideSection>
      <GuideSection id="choose" title="How to choose">
        <GuidePoints items={HOW_TO_CHOOSE} />
      </GuideSection>
      <GuideSection id="tax" title="Tax questions">
        <p>
          This is general information, not tax advice. A licensed tax professional can tell you how these rules apply to
          you.
        </p>
        <GuidePoints items={TAX} />
      </GuideSection>
    </GuideArticle>
  );
}

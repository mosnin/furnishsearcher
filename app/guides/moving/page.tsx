import type { Metadata } from "next";
import { GuideArticle, GuideChecklist, GuidePoints, GuideSection } from "@/components/guide-article";

export const metadata: Metadata = {
  title: "Moving checklist for furnished rentals",
  description:
    "A moving checklist for furnished rentals: before you move, on the day, after you arrive and what to bring.",
};

const SECTIONS = [
  {
    id: "before",
    title: "Before you move",
    items: [
      "Confirm the move-in date, time and how you will get the keys",
      "Read the agreement: utilities, parking, pets and notice requirements",
      "Save copies of your ID and agreement somewhere you can reach them",
      "Ask whether renters insurance is required, and arrange it if so",
      "Forward your mail",
      "Update your address with your employer, bank and insurers",
      "Confirm electricity, gas, water and internet are active",
      "Check parking, assigned spots and any permits",
      "Plan your route and arrival time",
      "Find the nearest grocery store, pharmacy and urgent care",
    ],
  },
  {
    id: "day-of",
    title: "On the day",
    items: [
      "Walk through before unpacking and photograph any existing damage",
      "Send those photos to the owner to create a dated record",
      "Find the circuit breaker, water shut-off and fire extinguisher",
      "Test the smoke and carbon monoxide detectors",
      "Check locks, windows and door latches",
      "Connect to the internet and check the speed",
      "Check the appliances, heating and air conditioning",
      "Note small maintenance items to report to the owner",
      "Ask for a move-in checklist from the owner, if they use one",
    ],
  },
  {
    id: "after",
    title: "After you arrive",
    items: [
      "Check whether you need to update your driver's license or registration",
      "Update your voter registration if it applies",
      "Set up rent payments as agreed with the owner",
      "Learn the building rules: quiet hours, recycling and guests",
      "Save the owner's contact details and any emergency number",
      "Set a reminder before your end date to confirm your plans",
    ],
  },
  {
    id: "bring",
    title: "What to bring",
    items: [
      "Your own bedding and pillows if you have allergies",
      "Towels and bath items, if they are not included",
      "Any small appliances you rely on",
      "Pantry staples and a reusable bag",
      "A work-from-home setup if you need one",
      "A power strip",
      "Medications and a small first-aid kit",
      "Important documents",
      "A few comfort items from home",
    ],
  },
];

const TIPS = [
  {
    title: "Document everything",
    body: "A dated video walkthrough on move-in day helps if there is a question about the deposit when you leave.",
  },
  {
    title: "Keep agreements in writing",
    body: "After a phone call, send a short written summary. A written record helps both sides later.",
  },
  {
    title: "Test the internet first",
    body: "If you work from your stay, check the connection on day one, before you depend on it.",
  },
  {
    title: "Stock the kitchen early",
    body: "A quick grocery run on the first day makes a furnished place feel like home sooner.",
  },
];

export default function MovingChecklistPage() {
  return (
    <GuideArticle
      eyebrow="Moving guide"
      title="Moving checklist for furnished rentals"
      lead="What to do before, during and after moving into a furnished rental, from signing the agreement to settling in."
      cta={{
        title: "Find your next home",
        body: "Browse furnished monthly rentals and talk directly with the owner.",
        primary: { href: "/search", label: "Browse rentals" },
        secondary: { href: "/resources", label: "More resources" },
      }}
    >
      {SECTIONS.map((section) => (
        <GuideSection key={section.id} id={section.id} title={section.title}>
          <GuideChecklist items={section.items} />
        </GuideSection>
      ))}
      <GuideSection id="tips" title="Tips">
        <GuidePoints items={TIPS} />
      </GuideSection>
    </GuideArticle>
  );
}

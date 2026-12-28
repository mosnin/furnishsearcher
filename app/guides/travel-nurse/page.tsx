import type { Metadata } from "next";
import { GuideArticle, GuideChecklist, GuidePoints, GuideSection, GuideSteps } from "@/components/guide-article";

export const metadata: Metadata = {
  title: "Travel nurse housing guide",
  description:
    "How to find furnished housing for a travel nursing assignment: what to look for, how to search, questions to ask owners and what to pack.",
};

const LOOK_FOR = [
  {
    title: "Distance to your facility",
    body: "Check the commute at the hours of your shifts, not only at rush hour. A short drive at 3 a.m. matters after a long shift.",
  },
  {
    title: "A furnished kitchen",
    body: "Cooking your own meals can lower your costs. Confirm cookware, plates, utensils and a coffee maker are included.",
  },
  {
    title: "Laundry",
    body: "After long shifts, in-unit or on-site laundry saves time. Check the listing or ask the owner.",
  },
  {
    title: "Reliable internet",
    body: "You may need it for training, charting or calls. Ask for the provider and the connection speed before committing.",
  },
  {
    title: "Flexible terms",
    body: "Look for month-to-month terms or dates that match your contract, and confirm what happens if it is extended or ends early.",
  },
  {
    title: "Safety and parking",
    body: "Look into the neighborhood, building access and whether there is secure parking, especially if you work nights.",
  },
];

const QUESTIONS = [
  {
    title: "Is the stay month to month, or is there a minimum?",
    body: "Confirm the minimum stay and whether the end date can move if your contract is extended.",
  },
  {
    title: "Is internet included, and how fast is it?",
    body: "Ask which provider serves the property and what speed to expect.",
  },
  {
    title: "What furniture and supplies are included?",
    body: "At minimum, check the bed and mattress, linens, towels, kitchen and a place to work. Ask about a TV, laundry and parking.",
  },
  {
    title: "What if I need to leave early?",
    body: "If your assignment is cut short or moves, find out how much notice is required and whether a fee applies.",
  },
  {
    title: "Are utilities included in the price?",
    body: "Some listings include electricity, gas, water and internet; others quote rent only. Clarify this before you sign.",
  },
];

const PACKING = [
  "Scrubs and comfortable work shoes",
  "Stethoscope and personal equipment",
  "Laptop and chargers",
  "Your own bedding, if you have allergies",
  "Favorite kitchen items",
  "Workout clothes",
  "License, certifications and insurance cards",
  "A small toolkit",
  "A power strip",
  "A first-aid kit and prescriptions",
];

export default function TravelNurseGuidePage() {
  return (
    <GuideArticle
      eyebrow="Traveler guide"
      title="Travel nurse housing guide"
      lead="How to find, evaluate and move into a furnished rental for your next travel nursing contract."
      cta={{
        title: "Find housing near your next assignment",
        body: "Search furnished monthly rentals by location and talk directly with the owner.",
        primary: { href: "/search", label: "Search rentals" },
        secondary: { href: "/housing-request", label: "Create a housing request" },
      }}
    >
      <GuideSection id="why" title="Why furnished rentals suit travel nurses">
        <p>
          Travel nurses need a comfortable, equipped home, but often only for the length of a contract. A hotel can feel
          impersonal after the first week, and a year-long lease rarely fits when the next assignment could be in another
          state.
        </p>
        <p>
          A furnished monthly rental gives you your own kitchen, bedroom and often laundry, with terms that can end when
          your contract does. On Getaway you talk directly with the owner, and travelers pay no booking fees to Getaway.
        </p>
      </GuideSection>
      <GuideSection id="look-for" title="What to look for">
        <GuidePoints items={LOOK_FOR} />
      </GuideSection>
      <GuideSection id="search" title="How to search">
        <p>Start as soon as you accept your assignment, so you have time to compare places.</p>
        <GuideSteps
          items={[
            "Search near your facility's address or neighborhood.",
            "Filter by dates, budget and the amenities you need, such as pets or parking.",
            "Save your search so you can return to it.",
            "Contact more than one owner until you have a signed agreement.",
            "Ask for a video call or a virtual walkthrough if you cannot visit in person.",
            "Read the agreement carefully: start and end dates, utilities and early departure terms.",
          ]}
        />
      </GuideSection>
      <GuideSection id="questions" title="Questions to ask the owner">
        <GuidePoints items={QUESTIONS} />
      </GuideSection>
      <GuideSection id="packing" title="What to pack">
        <p>Furnished rentals cover the essentials, but a few personal items help:</p>
        <GuideChecklist items={PACKING} />
      </GuideSection>
    </GuideArticle>
  );
}

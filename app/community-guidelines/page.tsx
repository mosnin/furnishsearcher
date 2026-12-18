import { SiteShell } from "@/components/site-shell";
import { L, LegalDocument, Mail, P, UL, legalMetadata, type LegalSection } from "@/components/legal/legal-document";
import { SITE } from "@/lib/site";

export const metadata = legalMetadata(
  "community-guidelines",
  `Standards of conduct for guests, hosts, listings, messages and reviews on ${SITE.name}, and how we enforce them.`
);

const n = SITE.name;

const sections: LegalSection[] = [
  {
    id: "purpose",
    title: "Purpose",
    content: (
      <P>
        These Community Guidelines describe what we expect from everyone who uses {n}: guests, hosts and anyone else who posts content or sends
        messages. They form part of our <L href="/terms">Terms of Service</L>. A stay of a month or more depends on trust between people who
        usually have not met. These standards exist to protect that trust.
      </P>
    ),
  },
  {
    id: "safety",
    title: "Safety",
    content: (
      <UL
        items={[
          "Do not threaten, harm or endanger anyone, or encourage others to do so.",
          "Hosts must provide safe, habitable housing, with working smoke and carbon monoxide detectors where required, and disclose known hazards.",
          "Guests must not damage property, create hazards, or allow conduct at the property that endangers neighbors or others.",
          "Do not use a property for any illegal activity, including drug manufacturing or distribution, human trafficking or sexual exploitation.",
          "Weapons must be handled in compliance with the law and any lawful house rules.",
          "In an emergency, call local emergency services first, then report the situation to us.",
        ]}
      />
    ),
  },
  {
    id: "respect",
    title: "Respect",
    content: (
      <UL
        items={[
          "Treat others with courtesy in messages, in reviews and in person.",
          "Do not harass, bully, stalk or intimidate anyone, including through repeated unwanted messages.",
          "No sexual harassment, unwanted sexual advances or sexually explicit content directed at other members.",
          "Do not use hateful slurs or content that attacks people based on a protected characteristic.",
          "Respect the property, the neighbors and the house rules that were disclosed before booking.",
        ]}
      />
    ),
  },
  {
    id: "honesty",
    title: "Honesty and accuracy",
    content: (
      <UL
        items={[
          "Represent yourself truthfully. Do not impersonate another person or organization or create accounts with false information.",
          "Hosts must list only properties they are authorized to rent, describe them accurately, and disclose all required charges before a guest commits.",
          "Guests must accurately state the dates, number of occupants and any pets or assistance animals.",
          "Honor commitments. Confirmed bookings should be cancelled only for genuine reasons and according to the applicable cancellation policy.",
        ]}
      />
    ),
  },
  {
    id: "discrimination",
    title: "No discrimination",
    content: (
      <P>
        Everyone must follow our <L href="/nondiscrimination">Fair Housing &amp; Nondiscrimination Policy</L>. Do not refuse, limit or set
        different terms for anyone based on a protected characteristic, and do not include discriminatory language or preferences in listings,
        profiles, messages or reviews.
      </P>
    ),
  },
  {
    id: "payments",
    title: "No scams or off-platform payment pressure",
    content: (
      <>
        <UL
          items={[
            "Do not ask anyone to pay by wire transfer, gift card, cryptocurrency, or a payment app to a stranger before they have verified the property and signed a rental agreement.",
            "Do not use off-platform contact or payment to avoid our policies, hide information from us, or evade fees that are shown on the Platform.",
            "Do not post listings for properties that do not exist or are not available, request deposits to \"hold\" a property you cannot rent, or use overpayment or refund schemes.",
            "Do not send links to imitation websites or ask other members for passwords or verification codes.",
          ]}
        />
        <P>
          If someone asks you to move a payment off-platform under pressure, refuses to let you see a property or its owner documentation, or
          asks for sign-in codes, stop and report it to <Mail to={SITE.emails.trust} />.
        </P>
      </>
    ),
  },
  {
    id: "privacy",
    title: "Privacy and recording devices",
    content: (
      <UL
        items={[
          "Hosts must disclose all security cameras and recording devices in their listing, including their location and whether they record audio.",
          "Cameras and recording devices are never allowed in bedrooms, bathrooms or any area used for sleeping, and no device may be hidden anywhere in the property.",
          "Do not record or monitor guests in private spaces, or record audio of guests without their knowledge and any consent required by law.",
          "Do not share another member's personal information, such as their address, phone number or identification documents, except as needed to complete a stay.",
          "Do not post photos or video of other people without their permission.",
        ]}
      />
    ),
  },
  {
    id: "prohibited-content",
    title: "Prohibited listings and content",
    content: (
      <>
        <P>The following are not allowed on the Platform:</P>
        <UL
          items={[
            "listings that are not furnished residential housing, or that are offered only for stays shorter than the minimum the Platform supports;",
            "listings for properties that cannot lawfully be rented on the terms offered;",
            "content that is false, misleading, defamatory or infringes someone else's intellectual property or privacy;",
            "sexually explicit content, graphic violence, or content that promotes illegal activity or self-harm;",
            "spam, advertising unrelated to a stay, chain messages, or links to malware; and",
            "personal contact details or external payment links placed in listing titles, descriptions or photos to route bookings off the Platform.",
          ]}
        />
      </>
    ),
  },
  {
    id: "reviews",
    title: "Review integrity",
    content: (
      <UL
        items={[
          "Reviews must be based on a real stay and reflect your honest experience.",
          "Do not offer, request or accept money, discounts or anything else of value in exchange for writing, changing or removing a review.",
          "Do not threaten a negative review, or withhold a deposit or other entitlement, to pressure someone (review extortion).",
          "Do not review your own listing, a listing you manage, or a competitor's listing, and do not create accounts to post reviews.",
          "Keep reviews relevant to the stay. Do not include personal information, discriminatory content or profanity directed at someone.",
          "Hosts may respond to reviews publicly. Responses must follow these same standards.",
        ]}
      />
    ),
  },
  {
    id: "messaging",
    title: "Messaging conduct",
    content: (
      <UL
        items={[
          "Use messaging to discuss stays and listings. Do not send bulk, promotional or unsolicited messages.",
          "Keep important terms, such as dates, prices and house rules, in writing on the Platform so both parties have a record.",
          "Respond in a reasonable time, and let the other person know promptly if your plans change.",
          "Do not use messages to harass, pressure, or request information you do not need for the stay.",
        ]}
      />
    ),
  },
  {
    id: "reporting",
    title: "Reporting and enforcement",
    content: (
      <>
        <P>
          You can report a listing, profile, message or review from the Platform, or email <Mail to={SITE.emails.trust} />. Reports are reviewed
          by people, and we do not tell the reported member who made a report. For emergencies, contact local authorities first.
        </P>
        <P>Depending on the severity, frequency and context of a violation, we may take one or more of these actions:</P>
        <UL
          ordered
          items={[
            "a warning and a request to correct the issue, such as editing a listing;",
            "removal of the content, such as a message, photo or review;",
            "temporary restrictions, such as unpublishing a listing or limiting messaging;",
            "suspension of the account; and",
            "permanent removal from the Platform, and where appropriate, referral to law enforcement.",
          ]}
        />
        <P>
          Serious violations, including threats of violence, fraud, discrimination and hidden recording devices, may lead to immediate suspension
          or removal without a prior warning. If you believe we made a mistake, reply to our notice or contact <Mail to={SITE.emails.trust} /> to
          request a review.
        </P>
      </>
    ),
  },
];

export default function CommunityGuidelinesPage() {
  return (
    <SiteShell>
      <LegalDocument slug="community-guidelines" sections={sections} />
    </SiteShell>
  );
}

import Link from "next/link";
import {
  DocLink,
  LegalDocument,
  Mail,
  P,
  UL,
  legalMetadata,
  type LegalSection,
} from "@/components/legal/legal-document";

export const metadata = legalMetadata(
  "host-terms",
  "Additional terms for property owners who list furnished homes for monthly stays on Getaway.",
);

const sections: LegalSection[] = [
  {
    id: "relationship",
    title: "Relationship to the Terms of Service",
    content: (
      <>
        <P>
          These Host Terms apply to anyone who creates, manages or publishes a listing on Getaway (a &ldquo;Host&rdquo;). They
          supplement and form part of our <DocLink slug="terms" />. Capitalized terms not defined here have the meanings
          given in the Terms of Service. If these Host Terms conflict with the Terms of Service, these Host Terms control for
          hosting activities.
        </P>
        <P>
          Getaway provides a venue for listing and communicating about furnished housing. You, not Getaway, offer the property,
          decide whether to accept a Guest, set the terms of the stay and are the party to any rental agreement with the
          Guest.
        </P>
      </>
    ),
  },
  {
    id: "accuracy",
    title: "Listing accuracy",
    content: (
      <>
        <P>Your listing must be accurate, complete and current. In particular:</P>
        <UL
          items={[
            "photos and video must show the actual property as it currently is, without misleading edits, and must not show people who have not agreed to appear;",
            "the description, property type, bedrooms, bathrooms, maximum occupancy, furnishings and amenities must match what the Guest will receive;",
            "the monthly price, security deposit, cleaning fee and any other required charges must be stated in the listing, and you may not add mandatory charges that were not disclosed before the Guest committed;",
            "availability must be kept up to date, including blocking dates that are no longer available; and",
            "the location must be accurate.",
          ]}
        />
        <P>
          Each listing must describe one specific, rentable unit. Duplicate, placeholder or bait listings are not permitted.
        </P>
      </>
    ),
  },
  {
    id: "authority",
    title: "Legal authority to rent",
    content: (
      <P>
        You represent that you own the property or are authorized by the owner to rent it on the terms you offer, and that
        renting it does not violate any lease, mortgage, condominium or homeowners association rules, cooperative agreement,
        insurance policy or other agreement binding on you or the property. If you are a tenant offering a sublet, you are
        responsible for obtaining any consent required from your landlord. We may ask you to provide evidence of your
        authority and may remove a listing if you cannot.
      </P>
    ),
  },
  {
    id: "compliance",
    title: "Compliance with laws",
    content: (
      <>
        <P>
          You are responsible for understanding and complying with all laws that apply to your property and your rental
          activity, including:
        </P>
        <UL
          items={[
            "business licenses, rental permits and registration requirements, including any registration number that must be displayed in your listing;",
            "rules that distinguish short-term rentals from mid-term or monthly rentals, minimum stay requirements, and the point at which a guest acquires tenant rights under local landlord-tenant law;",
            "zoning, building, fire, health and habitability codes, and occupancy limits;",
            "lease, homeowners association, condominium and cooperative restrictions;",
            "security deposit limits, holding, return and itemization requirements; and",
            "tax laws, as described in the Taxes section below.",
          ]}
        />
        <P>
          Laws vary by state, county and city and change over time. Getaway may display general information about local
          rules, but that information is not complete and does not relieve you of your obligation to comply.
        </P>
      </>
    ),
  },
  {
    id: "fair-housing",
    title: "Fair housing",
    content: (
      <P>
        You must comply with the federal Fair Housing Act, state and local fair housing laws and our{" "}
        <DocLink slug="nondiscrimination" />. You may not decline a Guest, impose different terms, or express any preference
        or limitation in your listing or messages based on a protected characteristic. You must consider requests for
        reasonable accommodations and may not charge pet fees or deposits for assistance animals.
      </P>
    ),
  },
  {
    id: "safety",
    title: "Safety",
    content: (
      <>
        <P>You are responsible for providing a property that is safe and habitable for the stay. At a minimum, you must:</P>
        <UL
          items={[
            "install and maintain working smoke detectors and, where there is a fuel-burning appliance, fireplace or attached garage, carbon monoxide detectors, as required by law;",
            "provide a fire extinguisher and a basic first-aid kit where practical;",
            "share emergency information with the Guest, including the local emergency number, the property address, exits, and how to shut off water, gas and electricity;",
            "disclose any hazards a reasonable Guest would want to know about, such as pools without barriers, steep stairs or construction nearby; and",
            "disclose all security cameras and recording devices in the listing. Devices that record video or audio are never permitted in bedrooms, bathrooms or any sleeping area, and must not be concealed.",
          ]}
        />
      </>
    ),
  },
  {
    id: "house-rules",
    title: "House rules",
    content: (
      <P>
        You may set reasonable house rules, such as quiet hours, smoking rules and limits on visitors, provided they are
        lawful, disclosed in your listing before the Guest commits, applied consistently to all Guests, and consistent with
        our <DocLink slug="nondiscrimination" />. You may not add material rules after a stay is confirmed without the
        Guest&rsquo;s agreement.
      </P>
    ),
  },
  {
    id: "pricing",
    title: "Pricing and fee disclosure",
    content: (
      <>
        <P>
          You set your monthly price and other charges. The total amount a Guest will be expected to pay, including rent,
          any cleaning fee, security deposit and other mandatory charges, must be disclosed on the Platform before the Guest
          submits a request or accepts an offer. Optional charges must be clearly identified as optional.
        </P>
        <P>
          Publishing a listing requires an active paid owner subscription, identity verification and approval of the
          current listing revision, as described on <Link href="/pricing">Plans and pricing</Link>. The price of a
          subscription or optional paid feature, what it covers, and its renewal and cancellation terms are shown to you at
          checkout before you commit.
        </P>
      </>
    ),
  },
  {
    id: "requests",
    title: "Accepting and declining requests",
    content: (
      <>
        <P>
          You decide whether to accept or decline each stay request. You should respond promptly; requests that are not
          answered within the time shown on the Platform may expire. Your reasons for declining must be lawful and
          consistent with our <DocLink slug="nondiscrimination" />.
        </P>
        <P>
          Accepting a request means you agree to host that Guest for the requested dates at the price and on the terms
          shown. Before accepting, confirm that the dates are available. You remain responsible for avoiding double
          bookings, including bookings made through other channels.
        </P>
      </>
    ),
  },
  {
    id: "offers",
    title: "Offers",
    content: (
      <P>
        You may send a Guest an offer with specific dates and a price. An offer is a binding offer on the stated terms until
        it expires, is withdrawn by you before acceptance, or is declined. If the Guest accepts, the stay is confirmed on
        those terms.
      </P>
    ),
  },
  {
    id: "cancellations",
    title: "Cancellations by Hosts",
    content: (
      <>
        <P>
          Cancelling a confirmed stay can leave a Guest without housing in an unfamiliar city. You should cancel only for a
          genuine reason, such as an emergency affecting the property or circumstances described in our{" "}
          <DocLink slug="cancellation-policy" />.
        </P>
        <P>If you cancel a confirmed stay:</P>
        <UL
          items={[
            "you must cancel through the Platform where available and notify the Guest as early as possible;",
            "you must promptly refund all amounts the Guest has paid you for any period of the stay that will not be provided, together with any refundable deposit, as required by your rental agreement and applicable law;",
            "the cancellation is recorded on your account and may be considered in moderation decisions; and",
            "repeated or unjustified cancellations may lead to reduced visibility, suspension of your listing or removal of your account.",
          ]}
        />
      </>
    ),
  },
  {
    id: "deposits",
    title: "Security deposits and rental agreements",
    content: (
      <>
        <P>
          You may require a security deposit if it is disclosed in your listing before the Guest commits. You are
          responsible for collecting, holding, returning and itemizing deductions from any deposit in accordance with your
          rental agreement and the law of the place where the property is located. Getaway does not collect, hold or decide
          disputes over deposits.
        </P>
        <P>
          You may ask a Guest to sign a written rental agreement for the stay. Its terms must be consistent with what you
          disclosed on the Platform, these Host Terms and applicable law. Provide the agreement to the Guest before the stay
          is confirmed, or as soon as possible afterward if the Guest agrees.
        </P>
      </>
    ),
  },
  {
    id: "check-in",
    title: "Check-in instructions",
    content: (
      <P>
        Provide clear and accurate check-in instructions, access codes or key arrangements, parking details and your contact
        information. Make sure the property is clean, ready and accessible at the agreed check-in time, and tell the Guest
        promptly if anything changes.
      </P>
    ),
  },
  {
    id: "insurance",
    title: "Insurance",
    content: (
      <P>
        Getaway does not provide insurance for Hosts, Guests or properties. You are responsible for obtaining and maintaining
        adequate insurance for your property and rental activity, including property and liability coverage that applies to
        furnished rentals of 30 days or more. Review your policy with your insurer, since many homeowners and renters
        policies exclude or limit coverage for rental activity.
      </P>
    ),
  },
  {
    id: "reviews",
    title: "Reviews",
    content: (
      <P>
        After a stay, Guests may review it. You may not offer anything of value for a review, ask a Guest to change or
        remove a review in exchange for something, threaten a Guest with a negative review, or review your own listing.
        Follow our <DocLink slug="community-guidelines" /> when writing or responding to reviews.
      </P>
    ),
  },
  {
    id: "content-license",
    title: "Content license for photos and video",
    content: (
      <P>
        You retain ownership of the photos, video and text you upload. You grant Getaway the license described in the Terms of
        Service to host, display, reproduce, format, crop, compress, transcode and distribute that content in connection
        with operating and promoting the Platform, including in search results, on maps and in marketing for your listing.
        You represent that you own or have permission to use all content you upload and that any identifiable person shown
        has consented.
      </P>
    ),
  },
  {
    id: "moderation",
    title: "Moderation and removal",
    content: (
      <P>
        New listings and changes to listing content are reviewed before they are published. We may decline to publish,
        require changes to, unpublish or remove a listing, and may suspend a Host account, if we reasonably believe the
        listing or Host violates these Host Terms, the Terms of Service or our policies, poses a safety or fraud risk, or
        where required by law. Where appropriate we will explain the reason and give you an opportunity to fix the issue.
        You can contact <Mail /> to ask about or appeal a decision.
      </P>
    ),
  },
  {
    id: "taxes",
    title: "Taxes",
    content: (
      <P>
        You are solely responsible for determining, collecting, reporting and remitting all taxes that apply to your rental
        income and activity, including income taxes and any occupancy, lodging, sales or similar taxes. Some jurisdictions
        exempt stays above a certain length from occupancy taxes and others do not. Getaway does not collect or remit taxes on
        your behalf.
      </P>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    content: (
      <P>
        Questions about these Host Terms can be sent to <Mail />.
      </P>
    ),
  },
];

export default function HostTermsPage() {
  return <LegalDocument slug="host-terms" sections={sections} />;
}

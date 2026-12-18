import { SiteShell } from "@/components/site-shell";
import { L, LegalDocument, Mail, P, UL, legalMetadata, type LegalSection } from "@/components/legal/legal-document";
import { SITE } from "@/lib/site";

export const metadata = legalMetadata(
  "nondiscrimination",
  `${SITE.name}'s Fair Housing and Nondiscrimination Policy: protected characteristics, prohibited conduct, accommodations and assistance animals, and how to report concerns.`
);

const n = SITE.name;

const sections: LegalSection[] = [
  {
    id: "commitment",
    title: "Our commitment",
    content: (
      <>
        <P>
          {n}{" "}is committed to a marketplace where everyone can find housing and be treated fairly. All members must comply with the federal Fair
          Housing Act, the Civil Rights Act of 1866, the Americans with Disabilities Act where it applies, and all state and local fair housing and
          anti-discrimination laws, as well as this policy. Where this policy is stricter than the law, this policy applies to conduct on the
          Platform.
        </P>
        <P>This policy is part of our <L href="/terms">Terms of Service</L> and <L href="/host-terms">Host Terms</L>.</P>
      </>
    ),
  },
  {
    id: "protected",
    title: "Protected characteristics",
    content: (
      <>
        <P>Members may not discriminate against anyone based on the following characteristics, whether actual or perceived:</P>
        <UL
          items={[
            "race or color;",
            "ethnicity or national origin, including ancestry, citizenship status and language;",
            "religion or creed;",
            "sex, including pregnancy;",
            "gender identity and gender expression;",
            "sexual orientation;",
            "familial status, including households with children under 18 and people who are pregnant or securing custody of a child;",
            "disability, including physical and mental impairments and the use of an assistance animal or mobility aid;",
            "age, where protected by applicable law;",
            "source of income, including housing assistance, vouchers and employer housing stipends, where protected by applicable law;",
            "marital status; and",
            "military or veteran status,",
          ]}
        />
        <P>and any other characteristic protected by the law of the place where the property is located.</P>
      </>
    ),
  },
  {
    id: "prohibited",
    title: "Prohibited actions",
    content: (
      <>
        <P>Based on a protected characteristic, members may not:</P>
        <UL
          items={[
            "decline a booking request, cancel a booking, or refuse to respond to a guest;",
            "offer different prices, deposits, fees, house rules, dates or other terms or conditions;",
            "include in a listing, profile, message or review any statement that indicates a preference, limitation or discrimination, such as \"ideal for a single professional,\" \"no children,\" or references to a preferred religion or nationality;",
            "steer a guest toward or away from a property, neighborhood or dates, or misrepresent that a property is unavailable;",
            "ask questions about protected characteristics that are not necessary to complete the stay, or require information or documents from some guests and not others;",
            "use a guest's profile photo, name or other details as a basis for a discriminatory decision; or",
            "retaliate against, threaten or interfere with anyone for exercising fair housing rights or reporting a concern.",
          ]}
        />
        <P>
          Hosts may apply lawful, neutral criteria consistently to every guest, such as occupancy limits required by law, the dates and length of
          the stay, and house rules disclosed in advance. Occupancy limits must be based on the property and applicable law, not on the
          composition of a household.
        </P>
      </>
    ),
  },
  {
    id: "accommodations",
    title: "Reasonable accommodations and assistance animals",
    content: (
      <>
        <P>
          Hosts must consider and respond in good faith to requests for reasonable accommodations from guests with disabilities, such as a change
          to a rule, policy or practice that is necessary for the guest to use and enjoy the home. A host may decline a request only where the law
          allows, for example if it would impose an undue financial and administrative burden or fundamentally alter the nature of the rental.
        </P>
        <P>
          <strong>Assistance animals are not pets.</strong> Service animals and emotional support animals that a guest needs because of a
          disability must be allowed even where a listing does not allow pets. Hosts may not charge pet fees, pet rent or pet deposits for
          assistance animals, but guests remain responsible for any actual damage the animal causes, as with any other damage under the rental
          agreement.
        </P>
        <P>
          Where a disability or the need for an assistance animal is not obvious, a host may request reliable information that the guest has a
          disability-related need, as permitted by law. Hosts may not ask about the nature or severity of a disability, require specific forms or
          certifications, or ask for medical records.
        </P>
      </>
    ),
  },
  {
    id: "exceptions",
    title: "Limited exceptions permitted by law",
    content: (
      <>
        <P>
          Certain fair housing laws contain narrow exceptions, for example for a person renting a room in a home where the host also lives and
          shares living space with the guest, or for housing that qualifies as housing for older persons. Where an exception lawfully applies, a
          host may rely on it only to the extent the law permits and must apply it consistently.
        </P>
        <P>
          These exceptions never permit discriminatory statements in listings or advertising, and they do not permit discrimination based on race
          or color. Hosts who share living space with guests may indicate a preference for guests of the same sex in that shared living space
          only where permitted by law. Hosts are responsible for understanding whether an exception applies to them.
        </P>
      </>
    ),
  },
  {
    id: "platform",
    title: "How we apply this policy on the Platform",
    content: (
      <UL
        items={[
          "Listings are reviewed before publication, and listing text that states a discriminatory preference is not published.",
          "Search and ranking do not use protected characteristics of guests or hosts.",
          "Guest profile photos and names are not used by the Platform to make booking decisions; hosts decide on requests and are accountable for those decisions.",
          "We do not offer filters or tools that let hosts screen guests based on protected characteristics.",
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
          If you believe you experienced or saw discrimination on the Platform, report it from the listing, profile or message, or email{" "}
          <Mail to={SITE.emails.trust} />. Include what happened, when, and the listing or member involved. We will review every report, may
          contact the people involved, and will not tell the other member who reported the concern.
        </P>
        <P>
          Violations of this policy may result in removal of content, cancellation of affected requests, and suspension or permanent removal of
          the account. We do not tolerate retaliation against anyone who reports a concern.
        </P>
        <P>
          You also have the right to file a complaint with the U.S. Department of Housing and Urban Development (HUD) or your state or local fair
          housing agency. Reporting to us does not affect that right.
        </P>
      </>
    ),
  },
];

export default function NondiscriminationPage() {
  return (
    <SiteShell>
      <LegalDocument slug="nondiscrimination" sections={sections} />
    </SiteShell>
  );
}

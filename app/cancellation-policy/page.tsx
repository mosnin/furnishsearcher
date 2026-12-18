import { SiteShell } from "@/components/site-shell";
import { H3, L, LegalDocument, LegalTable, Mail, P, UL, legalMetadata, type LegalSection } from "@/components/legal/legal-document";
import { SITE } from "@/lib/site";

export const metadata = legalMetadata(
  "cancellation-policy",
  `How the Flexible, Moderate and Strict cancellation policies work for monthly stays on ${SITE.name}, including refunds, notice periods and host cancellations.`
);

const n = SITE.name;

const sections: LegalSection[] = [
  {
    id: "overview",
    title: "Overview",
    content: (
      <>
        <P>
          Each listing on {n}{" "}uses one of three cancellation policies: Flexible, Moderate or Strict. The host chooses the policy, and it is shown
          on the listing before you request or accept a booking. The policy in effect when a booking is confirmed applies for the whole booking,
          even if the host later changes the listing.
        </P>
        <P>
          Because stays on {n}{" "}are generally a month or longer, each policy has two parts: what happens if you cancel <strong>before check-in</strong>,
          which affects the first month&rsquo;s rent, and how much <strong>notice</strong> is required to end a stay early after check-in.
        </P>
      </>
    ),
  },
  {
    id: "definitions",
    title: "Definitions",
    content: (
      <UL
        items={[
          <><strong>Check-in</strong> means 3:00 p.m. local time at the property on the check-in date, unless the listing or rental agreement states a different time.</>,
          <><strong>First month&rsquo;s rent</strong> means the rent for the first 30 days of the stay, or for the whole stay if it is shorter.</>,
          <><strong>Notice</strong> means a cancellation submitted through the Platform. The time recorded by the Platform is the time used to apply the policy.</>,
          <><strong>Unused days</strong> are days of the booked stay after the end of the notice period.</>,
          <><strong>Fees</strong> means cleaning fees and other one-time charges disclosed on the listing. Security deposits are addressed separately below.</>,
        ]}
      />
    ),
  },
  {
    id: "policies",
    title: "The three policies",
    content: (
      <>
        <LegalTable
          head={["", "Flexible", "Moderate", "Strict"]}
          rows={[
            [<strong key="a">Full refund of first month&rsquo;s rent if cancelled</strong>, "At least 7 days before check-in", "At least 30 days before check-in", "At least 60 days before check-in"],
            [<strong key="b">Partial refund</strong>, "Less than 7 days before check-in: refund of the first month's rent minus 7 days of rent", "15 to 29 days before check-in: 50% of the first month's rent", "30 to 59 days before check-in: 50% of the first month's rent"],
            [<strong key="c">No refund of first month&rsquo;s rent</strong>, "Cancelled after check-in", "Less than 15 days before check-in", "Less than 30 days before check-in"],
            [<strong key="d">Notice to end a stay early after check-in</strong>, "15 days", "30 days", "45 days"],
          ]}
        />
        <H3>Flexible</H3>
        <UL
          items={[
            "Cancel at least 7 days before check-in: full refund of all rent and fees paid.",
            "Cancel less than 7 days before check-in: full refund except 7 days of rent. Fees are refunded in full.",
            "After check-in: give at least 15 days' notice. You pay for the days you stayed and the 15-day notice period (or the rest of the booked stay, if shorter). Rent paid for unused days is refunded.",
          ]}
        />
        <H3>Moderate</H3>
        <UL
          items={[
            "Cancel at least 30 days before check-in: full refund of all rent and fees paid.",
            "Cancel 15 to 29 days before check-in: refund of 50% of the first month's rent, all rent for later months, and all fees.",
            "Cancel less than 15 days before check-in: the first month's rent is not refunded. Rent for later months and all fees are refunded.",
            "After check-in: give at least 30 days' notice. You pay for the days you stayed and the 30-day notice period (or the rest of the booked stay, if shorter). Rent paid for unused days is refunded.",
          ]}
        />
        <H3>Strict</H3>
        <UL
          items={[
            "Cancel at least 60 days before check-in: full refund of all rent and fees paid.",
            "Cancel 30 to 59 days before check-in: refund of 50% of the first month's rent, all rent for later months, and all fees.",
            "Cancel less than 30 days before check-in: the first month's rent is not refunded. Rent for later months and all fees are refunded.",
            "After check-in: give at least 45 days' notice. You pay for the days you stayed and the 45-day notice period (or the rest of the booked stay, if shorter). Rent paid for unused days is refunded.",
          ]}
        />
        <P>
          Under every policy, a cleaning fee is refunded in full if the stay is cancelled before check-in, and a booking request that has not been
          confirmed can be withdrawn at any time at no cost.
        </P>
      </>
    ),
  },
  {
    id: "deposits",
    title: "Security deposits",
    content: (
      <P>
        If a booking is cancelled before check-in, any security deposit paid must be returned in full. After check-in, security deposits are
        returned, and any deductions itemized, as required by the rental agreement and the law of the place where the property is located.
      </P>
    ),
  },
  {
    id: "host-cancellations",
    title: "Cancellations by hosts",
    content: (
      <>
        <P>
          Hosts should cancel a confirmed booking only for a genuine reason. If a host cancels, whatever the listing&rsquo;s policy, the guest is
          entitled to a full refund of all rent, fees and deposits paid for any part of the stay that will not be provided. If the host cancels
          after check-in, other than for a lawful reason such as a serious breach of the rental agreement by the guest, the host must give the
          notice required by the rental agreement and applicable law.
        </P>
        <P>
          Host cancellations are recorded on the host&rsquo;s account, and repeated or unjustified cancellations may lead to the consequences
          described in our <L href="/host-terms">Host Terms</L>.
        </P>
      </>
    ),
  },
  {
    id: "extenuating",
    title: "Extenuating circumstances",
    content: (
      <>
        <P>
          The policies above may not apply if a stay is prevented or made unsafe by events outside the guest&rsquo;s or host&rsquo;s control that
          occur after the booking was confirmed, such as:
        </P>
        <UL
          items={[
            "a declared emergency, epidemic or government travel restriction affecting the property's location;",
            "a natural disaster, severe weather or utility failure that makes the property uninhabitable;",
            "the death or serious illness of the guest, the host, or a member of their immediate family;",
            "a government order, including military deployment orders, that requires the guest to be elsewhere; or",
            "the cancellation or change of a documented work assignment by an employer or staffing agency, for stays booked for that assignment, where the guest gives notice promptly.",
          ]}
        />
        <P>
          In these cases the booking may be cancelled without penalty to either party, and rent and fees for days not used must be refunded. We
          may ask for reasonable documentation. Contact <Mail to={SITE.emails.support} /> if you believe an extenuating circumstance applies.
        </P>
      </>
    ),
  },
  {
    id: "process",
    title: "How cancellations are processed",
    content: (
      <>
        <UL
          items={[
            "Cancel from the booking page in your dashboard. The other party is notified immediately, and the cancelled dates are released on the host's calendar.",
            "The cancellation time recorded by the Platform is used to determine which part of the policy applies.",
            "Where rent and deposits were paid directly between the guest and host, the host must issue any refund owed under this policy within 14 days of the cancellation, using the original payment method where possible.",
            "Where a payment was processed through the Platform, we issue the refund owed under this policy to the original payment method. Banks may take additional days to post it.",
          ]}
        />
        <P>
          If you disagree about a refund, message the other party first. If you cannot resolve it, contact <Mail to={SITE.emails.support} /> with
          the booking details. We may help facilitate communication but are not a party to the rental agreement.
        </P>
      </>
    ),
  },
  {
    id: "lease",
    title: "Relationship to a lease or rental agreement",
    content: (
      <>
        <P>
          Hosts and guests often sign a lease or rental agreement for a monthly stay. The cancellation terms in that agreement must be consistent
          with the policy shown on the listing when the booking was confirmed. If they conflict, the terms more favorable to the guest apply to the
          extent permitted by law.
        </P>
        <P>
          Nothing in these policies limits any right or protection a guest or host has under applicable landlord-tenant or consumer protection
          law. For longer stays, a guest may acquire tenant rights under local law, and termination of the stay must then follow the notice and
          procedures that law requires.
        </P>
      </>
    ),
  },
];

export default function CancellationPolicyPage() {
  return (
    <SiteShell>
      <LegalDocument slug="cancellation-policy" sections={sections} />
    </SiteShell>
  );
}

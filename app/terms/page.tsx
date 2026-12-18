import { SiteShell } from "@/components/site-shell";
import { Caps, H3, L, LegalDocument, Mail, Notice, P, UL, legalMetadata, type LegalSection } from "@/components/legal/legal-document";
import { SITE } from "@/lib/site";

export const metadata = legalMetadata(
  "terms",
  `The Terms of Service that govern your use of ${SITE.name}, a marketplace for furnished stays of 30 days or more.`
);

const n = SITE.name;

const sections: LegalSection[] = [
  {
    id: "agreement",
    title: "Agreement to these Terms",
    content: (
      <>
        <P>
          These Terms of Service (the &ldquo;Terms&rdquo;) are a binding agreement between you and {SITE.legalEntity} (&ldquo;{n},&rdquo;
          &ldquo;we,&rdquo; &ldquo;us&rdquo; or &ldquo;our&rdquo;) and govern your access to and use of the {n}{" "}website, applications,
          application programming interfaces and related services (together, the &ldquo;Platform&rdquo;).
        </P>
        <P>
          By creating an account, joining the waitlist, submitting a booking request, publishing a listing or otherwise using the Platform, you
          agree to these Terms and to the policies they incorporate by reference, including the <L href="/privacy">Privacy Policy</L>,{" "}
          <L href="/cookies">Cookie Policy</L>, <L href="/community-guidelines">Community Guidelines</L>,{" "}
          <L href="/nondiscrimination">Fair Housing &amp; Nondiscrimination Policy</L>, <L href="/cancellation-policy">Cancellation Policies</L>,{" "}
          <L href="/copyright">Copyright &amp; DMCA Policy</L> and, if you list a property, the <L href="/host-terms">Host Terms</L>. If you do
          not agree, do not use the Platform.
        </P>
        <Notice>
          Section 20 contains a binding individual arbitration agreement and class action waiver that affect how disputes between you and{" "}
          {n}{" "}are resolved. You may opt out of arbitration within 30 days as described in Section 20.
        </Notice>
      </>
    ),
  },
  {
    id: "eligibility",
    title: "Eligibility",
    content: (
      <>
        <P>
          You must be at least 18 years old and able to form a legally binding contract to use the Platform. By using the Platform you represent
          that you meet these requirements, that you are not barred from using the Platform under applicable law, and that you have not
          previously been removed from the Platform by us.
        </P>
        <P>
          If you use the Platform on behalf of a company or other organization, you represent that you are authorized to bind that organization
          to these Terms, and &ldquo;you&rdquo; refers to both you and that organization.
        </P>
      </>
    ),
  },
  {
    id: "accounts",
    title: "Accounts and verification",
    content: (
      <>
        <P>
          You must provide accurate, current and complete information when you create an account and keep it up to date. You are responsible
          for safeguarding your sign-in credentials and for all activity under your account. Notify us immediately at{" "}
          <Mail to={SITE.emails.support} /> if you suspect unauthorized access.
        </P>
        <P>
          We may offer optional verification features, such as phone or identity checks. Verification indicates only that a particular step
          was completed; it is not an endorsement, background check or guarantee of any member&rsquo;s identity, conduct, property or
          suitability. You remain responsible for your own decisions about whom you deal with.
        </P>
        <P>You may not create more than one personal account, transfer your account to anyone else, or use another person&rsquo;s account.</P>
      </>
    ),
  },
  {
    id: "platform-role",
    title: "Our role as a marketplace",
    content: (
      <>
        <P>
          {n}{" "}is an online venue that lets people who offer furnished housing (&ldquo;Hosts&rdquo;) publish listings and lets people seeking
          housing (&ldquo;Guests&rdquo;) find those listings, communicate with Hosts and request stays, generally of 30 days or more.
        </P>
        <P>
          {n}{" "}is not a party to any rental agreement, lease, sublease or other arrangement between Hosts and Guests (a &ldquo;Rental
          Agreement&rdquo;). We do not own, operate, manage, lease or control any listed property. We are not a real estate broker, agent,
          property manager, landlord, insurer or travel agency, and we do not act as an agent for any member except where we expressly agree
          otherwise in writing for a limited purpose.
        </P>
        <P>
          We do not inspect properties or verify listing content, and we do not guarantee the existence, quality, safety, legality or
          suitability of any listing, the truth or accuracy of any listing or member content, or the ability of any Host to rent or any Guest
          to pay. Hosts and Guests are solely responsible for their Rental Agreements and for complying with them.
        </P>
      </>
    ),
  },
  {
    id: "host-responsibilities",
    title: "Host responsibilities",
    content: (
      <>
        <P>If you publish a listing, you agree to the <L href="/host-terms">Host Terms</L>, and you are responsible for, among other things:</P>
        <UL
          items={[
            "the accuracy and completeness of your listing, including photos, video, amenities, pricing, fees, availability, house rules and cancellation policy;",
            "having the legal right to rent the property for the dates and terms offered, including any consent required from an owner, lender, landlord, condominium or homeowners association;",
            "complying with all applicable laws, including fair housing, landlord-tenant, licensing, registration, zoning, occupancy, health, safety and tax laws;",
            "honoring confirmed bookings and the terms you advertised; and",
            "your own insurance coverage and the safety of your property.",
          ]}
        />
      </>
    ),
  },
  {
    id: "guest-responsibilities",
    title: "Guest responsibilities",
    content: (
      <>
        <P>If you request or book a stay, you agree to:</P>
        <UL
          items={[
            "provide accurate information about yourself, your travel dates, the number of occupants and any pets or assistance animals;",
            "review the listing, house rules, fees, cancellation policy and any Rental Agreement before you commit;",
            "pay all amounts you agree to pay under your Rental Agreement when due;",
            "use the property only for lawful residential purposes, comply with the Rental Agreement and house rules, and leave the property in the condition required by your Rental Agreement; and",
            "be responsible for the conduct of anyone you allow to stay at or visit the property.",
          ]}
        />
      </>
    ),
  },
  {
    id: "bookings",
    title: "Booking requests and confirmations",
    content: (
      <>
        <P>
          A Guest may send a booking request for specific dates. A request is not a booking. The Host may accept, decline or let a request
          expire; requests that are not answered within the period shown on the Platform expire automatically. A Host may also send a Guest a
          special offer with specific dates and terms.
        </P>
        <P>
          A booking is confirmed only when both parties have completed the steps shown on the Platform for that booking (for example, the Host
          accepts and the Guest confirms, or the Guest accepts a special offer) and the Platform shows the booking as confirmed. A confirmed
          booking represents the parties&rsquo; agreement to the stay on the terms shown, together with any Rental Agreement they sign. Where
          the terms of a separately signed Rental Agreement conflict with the terms shown on the Platform, the Rental Agreement controls as
          between Host and Guest to the extent permitted by law.
        </P>
        <P>
          We may decline, cancel or remove a booking request or booking where we reasonably believe it violates these Terms, involves fraud or
          a safety risk, or is required by law.
        </P>
      </>
    ),
  },
  {
    id: "payments",
    title: "Payments and fees",
    content: (
      <>
        <P>
          Any rent, deposit, fee or other amount you will be asked to pay for a stay, and any fee we charge for using the Platform or for
          optional paid features, will be shown to you before you commit. You will not be charged a Platform fee you have not seen and accepted.
        </P>
        <P>
          Unless the Platform expressly states that a payment for a stay is processed through the Platform, rent, security deposits and other
          stay-related amounts are paid directly between Host and Guest under their Rental Agreement, and {n}{" "}does not collect, hold or refund
          those amounts. Where the Platform does process a payment, it is handled by our third-party payment processor and is subject to the
          terms shown at checkout and to that processor&rsquo;s terms.
        </P>
        <P>
          Paid features for Hosts, if offered, are described together with their price, billing period, renewal terms and cancellation method
          before purchase, and are governed by those terms and the <L href="/host-terms">Host Terms</L>. You are responsible for any taxes
          that apply to amounts you pay or receive, except taxes we are required by law to collect.
        </P>
        <P>
          Never send money to a Host or Guest by wire transfer, gift card, cryptocurrency or any method requested outside the Platform before
          you have verified the property and signed a Rental Agreement. Requests to do so are a common sign of fraud; report them to{" "}
          <Mail to={SITE.emails.trust} />.
        </P>
      </>
    ),
  },
  {
    id: "cancellations",
    title: "Cancellations and refunds",
    content: (
      <P>
        Each listing displays one of the cancellation policies described in our <L href="/cancellation-policy">Cancellation Policies</L>. The
        policy shown on the listing when a booking is confirmed applies to that booking, together with any cancellation terms in a Rental
        Agreement and any rights you have under applicable law. Cancellations must be submitted through the Platform where the Platform
        supports it, and the time a cancellation is recorded by the Platform is the time used to apply the policy.
      </P>
    ),
  },
  {
    id: "content",
    title: "Your content and reviews",
    content: (
      <>
        <P>
          &ldquo;Member Content&rdquo; means anything you submit to the Platform, including listings, photos, video, profile information,
          messages and reviews. You retain ownership of your Member Content. You grant {n}{" "}a non-exclusive, worldwide, royalty-free,
          sublicensable and transferable license to host, store, reproduce, modify (for formatting, display and technical purposes), adapt,
          publish, display and distribute your Member Content in connection with operating, improving and promoting the Platform. This license
          continues for a commercially reasonable period after you delete Member Content or close your account, except that reviews and messages
          you have sent to others may be retained as part of the record of the Platform.
        </P>
        <P>
          You represent that you own or have all rights needed to grant this license, and that your Member Content does not infringe or
          violate anyone&rsquo;s rights or any law.
        </P>
        <P>
          Reviews must reflect a genuine stay or interaction and comply with the <L href="/community-guidelines">Community Guidelines</L>. You may
          not offer or accept anything of value in exchange for a review, write a review of your own listing, or threaten a negative review to
          obtain something. We may remove or decline to publish reviews that violate our policies, but we do not otherwise edit reviews for
          favorable or unfavorable content.
        </P>
      </>
    ),
  },
  {
    id: "prohibited",
    title: "Prohibited conduct",
    content: (
      <>
        <P>
          You must follow our <L href="/community-guidelines">Community Guidelines</L>. Without limiting them, you may not:
        </P>
        <UL
          items={[
            "violate any law or anyone else's rights, or use the Platform for any fraudulent, deceptive or harmful purpose;",
            "post false, misleading or duplicate listings, or list a property you are not authorized to rent;",
            "discriminate against any person in violation of our Fair Housing & Nondiscrimination Policy or applicable law;",
            "ask for or make payments outside the Platform in a way intended to deceive, avoid our policies, or evade fees shown on the Platform;",
            "harass, threaten, impersonate or intimidate anyone, or send spam or unsolicited commercial messages;",
            "collect personal information about other members except as needed to complete a stay, or use it for any other purpose;",
            "scrape, crawl or access the Platform by automated means except through our documented public API and in compliance with our robots.txt and rate limits;",
            "interfere with, probe, overload or circumvent the security or operation of the Platform, including bot-protection and rate limits; or",
            "copy, modify, reverse engineer or create derivative works of the Platform except as permitted by law.",
          ]}
        />
      </>
    ),
  },
  {
    id: "fair-housing",
    title: "Fair housing",
    content: (
      <P>
        All members must comply with the federal Fair Housing Act and all state and local fair housing and anti-discrimination laws, and with our{" "}
        <L href="/nondiscrimination">Fair Housing &amp; Nondiscrimination Policy</L>. Hosts may not refuse a booking, set different terms, or
        express a preference or limitation based on a protected characteristic. We may remove listings, content or accounts that violate this
        policy.
      </P>
    ),
  },
  {
    id: "ip",
    title: "Intellectual property",
    content: (
      <P>
        The Platform, including its software, design, text, graphics, logos and the {n}{" "}name and marks, is owned by {SITE.legalEntity}{" "}or its
        licensors and is protected by intellectual property laws. Subject to these Terms, we grant you a limited, revocable, non-exclusive,
        non-transferable license to access and use the Platform for its intended purpose. No other rights are granted. If you send us feedback or
        suggestions, we may use them without restriction or compensation to you.
      </P>
    ),
  },
  {
    id: "dmca",
    title: "Copyright complaints",
    content: (
      <P>
        We respect intellectual property rights and respond to notices of alleged infringement that comply with the Digital Millennium Copyright
        Act. See our <L href="/copyright">Copyright &amp; DMCA Policy</L> for how to submit a notice or counter-notice. We terminate the accounts
        of repeat infringers in appropriate circumstances.
      </P>
    ),
  },
  {
    id: "third-party",
    title: "Third-party services",
    content: (
      <P>
        The Platform relies on and may link to services operated by third parties, such as sign-in, maps, video playback, messaging delivery,
        bot protection and payment processing. Your use of those services may be subject to their own terms and privacy policies. We are not
        responsible for third-party services and do not endorse them, and their availability may change.
      </P>
    ),
  },
  {
    id: "disclaimers",
    title: "Disclaimers",
    content: (
      <>
        <Caps>
          The Platform and all content are provided &ldquo;as is&rdquo; and &ldquo;as available,&rdquo; without warranties of any kind, whether
          express, implied or statutory, including implied warranties of merchantability, fitness for a particular purpose, title,
          non-infringement and quiet enjoyment, and any warranties arising from course of dealing or usage of trade.
        </Caps>
        <P>
          We do not warrant that the Platform will be uninterrupted, secure or error-free, that listings or member content are accurate, or that
          any property will be available, safe or as described. You are solely responsible for your interactions with other members and for
          inspecting a property and its surroundings, reviewing any Rental Agreement and taking reasonable precautions. Some jurisdictions do not
          allow the exclusion of implied warranties, so some of these exclusions may not apply to you.
        </P>
      </>
    ),
  },
  {
    id: "liability",
    title: "Limitation of liability",
    content: (
      <>
        <Caps>
          To the fullest extent permitted by law, {SITE.legalEntity}{" "}and its affiliates, officers, directors, employees, agents and licensors will
          not be liable for any indirect, incidental, special, consequential, exemplary or punitive damages, or for any loss of profits,
          revenue, data, goodwill or use, or for any personal injury or property damage arising out of or relating to a stay, a property, a
          Rental Agreement or your interactions with other members, whether based on contract, tort (including negligence), strict liability or
          any other theory, even if advised of the possibility of such damages.
        </Caps>
        <Caps>
          To the fullest extent permitted by law, our total liability for all claims arising out of or relating to these Terms or the Platform
          will not exceed the greater of (a) the amounts you paid to {n} (not to Hosts or Guests) in the twelve months before the event giving
          rise to the claim and (b) one hundred U.S. dollars (US$100).
        </Caps>
        <P>
          These limitations are an essential part of the bargain between you and us and apply even if a limited remedy fails of its essential
          purpose. They do not limit liability that cannot be limited under applicable law, such as liability for gross negligence, willful
          misconduct or, where applicable, death or personal injury caused by our negligence.
        </P>
      </>
    ),
  },
  {
    id: "indemnification",
    title: "Indemnification",
    content: (
      <P>
        To the extent permitted by law, you will defend, indemnify and hold harmless {SITE.legalEntity}{" "}and its affiliates, officers, directors,
        employees and agents from and against any claims, liabilities, damages, losses and expenses, including reasonable attorneys&rsquo; fees,
        arising out of or related to (a) your breach of these Terms or our policies, (b) your Member Content, (c) your listing, property, stay or
        Rental Agreement, (d) your violation of any law or third-party right, or (e) your interactions with other members. We may assume
        exclusive control of the defense of any matter subject to indemnification, and you will cooperate with that defense.
      </P>
    ),
  },
  {
    id: "term",
    title: "Termination and suspension",
    content: (
      <>
        <P>
          You may stop using the Platform and close your account at any time from your account settings or by contacting{" "}
          <Mail to={SITE.emails.support} />. Closing your account does not cancel confirmed bookings or end obligations under a Rental Agreement.
        </P>
        <P>
          We may limit, suspend or terminate your access, remove listings or content, or cancel pending requests if we reasonably believe you have
          violated these Terms or our policies, created risk or legal exposure for us or other members, provided false information, or where
          required by law. Where appropriate and lawful, we will notify you and explain the reason, and you may contact us to appeal. Sections that
          by their nature should survive termination, including Sections 10 and 13 through 26, survive.
        </P>
      </>
    ),
  },
  {
    id: "disputes",
    title: "Dispute resolution, arbitration and class action waiver",
    content: (
      <>
        <Notice>
          Please read this section carefully. It requires you and {n}{" "}to resolve most disputes through binding individual arbitration rather than
          in court, and it waives the right to a jury trial and to participate in class actions.
        </Notice>
        <H3>Informal resolution</H3>
        <P>
          Before starting arbitration or a small claims case, you and we each agree to send the other a written notice describing the dispute and
          the relief sought, and to try in good faith to resolve it informally for at least 30 days. Send notices to us at{" "}
          <Mail to={SITE.emails.legal} /> and {SITE.legalAddress}. We will send notices to the email address on your account.
        </P>
        <H3>Agreement to arbitrate</H3>
        <P>
          Except as provided below, you and {n}{" "}agree that any dispute, claim or controversy arising out of or relating to these Terms, the
          Platform or your relationship with {n} (each, a &ldquo;Claim&rdquo;) will be resolved by final and binding arbitration on an individual
          basis. This agreement is governed by the Federal Arbitration Act. The arbitrator, and not a court, decides all questions of
          arbitrability, except that a court decides questions about the class action waiver and about whether a Claim falls within the small
          claims or intellectual property exceptions.
        </P>
        <P>
          Arbitration will be administered by the American Arbitration Association (&ldquo;AAA&rdquo;) under its Consumer Arbitration Rules (or,
          for Claims by a business user, its Commercial Arbitration Rules) in effect when the arbitration is filed, as modified by this section.
          The arbitration will take place in the county where you reside, or by video or written submissions if the parties agree or the rules
          allow. Payment of filing, administration and arbitrator fees is governed by the AAA rules, and we will pay any fees that the rules
          require a business to pay. The arbitrator may award the same individual relief a court could award, but only in favor of the individual
          party seeking relief and only to the extent needed to resolve that party&rsquo;s individual Claim.
        </P>
        <H3>Exceptions</H3>
        <P>
          Either party may bring an individual Claim in small claims court if it qualifies and remains there. Either party may also bring a
          lawsuit in court solely to seek an injunction against infringement or misuse of intellectual property.
        </P>
        <H3>Class action waiver</H3>
        <Caps>
          You and {n}{" "}agree that each may bring Claims against the other only in an individual capacity, and not as a plaintiff or class member in
          any purported class, collective, consolidated or representative proceeding. The arbitrator may not consolidate more than one
          person&rsquo;s Claims or preside over any form of class or representative proceeding.
        </Caps>
        <P>
          If the class action waiver is found unenforceable as to a particular Claim or request for relief, that Claim or request (and only that
          one) will be severed and decided by a court after the individual arbitration of all other Claims, and the agreement to arbitrate will
          not apply to it.
        </P>
        <H3>Jury trial waiver</H3>
        <P>
          To the extent any Claim proceeds in court rather than arbitration, you and {n}{" "}waive any right to a jury trial.
        </P>
        <H3>30-day right to opt out</H3>
        <P>
          You may opt out of this agreement to arbitrate by sending written notice to <Mail to={SITE.emails.legal} /> or to {SITE.legalEntity},{" "}
          {SITE.legalAddress}, within 30 days after you first accept these Terms. Your notice must include your name, the email address on your
          account and a clear statement that you opt out of arbitration. Opting out does not affect any other part of these Terms or any prior
          arbitration agreement you have with us.
        </P>
        <H3>Changes to this section</H3>
        <P>
          If we change this section after you have accepted it, you may reject the change by sending us written notice within 30 days of the
          change, in which case the version of this section you previously accepted will continue to apply.
        </P>
      </>
    ),
  },
  {
    id: "governing-law",
    title: "Governing law and venue",
    content: (
      <P>
        These Terms are governed by the Federal Arbitration Act, applicable federal law and the laws of the State of {SITE.governingLaw}, without
        regard to its conflict of laws principles. Any Claim not subject to arbitration will be brought exclusively in the state or federal
        courts located in the State of {SITE.governingLaw}, and you and we consent to personal jurisdiction there, except that you may bring a
        qualifying claim in the small claims court where you live. Nothing in this section deprives a consumer of the protection of mandatory
        laws of the place where the consumer lives.
      </P>
    ),
  },
  {
    id: "changes",
    title: "Changes to these Terms",
    content: (
      <P>
        We may update these Terms from time to time. If a change is material, we will give you reasonable advance notice by email or through the
        Platform before it takes effect. The updated Terms will show a new effective date. By continuing to use the Platform after the effective
        date, you agree to the updated Terms. If you do not agree, you must stop using the Platform and may close your account. Changes do not
        apply retroactively to bookings confirmed before the effective date.
      </P>
    ),
  },
  {
    id: "communications",
    title: "Electronic communications",
    content: (
      <P>
        You consent to receive communications from us electronically, including by email, in-app notifications and messages posted on the
        Platform, and you agree that all agreements, notices, disclosures and other communications we provide electronically satisfy any legal
        requirement that they be in writing. Service messages about your account, bookings and security are part of the Platform and cannot be
        turned off while your account is active. You may opt out of marketing emails using the unsubscribe link in each message. We will not
        send you text messages unless you provide a phone number and agree to receive them.
      </P>
    ),
  },
  {
    id: "notices",
    title: "Notices",
    content: (
      <P>
        We may send notices to the email address associated with your account or post them on the Platform; they are effective when sent or
        posted. Legal notices to {n}{" "}must be sent to <Mail to={SITE.emails.legal} /> with a copy by mail to {SITE.legalEntity},{" "}
        {SITE.legalAddress}.
      </P>
    ),
  },
  {
    id: "general",
    title: "Severability, assignment and entire agreement",
    content: (
      <>
        <P>
          If any provision of these Terms is held invalid or unenforceable, that provision will be enforced to the maximum extent permissible and
          the remaining provisions will remain in full force and effect, except as stated in Section 20 for the class action waiver.
        </P>
        <P>
          You may not assign or transfer these Terms without our prior written consent. We may assign these Terms in connection with a merger,
          acquisition, reorganization or sale of assets, or by operation of law. Our failure to enforce any provision is not a waiver of our right
          to do so later. Headings are for convenience only.
        </P>
        <P>
          These Terms, together with the policies incorporated by reference and any additional terms you accept for a specific feature, are the
          entire agreement between you and {n}{" "}about the Platform and supersede any prior agreements on that subject. Nothing in these Terms
          creates a partnership, joint venture, employment or agency relationship between you and {n}.
        </P>
      </>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    content: (
      <P>
        Questions about these Terms can be sent to <Mail to={SITE.emails.legal} /> or by mail to {SITE.legalEntity}, {SITE.legalAddress}. For
        help with your account or a booking, contact <Mail to={SITE.emails.support} />.
      </P>
    ),
  },
];

export default function TermsPage() {
  return (
    <SiteShell>
      <LegalDocument slug="terms" sections={sections} />
    </SiteShell>
  );
}

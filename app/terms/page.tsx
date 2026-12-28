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
  "terms",
  "Read the Getaway Terms of Service: your rights and responsibilities when you use the furnished rental marketplace.",
);

const sections: LegalSection[] = [
  {
    id: "acceptance",
    title: "Acceptance of terms",
    content: (
      <P>
        By accessing or using Getaway&rsquo;s website, mobile application or any related services (collectively, the
        &ldquo;Service&rdquo;), you agree to be bound by these Terms of Service and all applicable laws and regulations. If
        you do not agree with any of these terms, you are prohibited from using or accessing the Service. These Terms
        constitute a legally binding agreement between you and Getaway (&ldquo;Getaway,&rdquo; &ldquo;we,&rdquo; &ldquo;us&rdquo;
        or &ldquo;our&rdquo;).
      </P>
    ),
  },
  {
    id: "use",
    title: "Use of the Service",
    content: (
      <P>
        You may use the Service solely for lawful purposes and in accordance with these Terms. Getaway grants you a limited,
        non-exclusive, non-transferable, revocable license to access and use the Service for its intended purposes. You
        agree not to use the Service in any manner that could disable, overburden, damage or impair the platform, or
        interfere with any other party&rsquo;s use and enjoyment of the Service.
      </P>
    ),
  },
  {
    id: "accounts",
    title: "User accounts",
    content: (
      <P>
        To access certain features of the Service, you must register for an account and provide accurate, complete and
        current information. You are solely responsible for maintaining the confidentiality of your account credentials
        and sign-in codes and for all activities that occur under your account. Getaway reserves the right to terminate
        accounts, remove content and refuse service to anyone at our sole discretion.
      </P>
    ),
  },
  {
    id: "listings",
    title: "Listings and content",
    content: (
      <P>
        Property owners who post listings on Getaway represent and warrant that all listing information is accurate, complete
        and not misleading. Getaway reviews listings before publication but does not independently verify the accuracy of
        listings and makes no representations or warranties regarding the suitability, safety or legality of any property
        listed on the Service. You acknowledge that you are solely responsible for any content you post, publish or display
        through the Service.
      </P>
    ),
  },
  {
    id: "fees",
    title: "Fees and subscriptions",
    content: (
      <>
        <P>
          Getaway does not charge travelers booking fees or service fees to search, save listings, message owners or send
          stay requests.
        </P>
        <P>
          Property owners may prepare a listing draft without paying. Publishing a listing requires an active paid owner
          subscription, identity verification and approval of the current listing revision, as described on{" "}
          <Link href="/pricing">Plans and pricing</Link>. Optional paid features, such as featured placement, are sold
          separately. The price, billing period, renewal terms and how to cancel are shown at checkout before you pay. Getaway
          will not charge you a fee you have not seen and accepted before you commit.
        </P>
      </>
    ),
  },
  {
    id: "stay-requests",
    title: "Stay requests and offers",
    content: (
      <>
        <P>
          A traveler may send a property owner a stay request for specific dates. A request is not a booking. The owner may
          accept or decline it, and a request that is not answered within the period shown on the Service may expire. An
          owner may also send a traveler an offer with specific dates and terms, which the traveler may accept or decline
          until it expires or is withdrawn.
        </P>
        <P>
          A stay is confirmed only when the Service shows it as confirmed. A confirmed stay records the parties&rsquo;
          agreement to the dates and terms shown, together with any rental agreement they sign. Where a separately signed
          rental agreement conflicts with the terms shown on the Service, the rental agreement controls as between owner and
          traveler to the extent permitted by law.
        </P>
        <P>
          We may decline, cancel or remove a request, offer or stay where we reasonably believe it violates these Terms,
          involves fraud or a safety risk, or where the law requires it.
        </P>
      </>
    ),
  },
  {
    id: "payments",
    title: "Payments and transactions",
    content: (
      <>
        <P>
          All rental transactions, including rent payments, security deposits and any other financial arrangements, are
          conducted directly between property owners and travelers. Getaway is not a party to any rental agreement, does not
          hold funds in escrow and bears no liability for payment disputes between owners and travelers. You are solely
          responsible for complying with all applicable tax obligations arising from your use of the Service.
        </P>
        <P>
          Never send money by wire transfer, gift card, cryptocurrency or any method requested outside the Service before
          you have verified the property and signed a rental agreement. Requests to do so are a common sign of fraud. Report
          them to <Mail />.
        </P>
      </>
    ),
  },
  {
    id: "cancellations",
    title: "Cancellations",
    content: (
      <P>
        Where a listing shows a cancellation policy, the policy shown when a stay is confirmed applies to that stay,
        together with any cancellation terms in a rental agreement and any rights you have under applicable law. The{" "}
        <DocLink slug="cancellation-policy" /> describe how each policy works. Cancellations must be submitted through the
        Service where the Service supports it, and the time the Service records is the time used to apply the policy.
      </P>
    ),
  },
  {
    id: "content",
    title: "Your content and reviews",
    content: (
      <>
        <P>
          &ldquo;Member Content&rdquo; means anything you submit to the Service, including listings, photos, video, profile
          information, messages and reviews. You keep ownership of your Member Content. You grant Getaway a non-exclusive,
          worldwide, royalty-free license to host, store, reproduce, format, display and distribute your Member Content in
          connection with operating, improving and promoting the Service. You represent that you own or have all rights
          needed to grant this license.
        </P>
        <P>
          Reviews must reflect a genuine stay and follow the <DocLink slug="community-guidelines" />. You may not offer or
          accept anything of value in exchange for a review, review your own listing, or threaten a negative review to
          obtain something. We may remove or decline to publish reviews that violate our policies, but we do not otherwise
          edit reviews for favorable or unfavorable content.
        </P>
      </>
    ),
  },
  {
    id: "conduct",
    title: "Prohibited conduct",
    content: (
      <>
        <P>You agree not to:</P>
        <UL
          items={[
            "post false, inaccurate, misleading or duplicate listings, or list a property you are not authorized to rent;",
            "use the Service for any unlawful purpose or in violation of any local, state, national or international law;",
            "harass, threaten, impersonate or intimidate other users, or send spam or unsolicited commercial messages;",
            "discriminate against any person in violation of applicable fair housing law or our fair housing policy;",
            "ask for or make payments outside the Service in a way intended to deceive or to avoid our policies;",
            "attempt to gain unauthorized access to any portion or feature of the Service;",
            "use automated scripts, bots or other means to scrape or collect data from the Service without our prior written consent; or",
            "probe, overload or circumvent the security or operation of the Service, including bot protection, verification challenges and rate limits.",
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
        All members must comply with the federal Fair Housing Act, all state and local fair housing and
        anti-discrimination laws, and our <DocLink slug="nondiscrimination" />. Property owners may not refuse a stay, set
        different terms, or express a preference or limitation based on a protected characteristic. We may remove listings,
        content or accounts that violate this section.
      </P>
    ),
  },
  {
    id: "copyright",
    title: "Copyright complaints",
    content: (
      <P>
        We respect intellectual property rights and respond to notices of alleged infringement that comply with the Digital
        Millennium Copyright Act. The <DocLink slug="copyright" /> explains how to submit a notice or counter-notice. We
        terminate the accounts of repeat infringers in appropriate circumstances.
      </P>
    ),
  },
  {
    id: "third-party",
    title: "Third-party services",
    content: (
      <P>
        The Service relies on and may link to services operated by third parties, such as maps, payment checkout, identity
        verification, document signing, email delivery and bot protection. Your use of those services may be subject to
        their own terms and privacy policies. We are not responsible for third-party services, and their availability may
        change.
      </P>
    ),
  },
  {
    id: "termination",
    title: "Termination",
    content: (
      <P>
        Getaway reserves the right to suspend or terminate your access to the Service at any time, with or without cause, and
        with or without notice, effective immediately. Upon termination, your right to use the Service will cease
        immediately. All provisions of these Terms which by their nature should survive termination shall survive,
        including, without limitation, ownership provisions, warranty disclaimers, indemnity and limitations of liability.
      </P>
    ),
  },
  {
    id: "warranties",
    title: "Disclaimer of warranties",
    content: (
      <P>
        The Service is provided on an &ldquo;AS IS&rdquo; and &ldquo;AS AVAILABLE&rdquo; basis without warranties of any
        kind, whether express or implied, including but not limited to implied warranties of merchantability, fitness for a
        particular purpose or non-infringement. Getaway does not warrant that the Service will be uninterrupted, error-free,
        secure or free of viruses or other harmful components. Your use of the Service is at your sole risk.
      </P>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    content: (
      <P>
        If you have any questions about these Terms of Service, contact <Mail />.
      </P>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalDocument
      slug="terms"
      lead={
        <p>
          Please read these Terms of Service carefully before using Getaway. By using the Service, you agree to be bound by
          these terms.
        </p>
      }
      sections={sections}
    />
  );
}

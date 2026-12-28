import {
  DocLink,
  LegalDocument,
  Mail,
  P,
  Term,
  UL,
  legalMetadata,
  type LegalSection,
} from "@/components/legal/legal-document";

export const metadata = legalMetadata(
  "privacy",
  "Learn how Getaway collects, uses and protects your personal information, and the rights you have.",
);

const sections: LegalSection[] = [
  {
    id: "collect",
    title: "Information we collect",
    content: (
      <>
        <P>
          <Term label="Account information:">
            When you register, we collect your name, email address and sign-in details, and your phone number if you add
            one. Property owners may also provide property addresses and complete identity verification.
          </Term>
        </P>
        <P>
          <Term label="Listing data:">
            Property owners who create listings provide property descriptions, photos, pricing, availability and amenities.
            This information is displayed publicly on the platform once a listing is published.
          </Term>
        </P>
        <P>
          <Term label="Usage data:">
            We collect information about your interactions with the Service, including pages visited, search queries,
            filters applied, listings viewed and messages sent. We also collect device information such as IP address,
            browser type, operating system and referring URLs.
          </Term>
        </P>
        <P>
          <Term label="Market insights:">
            Our market-insights records use coarse search preferences and counts of native inquiries, new traveler
            conversations and housing requests. They do not contain message text, raw location queries, exact reference
            coordinates or requested stay dates. Browser observations use a random reference held in page memory, without
            an analytics cookie or local storage. Private hashed references help deduplicate observations and hide demand
            categories with fewer than ten contributing account or page-session references. These references are not
            verified unique people. Browser search observations respect Do Not Track and Global Privacy Control. Coarse
            daily activity and inactive contributor references become eligible for scheduled cleanup when their recorded
            day is older than 45 days; search deduplication rows when their day is older than two days. Bounded cleanup may
            take additional time. These limits describe market analytics records, rather than retention of your separate
            rental account, messages or requests.
          </Term>
        </P>
        <P>
          <Term label="Listing performance:">
            Owners can see daily aggregate search appearances, page views, successful share and copy actions and counts of
            native saves, requests, new traveler threads and housing matches. Browser observations use an in-memory
            reference and respect Do Not Track and Global Privacy Control. Private deduplication records store a hashed
            account or page reference, date and bounded listing and activity keys; they do not store IP addresses, raw
            messages, search criteria or precise location. Deduplication rows become eligible for bounded cleanup after two
            earlier full UTC days, and daily counts before the ninety-day UTC reporting window. First-collection metadata
            remains without visitor references. Native transaction counts are recorded when you explicitly save, inquire,
            message or request housing; browser analytics preferences do not suppress those operational counts. Owners see
            aggregates rather than visitor or account identifiers. Browser observations are not verified unique people.
          </Term>
        </P>
        <P>
          <Term label="Optional AI search:">
            If you are signed in and choose AI interpretation, your description and current search filters are sent through
            the Convex AI Gateway to its model providers. Avoid private contact, financial or medical information. The
            feature requests zero-data-retention inference routing and excludes data-collection endpoints; provider usage
            and billing metadata may still be retained. The application does not create a saved prompt or conversation
            history for this feature. Private rate-limit records contain a hashed account or page reference, counters and a
            request ID; records become eligible for bounded cleanup after three days without activity. Standard search is
            available without AI. Review interpreted filters and any unapplied preferences before searching.
          </Term>
        </P>
        <P>
          <Term label="Communications:">
            When you contact us or communicate with other users through our messaging system, we store those
            communications to facilitate the service, resolve disputes and improve user safety.
          </Term>
        </P>
      </>
    ),
  },
  {
    id: "use",
    title: "How we use your information",
    content: (
      <UL
        items={[
          "To operate and maintain the Service, including processing registrations, facilitating communications between property owners and travelers, and enabling search and discovery of listings.",
          "To personalize your experience by surfacing relevant listings, saving your search preferences and providing location-based results.",
          "To send transactional emails, service announcements and, where you have opted in, other communications about Getaway features.",
          "To detect, investigate and prevent fraudulent activity, abuse, spam and other prohibited conduct.",
          "To comply with legal obligations, enforce our Terms of Service, and protect the rights, property and safety of Getaway, our users and the public.",
          "To analyze usage patterns and improve the quality, security and performance of our platform.",
        ]}
      />
    ),
  },
  {
    id: "sharing",
    title: "Information sharing",
    content: (
      <>
        <P>
          We do not sell, rent or trade your personal information to third parties for their own marketing purposes. We
          share information only as described in this policy.
        </P>
        <P>
          <Term label="Between users:">
            When a traveler contacts a property owner about a listing, certain profile information (name, profile photo and
            message content) is shared to facilitate that communication. Published listing information is publicly visible
            to all users of the Service.
          </Term>
        </P>
        <P>
          <Term label="Service providers:">
            We share data with vendors who help us operate the platform, such as hosting and database providers, email
            delivery, identity verification, document signing, maps, bot protection and subscription checkout. They may use
            it only to provide their services to us.
          </Term>
        </P>
        <P>
          <Term label="Legal requirements:">
            We may disclose your information if required to do so by law or in response to valid requests by public
            authorities (for example, a court order or government agency subpoena).
          </Term>
        </P>
        <P>
          <Term label="Business transfers:">
            In the event of a merger, acquisition or sale of all or a portion of our assets, your information may be
            transferred as part of that transaction.
          </Term>
        </P>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies",
    content: (
      <P>
        We use cookies and similar browser storage to keep you signed in, protect forms and remember settings you choose.
        We do not use advertising cookies or analytics cookies. The <DocLink slug="cookies" /> lists what we store and how
        to control it.
      </P>
    ),
  },
  {
    id: "security",
    title: "Data security",
    content: (
      <P>
        We use technical and organizational measures designed to protect your personal information against unauthorized
        access, alteration, disclosure or destruction, including encryption of data in transit and access controls. No
        method of transmission over the Internet or electronic storage is completely secure, and we cannot guarantee
        absolute security.
      </P>
    ),
  },
  {
    id: "retention",
    title: "Data retention",
    content: (
      <P>
        We retain your personal information for as long as your account is active or as needed to provide the Service. If
        you close your account, we delete or anonymize your personal data, except where we are required to retain it for
        legal or compliance purposes, such as records of completed transactions, fraud prevention data or information
        subject to a legal hold. Listing data may be retained in anonymized form for analytics purposes.
      </P>
    ),
  },
  {
    id: "rights",
    title: "Your rights",
    content: (
      <>
        <P>Depending on your jurisdiction, you may have the following rights with respect to your personal information:</P>
        <UL
          items={[
            <Term key="access" label="Access:">Request a copy of the personal data we hold about you.</Term>,
            <Term key="rect" label="Rectification:">Request that we correct inaccurate or incomplete personal data.</Term>,
            <Term key="erase" label="Erasure:">Request deletion of your personal data, subject to certain exceptions.</Term>,
            <Term key="port" label="Portability:">Receive your personal data in a structured, machine-readable format.</Term>,
            <Term key="opt" label="Opt-out:">
              Change your email preferences in your account, or use the unsubscribe link in any non-essential email we
              send.
            </Term>,
          ]}
        />
        <P>
          To exercise any of these rights, contact <Mail kind="privacy" />. We respond to requests within the time
          required by applicable law.
        </P>
      </>
    ),
  },
  {
    id: "contact",
    title: "Contact us",
    content: (
      <P>
        If you have questions, concerns or complaints about this Privacy Policy or our data practices, contact{" "}
        <Mail kind="privacy" />. You also have the right to lodge a complaint with your local data protection authority if
        you believe we have not handled your information in compliance with applicable law.
      </P>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocument
      slug="privacy"
      lead={
        <p>
          Getaway (&ldquo;Getaway,&rdquo; &ldquo;we,&rdquo; &ldquo;us&rdquo; or &ldquo;our&rdquo;) is committed to protecting
          your privacy. This Privacy Policy explains how we collect, use, disclose and safeguard your information when you
          use our marketplace.
        </p>
      }
      sections={sections}
    />
  );
}

import { SiteShell } from "@/components/site-shell";
import { H3, L, LegalDocument, LegalTable, Mail, P, UL, legalMetadata, type LegalSection } from "@/components/legal/legal-document";
import { SITE } from "@/lib/site";

export const metadata = legalMetadata(
  "privacy",
  `How ${SITE.name} collects, uses, shares and protects personal information, and the privacy rights available to you, including under U.S. state laws.`
);

const n = SITE.name;

const sections: LegalSection[] = [
  {
    id: "scope",
    title: "Scope",
    content: (
      <>
        <P>
          This Privacy Policy explains how {SITE.legalEntity} (&ldquo;{n},&rdquo; &ldquo;we,&rdquo; &ldquo;us&rdquo;) collects, uses, discloses
          and protects personal information when you use our websites, applications, API and related services (the &ldquo;Platform&rdquo;), join
          our waitlist or contact us. It applies to guests, hosts, waitlist members and visitors.
        </P>
        <P>
          {SITE.legalEntity}{" "}is the business (or controller) responsible for the personal information described here. Hosts and guests who
          receive personal information about each other through the Platform are independently responsible for how they use it.
        </P>
      </>
    ),
  },
  {
    id: "collect",
    title: "Information we collect",
    content: (
      <>
        <H3>Information you provide</H3>
        <UL
          items={[
            <><strong>Account information:</strong> name, email address, sign-in credentials or the identifier of a third-party sign-in provider you choose, and your role as a guest or host.</>,
            <><strong>Profile information:</strong> profile photo, display name, city and state, occupation, biography and other details you choose to add. A phone number if you choose to verify one.</>,
            <><strong>Listing information (hosts):</strong> property address and location, description, photos, video, amenities, pricing, fees, availability, house rules, cancellation policy and check-in instructions.</>,
            <><strong>Messages:</strong> the content of messages you send to other members and to us through the Platform, and related metadata such as time sent and read status.</>,
            <><strong>Booking information:</strong> dates, number of occupants, pets or assistance animals, booking requests, special offers, booking status, cancellations and reviews.</>,
            <><strong>Saved items and searches:</strong> listings you save and search criteria you save for alerts.</>,
            <><strong>Waitlist, newsletter and contact submissions:</strong> email address, name, city, whether you are a guest or host, referral code, and anything you write to us.</>,
            <><strong>Payment information:</strong> if you purchase a paid feature, our payment processor collects your payment card or account details. We receive limited information such as the transaction amount, status and the last digits of the card, not full card numbers.</>,
            <><strong>Reports and support:</strong> information you provide when you report content or a member or ask for help.</>,
          ]}
        />
        <H3>Information collected automatically</H3>
        <UL
          items={[
            <><strong>Device and usage information:</strong> IP address, browser and device type, operating system, pages and listings viewed, referring URLs, approximate location derived from IP address, and dates and times of access.</>,
            <><strong>Cookies and similar technologies:</strong> cookies, local storage and session storage used to keep you signed in, protect the Platform, remember preferences and count listing views. See our <L href="/cookies">Cookie Policy</L>.</>,
            <><strong>Location:</strong> if you allow it in your browser, your device location to show nearby listings on a map. You can turn this off in your browser settings at any time.</>,
          ]}
        />
        <H3>Information from other sources</H3>
        <UL
          items={[
            "Sign-in providers you choose to connect (for example, your name, email address and profile photo).",
            "Other members, for example when a host or guest writes a review of you or reports a concern.",
            "Service providers that help us prevent fraud and abuse, such as bot-protection results.",
            "Our payment processor, about the status of transactions.",
          ]}
        />
      </>
    ),
  },
  {
    id: "use",
    title: "How we use information",
    content: (
      <>
        <P>We use personal information to:</P>
        <UL
          items={[
            "create and manage accounts, authenticate you and keep you signed in;",
            "publish listings and profiles, power search and matching, and show relevant results;",
            "enable messaging, booking requests, special offers, confirmations, cancellations and reviews between hosts and guests;",
            "send service communications, such as booking updates, message notifications, saved-search alerts, security notices and changes to our terms;",
            "manage the waitlist, send invitations and, where permitted, send newsletters and product news;",
            "process payments for paid features and keep financial records;",
            "detect, investigate and prevent fraud, spam, abuse, security incidents and violations of our policies, including moderation of listings and reviews;",
            "measure and improve the Platform, including listing view counts and aggregate statistics shown to hosts;",
            "comply with legal obligations, respond to lawful requests, and establish, exercise or defend legal claims; and",
            "carry out any other purpose we describe to you when we collect the information.",
          ]}
        />
        <P>
          We do not use personal information for automated decisions that produce legal or similarly significant effects about you. We do not sell
          personal information, and we do not use it for cross-context behavioral advertising.
        </P>
      </>
    ),
  },
  {
    id: "legal-bases",
    title: "Legal bases for processing (EEA and UK visitors)",
    content: (
      <>
        <P>
          The Platform is intended for housing in the United States. If you access it from the European Economic Area, the United Kingdom or
          Switzerland, we rely on the following legal bases:
        </P>
        <UL
          items={[
            <><strong>Contract:</strong> to provide the Platform and the features you request, such as your account, listings, messaging and bookings.</>,
            <><strong>Legitimate interests:</strong> to keep the Platform safe and secure, prevent fraud, improve our services and communicate with you about them, where those interests are not overridden by your rights.</>,
            <><strong>Consent:</strong> for optional cookies, marketing emails and device location. You may withdraw consent at any time without affecting prior processing.</>,
            <><strong>Legal obligation:</strong> to comply with applicable laws, such as tax, accounting and law enforcement requirements.</>,
          ]}
        />
      </>
    ),
  },
  {
    id: "sharing",
    title: "How we share information",
    content: (
      <>
        <H3>With other members</H3>
        <P>
          Your public profile (display name, photo, city and state, occupation, biography, verification indicators, member-since date and reviews)
          and your listings are visible to other users. Messages are visible to the members in the conversation. When a booking is confirmed, the
          host and guest can see the information needed for the stay; a listing&rsquo;s exact address and check-in instructions are shown only to
          the host, our administrators and guests with a confirmed stay. Public maps show an approximate location.
        </P>
        <H3>With service providers</H3>
        <P>We share information with vendors that process it on our behalf under contracts that limit their use of it, including providers of:</P>
        <UL
          items={[
            "authentication and account management;",
            "database and application hosting;",
            "email delivery;",
            "realtime messaging delivery, such as typing and presence indicators;",
            "video upload, processing and hosting;",
            "bot protection and security;",
            "payment processing for paid features; and",
            "map tiles, which receive your IP address and the map area you view when you open a map.",
          ]}
        />
        <H3>For legal reasons and safety</H3>
        <P>
          We may disclose information to law enforcement, government authorities or other parties if we believe in good faith that it is required
          by law, subpoena or other legal process; to protect the rights, property or safety of {n}, our members or the public; to enforce our
          terms; or to detect and address fraud or security issues.
        </P>
        <H3>Business transfers</H3>
        <P>
          If we are involved in a merger, acquisition, financing, reorganization, bankruptcy or sale of assets, personal information may be
          transferred as part of that transaction, subject to this Privacy Policy or a policy that is at least as protective.
        </P>
        <H3>With your consent or at your direction</H3>
        <P>We share information in other ways when you direct us to or consent, for example when you share a listing link.</P>
        <P>We may also share aggregated or de-identified information that cannot reasonably be used to identify you.</P>
      </>
    ),
  },
  {
    id: "no-sale",
    title: "No sale or sharing for targeted advertising",
    content: (
      <P>
        We do not sell personal information and we do not share personal information for cross-context behavioral advertising, as those terms
        are defined under U.S. state privacy laws, and we have not done so in the past twelve months. We do not knowingly sell or share the
        personal information of consumers under 16. If this changes, we will update this policy and provide the opt-out rights required by law
        before doing so.
      </P>
    ),
  },
  {
    id: "retention",
    title: "Retention",
    content: (
      <>
        <P>
          We keep personal information for as long as needed for the purposes described in this policy, including to provide the Platform,
          resolve disputes, enforce our agreements and comply with legal obligations. In general:
        </P>
        <UL
          items={[
            "account and profile information is kept while your account is active and deleted or de-identified within a reasonable period after you close it;",
            "listings, bookings, messages and reviews are kept while your account is active and for a period afterward to support the other party to a stay, resolve disputes and maintain the integrity of reviews;",
            "waitlist and newsletter entries are kept until you are invited and register, unsubscribe or ask us to delete them;",
            "payment and transaction records are kept for the period required by tax and accounting laws; and",
            "security logs and records of moderation actions are kept for as long as reasonably needed to protect the Platform.",
          ]}
        />
      </>
    ),
  },
  {
    id: "security",
    title: "Security",
    content: (
      <P>
        We use administrative, technical and physical safeguards designed to protect personal information, including encrypted connections
        (HTTPS), access controls that limit who can see sensitive information, server-side authorization checks, and bot protection and rate
        limits on public forms. No method of transmission or storage is completely secure, and we cannot guarantee absolute security. If we learn
        of a security incident that affects your personal information, we will notify you as required by law.
      </P>
    ),
  },
  {
    id: "children",
    title: "Children",
    content: (
      <P>
        The Platform is not directed to, and may not be used by, anyone under 18. We do not knowingly collect personal information from children
        under 18. If you believe a child has provided us personal information, contact <Mail to={SITE.emails.privacy} /> and we will delete it.
      </P>
    ),
  },
  {
    id: "international",
    title: "International transfers",
    content: (
      <P>
        We are based in the United States and process information in the United States and in other countries where our service providers
        operate. These countries may have data protection laws different from those where you live. Where required, we use appropriate
        safeguards for transfers, such as standard contractual clauses approved by the European Commission or the UK.
      </P>
    ),
  },
  {
    id: "rights",
    title: "Your choices and rights",
    content: (
      <>
        <P>Depending on where you live, and subject to exceptions under applicable law, you may have the right to:</P>
        <UL
          items={[
            <><strong>Access</strong> the personal information we hold about you and receive information about how we process it;</>,
            <><strong>Correct</strong> inaccurate personal information;</>,
            <><strong>Delete</strong> personal information;</>,
            <><strong>Portability:</strong> receive a copy of your personal information in a portable, machine-readable format;</>,
            <><strong>Opt out</strong> of marketing emails, and of any sale, sharing for targeted advertising or profiling with significant effects (we do not engage in these);</>,
            <><strong>Object to or restrict</strong> certain processing, and withdraw consent where processing is based on consent; and</>,
            <><strong>Appeal</strong> our decision on a request.</>,
          ]}
        />
        <P>
          You can update most account and profile information yourself in your dashboard settings, and you can unsubscribe from marketing emails
          using the link in each email. EEA and UK residents may also lodge a complaint with their local data protection authority.
        </P>
      </>
    ),
  },
  {
    id: "us-states",
    title: "U.S. state privacy rights",
    content: (
      <>
        <H3 id="california">California residents</H3>
        <P>
          This section supplements this policy for California residents under the California Consumer Privacy Act, as amended by the California
          Privacy Rights Act (together, the &ldquo;CCPA&rdquo;).
        </P>
        <P>
          <strong>Notice at collection.</strong> The table below lists the categories of personal information we have collected in the past
          twelve months, the sources, the business purposes for which we use them, and the categories of recipients to whom we disclose them for a
          business purpose. We collect each category for the purposes described in Section 3 and retain it as described in Section 7.
        </P>
        <LegalTable
          head={["Category", "Examples", "Sources", "Disclosed to"]}
          rows={[
            ["Identifiers", "Name, email address, account ID, IP address", "You; your device; sign-in providers", "Service providers; other members (display name only); legal authorities as required"],
            ["Customer records", "Phone number, payment transaction records", "You; payment processor", "Service providers; legal authorities as required"],
            ["Commercial information", "Listings, booking requests and bookings, paid features purchased", "You; other members", "Other members in the booking; service providers"],
            ["Internet or network activity", "Pages and listings viewed, device and browser data, interactions", "Your device", "Service providers"],
            ["Geolocation data", "Approximate location from IP; device location if you allow it; listing address", "Your device; you", "Service providers; members with a confirmed stay (listing address)"],
            ["Audio, electronic and visual information", "Profile photos, listing photos and video", "You", "Other members and the public; service providers"],
            ["Professional information", "Occupation you add to your profile", "You", "Other members and the public"],
            ["Inferences", "Search preferences derived from your saved searches", "Our analysis of your activity", "Not disclosed"],
            ["Sensitive personal information", "Account sign-in credentials; precise geolocation if you allow it", "You; your device", "Service providers"],
          ]}
        />
        <P>
          We use sensitive personal information only for purposes permitted by the CCPA, such as providing the services you request, security
          and integrity, and we do not use it to infer characteristics about you. Because of this, we do not offer a separate right to limit the
          use of sensitive personal information; if our practices change, you will have the <strong>right to limit</strong> that use and we will
          provide a method to exercise it.
        </P>
        <P>
          <strong>Your CCPA rights.</strong> California residents have the right to know and access the categories and specific pieces of
          personal information we have collected, the sources, purposes and recipients; to delete; to correct; to opt out of sale and sharing;
          to limit the use of sensitive personal information as described above; and not to receive discriminatory treatment for exercising
          these rights.
        </P>
        <P>
          <strong>Non-discrimination.</strong> We will not deny you services, charge you different prices, or provide a different level or
          quality of service because you exercised your privacy rights.
        </P>
        <P>
          <strong>Authorized agents.</strong> You may use an authorized agent to submit a request on your behalf. We may require the agent to
          provide signed written permission from you and may ask you to verify your identity directly with us, unless the agent holds a valid
          power of attorney.
        </P>
        <P>
          <strong>Shine the Light.</strong> We do not disclose personal information to third parties for their own direct marketing purposes.
        </P>
        <H3 id="other-states">Residents of other U.S. states</H3>
        <P>
          Residents of states with comprehensive privacy laws, including Virginia, Colorado, Connecticut, Utah, Texas, Oregon, Montana, Iowa,
          Delaware, New Hampshire, New Jersey, Nebraska, Tennessee, Minnesota, Maryland, Indiana, Kentucky and Rhode Island, may have rights to
          confirm whether we process their personal data, and to access, correct, delete and obtain a portable copy of it, and to opt out of
          targeted advertising, the sale of personal data and profiling in furtherance of decisions that produce legal or similarly significant
          effects. We do not sell personal data, process it for targeted advertising or engage in such profiling. We process sensitive data only
          with consent where required.
        </P>
        <P>
          <strong>Appeals.</strong> If we decline to take action on your request, you may appeal by replying to our decision or emailing{" "}
          <Mail to={SITE.emails.privacy} /> with the subject line &ldquo;Privacy appeal&rdquo; within a reasonable period. We will respond in
          writing within the time required by law and explain the reasons for our decision. If your appeal is denied, you may contact your
          state attorney general.
        </P>
      </>
    ),
  },
  {
    id: "gpc",
    title: "Global Privacy Control and Do Not Track",
    content: (
      <>
        <P>
          <strong>Global Privacy Control.</strong> We honor the Global Privacy Control (GPC) signal. When your browser sends GPC, we treat it as a
          request to opt out of the sale and sharing of personal information and of targeted advertising for that browser, and we automatically
          decline optional cookies without showing you a cookie banner. Because we do not sell or share personal information, no further
          action is needed for your account.
        </P>
        <P>
          <strong>Do Not Track.</strong> Some browsers send a &ldquo;Do Not Track&rdquo; signal. Because there is no common industry standard for
          interpreting it, we do not respond to Do Not Track signals beyond our handling of GPC. We do not track you across third-party websites.
        </P>
      </>
    ),
  },
  {
    id: "exercise",
    title: "How to exercise your rights",
    content: (
      <>
        <P>
          To make a request, email <Mail to={SITE.emails.privacy} /> from the email address associated with your account, or write to us at{" "}
          {SITE.legalEntity}, Attn: Privacy, {SITE.legalAddress}. Tell us which right you want to exercise and the state or country where you
          live.
        </P>
        <P>
          We will verify your request by confirming that you control the email address or account associated with the information, and we may ask
          for additional information where needed to protect your information. We will respond within the time required by applicable law
          (generally 45 days, which may be extended where permitted). We do not charge a fee to process requests unless they are manifestly
          unfounded or excessive.
        </P>
      </>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    content: (
      <P>
        We may update this Privacy Policy from time to time. The effective date at the top shows when it was last changed. If we make material
        changes, we will notify you by email or through the Platform before they take effect. Where required by law, we will ask for your
        consent.
      </P>
    ),
  },
  {
    id: "contact",
    title: "Contact us",
    content: (
      <P>
        If you have questions about this Privacy Policy or our privacy practices, contact <Mail to={SITE.emails.privacy} /> or write to{" "}
        {SITE.legalEntity}, Attn: Privacy, {SITE.legalAddress}.
      </P>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <SiteShell>
      <LegalDocument slug="privacy" sections={sections} />
    </SiteShell>
  );
}

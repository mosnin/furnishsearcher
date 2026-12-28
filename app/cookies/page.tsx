import {
  DocLink,
  H3,
  LegalDocument,
  Mail,
  P,
  UL,
  legalMetadata,
  type LegalSection,
} from "@/components/legal/legal-document";

export const metadata = legalMetadata(
  "cookies",
  "Learn which cookies and browser storage Getaway uses and how to manage them.",
);

const sections: LegalSection[] = [
  {
    id: "what",
    title: "What are cookies?",
    content: (
      <>
        <P>
          Cookies are small text files that are placed on your device when you visit a website. They are widely used to make
          websites work and to provide information to site owners.
        </P>
        <P>
          Websites can also keep information in your browser&rsquo;s local storage or session storage. For simplicity, this
          policy refers to cookies and this browser storage together as &ldquo;cookies.&rdquo;
        </P>
      </>
    ),
  },
  {
    id: "types",
    title: "Cookies we use",
    content: (
      <>
        <H3>Essential cookies</H3>
        <P>
          These are necessary for the website to work and cannot be switched off in our systems. They are set in response
          to actions you take, such as signing in or submitting a form. Examples:
        </P>
        <UL
          items={[
            "session cookies that keep you signed in;",
            "security tokens that protect sign-in and forms against misuse; and",
            "a bot-protection check on some forms, where it is enabled.",
          ]}
        />
        <H3>Preference storage</H3>
        <P>
          These remember choices you make so the site works the way you left it. They stay in your browser and are not
          used to track you across other websites. Examples:
        </P>
        <UL
          items={[
            "whether the dashboard sidebar is collapsed; and",
            "a referral code you followed, kept until you finish signing up.",
          ]}
        />
        <P>We do not use advertising cookies or analytics cookies.</P>
      </>
    ),
  },
  {
    id: "third-party",
    title: "Third-party services",
    content: (
      <P>
        Some features load content from services operated by others, such as map tiles, subscription checkout and bot
        protection on forms. When you use those features, the provider receives your request, including your IP address,
        and may set its own cookies under its own privacy policy. We do not control those cookies.
      </P>
    ),
  },
  {
    id: "manage",
    title: "How to manage cookies",
    content: (
      <>
        <P>
          Most browsers let you view and delete cookies and site data in their settings. You can usually find these
          settings in the &ldquo;Settings,&rdquo; &ldquo;Options&rdquo; or &ldquo;Preferences&rdquo; menu of your browser:
        </P>
        <UL
          items={[
            "Chrome: Settings, then Privacy and security, then Third-party cookies or Site data",
            "Firefox: Settings, then Privacy & Security, then Cookies and Site Data",
            "Safari: Settings, then Privacy, then Manage Website Data",
            "Edge: Settings, then Cookies and site permissions",
          ]}
        />
        <P>
          Blocking essential cookies will stop core features of Getaway from working, including signing in. Clearing
          preference storage resets the choices it remembers.
        </P>
      </>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    content: (
      <P>
        For more about how we handle your data, see the <DocLink slug="privacy" />. Questions about cookies can be sent
        to <Mail kind="privacy" />.
      </P>
    ),
  },
];

export default function CookiesPage() {
  return (
    <LegalDocument
      slug="cookies"
      lead={
        <p>
          Getaway uses cookies and similar browser storage to operate the platform and remember your settings. This policy
          explains what we use and why.
        </p>
      }
      sections={sections}
    />
  );
}

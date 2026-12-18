import { SiteShell } from "@/components/site-shell";
import { L, LegalDocument, LegalTable, Mail, P, UL, legalMetadata, type LegalSection } from "@/components/legal/legal-document";
import { CookieSettingsButton } from "@/components/marketing/cookie-settings-button";
import { SITE } from "@/lib/site";

export const metadata = legalMetadata(
  "cookies",
  `The cookies, local storage and similar technologies ${SITE.name} uses, why, and how to control them.`
);

const n = SITE.name;

const sections: LegalSection[] = [
  {
    id: "what",
    title: "What cookies and similar technologies are",
    content: (
      <>
        <P>
          Cookies are small text files that a website stores in your browser. Similar technologies include local storage and session storage,
          which let a website keep small amounts of data in your browser, and scripts or embedded content provided by third parties. In this
          policy we call all of these &ldquo;cookies.&rdquo;
        </P>
        <P>
          First-party cookies are set by {n}. Third-party cookies are set by another service that provides a feature on our pages. Session cookies
          are deleted when you close your browser; persistent cookies remain until they expire or you delete them.
        </P>
        <P>This policy supplements our <L href="/privacy">Privacy Policy</L>.</P>
      </>
    ),
  },
  {
    id: "categories",
    title: "Categories we use",
    content: (
      <>
        <P>
          <strong>Strictly necessary.</strong> These are required for the Platform to work and cannot be switched off. They keep you signed in,
          keep your session secure, protect forms from automated abuse and remember your cookie choice. Under applicable law, these do not
          require consent.
        </P>
        <P>
          <strong>Functional.</strong> These remember choices that improve your experience, such as a referral code you arrived with, and help us
          count listing views without counting the same visit twice. They do not track you across other websites.
        </P>
        <P>
          <strong>Analytics.</strong> We do not currently use analytics cookies. If we introduce them, they will be optional, they will be set only
          after you accept optional cookies, and we will update this policy and the table below first.
        </P>
        <P>We do not use advertising or cross-site tracking cookies.</P>
      </>
    ),
  },
  {
    id: "table",
    title: "Technologies we use",
    content: (
      <LegalTable
        head={["Name or provider", "Type", "Purpose", "Duration"]}
        rows={[
          [
            <>Authentication session (Clerk), including <code>__session</code>, <code>__client_uat</code> and related cookies</>,
            "Strictly necessary, first party and authentication provider",
            "Keeps you signed in and verifies that requests come from your session.",
            "Session tokens refresh every few minutes; sign-in state lasts until you sign out or it expires",
          ],
          [
            "Cloudflare Turnstile (challenges.cloudflare.com)",
            "Strictly necessary, third party",
            "Distinguishes people from bots on public forms such as the waitlist, contact and housing request forms.",
            "Session or short-lived",
          ],
          [
            <><code>cookie_consent</code> (cookie and local storage)</>,
            "Strictly necessary, first party",
            "Remembers whether you accepted optional cookies or chose necessary only.",
            "180 days",
          ],
          [
            <><code>ref_code</code> (local storage)</>,
            "Functional, first party",
            "Remembers a referral code from a link you followed so it can be applied when you create an account.",
            "Until you clear site data",
          ],
          [
            <><code>ff_view_session</code> (session storage)</>,
            "Functional, first party",
            "A random identifier for the current tab so a listing view is counted once per visit.",
            "Until you close the tab",
          ],
          [
            "Mux Player playback data",
            "Functional, third party",
            "When you play a listing video, the video player may store a random viewer identifier and send playback quality data (for example, buffering and errors) to our video provider so videos play reliably.",
            "The viewer identifier is long-lived, as set by the video provider; playback data is sent only while a video plays",
          ],
        ]}
      />
    ),
  },
  {
    id: "manage",
    title: "How to manage cookies",
    content: (
      <>
        <P>
          <strong>Our consent banner.</strong> The first time you visit, we ask whether you accept optional cookies or want necessary cookies
          only. You can change your choice at any time:
        </P>
        <div>
          <CookieSettingsButton />
        </div>
        <P>
          <strong>Global Privacy Control.</strong> If your browser sends a Global Privacy Control signal, we treat it as a refusal of optional
          cookies and do not show the banner.
        </P>
        <P>
          <strong>Browser settings.</strong> Most browsers let you view, block and delete cookies and site data. Blocking strictly necessary
          cookies will prevent you from signing in and may stop parts of the Platform from working. Guidance for common browsers:
        </P>
        <UL
          items={[
            <L key="c" href="https://support.google.com/chrome/answer/95647">Google Chrome</L>,
            <L key="s" href="https://support.apple.com/guide/safari/manage-cookies-sfri11471/mac">Apple Safari</L>,
            <L key="f" href="https://support.mozilla.org/kb/clear-cookies-and-site-data-firefox">Mozilla Firefox</L>,
            <L key="e" href="https://support.microsoft.com/microsoft-edge/delete-cookies-in-microsoft-edge-63947406-40ac-c3b8-57b9-2a946a29ae09">Microsoft Edge</L>,
          ]}
        />
      </>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    content: (
      <P>
        We will update this policy and the table above before we add a new category of cookies or a new third-party technology. The effective
        date at the top shows when this policy last changed. If a change requires your consent, we will ask for it through the consent banner.
      </P>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    content: (
      <P>
        Questions about this policy can be sent to <Mail to={SITE.emails.privacy} /> or by mail to {SITE.legalEntity}, Attn: Privacy,{" "}
        {SITE.legalAddress}.
      </P>
    ),
  },
];

export default function CookiesPage() {
  return (
    <SiteShell>
      <LegalDocument slug="cookies" sections={sections} />
    </SiteShell>
  );
}

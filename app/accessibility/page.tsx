import { SiteShell } from "@/components/site-shell";
import { L, LegalDocument, Mail, P, UL, legalMetadata, type LegalSection } from "@/components/legal/legal-document";
import { SITE } from "@/lib/site";

export const metadata = legalMetadata(
  "accessibility",
  `${SITE.name}'s accessibility commitment, the standard we design to, known limitations and how to request help or give feedback.`
);

const n = SITE.name;

const sections: LegalSection[] = [
  {
    id: "commitment",
    title: "Our commitment",
    content: (
      <P>
        {n}{" "}wants everyone, including people with disabilities, to be able to search for housing, list a property and communicate with other
        members. We treat accessibility as an ongoing part of how we design and build the Platform, not as a one-time project.
      </P>
    ),
  },
  {
    id: "standard",
    title: "The standard we work toward",
    content: (
      <P>
        Our goal is to conform to the Web Content Accessibility Guidelines (WCAG) 2.2 at Level AA. These guidelines explain how to make web content
        more accessible to people with a wide range of disabilities, including visual, auditory, physical, speech, cognitive, language, learning
        and neurological disabilities. We have not yet completed a formal conformance audit, so we do not claim full conformance today.
      </P>
    ),
  },
  {
    id: "measures",
    title: "Measures we take",
    content: (
      <UL
        items={[
          "Semantic HTML with landmarks (header, navigation, main content and footer) and a logical heading structure on each page.",
          "A \"Skip to content\" link as the first focusable element on every page.",
          "Keyboard access to navigation, search, forms, menus and dialogs, with a visible focus indicator on interactive elements.",
          "Labels on form fields, with error messages announced to screen readers and programmatically tied to the field they describe.",
          "Text alternatives for icons and icon-only buttons.",
          "A color system based on design tokens chosen for readable contrast between text and backgrounds, and information that is not conveyed by color alone.",
          "Support for the \"reduce motion\" setting in your operating system: animations are minimized and content appears without movement.",
          "Layouts that adapt to small screens and to browser zoom, and touch targets sized for mobile use.",
          "A list view of search results as an alternative to the map view.",
          "Collapsible content, such as frequently asked questions and the table of contents on legal pages, built with native HTML elements that work with assistive technologies.",
        ]}
      />
    ),
  },
  {
    id: "limitations",
    title: "Known limitations",
    content: (
      <>
        <P>Despite our efforts, some parts of the Platform may not yet be fully accessible:</P>
        <UL
          items={[
            "Interactive maps may be difficult to use with a keyboard or screen reader. The list view provides the same results.",
            "Photos, video and descriptions are provided by hosts. Some photos may not have descriptive text alternatives, and some videos may not have captions.",
            "Some features are provided by third parties, such as sign-in, bot protection and video playback, and their accessibility is partly outside our control.",
            "Charts on our market insights page summarize data visually; the key figures are also shown as text.",
          ]}
        />
        <P>We are working to address these limitations. If one of them prevents you from doing something, please tell us.</P>
      </>
    ),
  },
  {
    id: "assistance",
    title: "Getting help",
    content: (
      <P>
        If you have difficulty using any part of the Platform, contact <Mail to={SITE.emails.support} /> and tell us what you were trying to do. We
        will help you complete the task by another means, such as by email, and we can provide information from the Platform in an alternative
        format on request.
      </P>
    ),
  },
  {
    id: "feedback",
    title: "Feedback",
    content: (
      <>
        <P>
          We welcome feedback on the accessibility of {n}. Email <Mail to={SITE.emails.support} /> with &ldquo;Accessibility&rdquo; in the subject
          line, or use our <L href="/contact">contact form</L>. It helps to include:
        </P>
        <UL
          items={[
            "the page address (URL) where you had the problem;",
            "a description of the problem and what you were trying to do; and",
            "the browser, device and any assistive technology you use, such as a screen reader or magnifier.",
          ]}
        />
        <P>
          We aim to acknowledge accessibility feedback within two business days and to propose a solution or a timeline within ten business days.
        </P>
      </>
    ),
  },
  {
    id: "hosts",
    title: "Accessibility information in listings",
    content: (
      <P>
        Hosts are encouraged to describe accessibility features of their property accurately, such as step-free entry, elevator access and
        accessible bathrooms, and must consider requests for reasonable accommodations as described in our{" "}
        <L href="/nondiscrimination">Fair Housing &amp; Nondiscrimination Policy</L>.
      </P>
    ),
  },
];

export default function AccessibilityPage() {
  return (
    <SiteShell>
      <LegalDocument slug="accessibility" sections={sections} />
    </SiteShell>
  );
}

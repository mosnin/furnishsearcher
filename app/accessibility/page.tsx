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
  "accessibility",
  "Getaway's accessibility goals, known limitations and how to report a barrier.",
);

const sections: LegalSection[] = [
  {
    id: "standard",
    title: "Our conformance goal",
    content: (
      <P>
        We aim to conform to the Web Content Accessibility Guidelines (WCAG) 2.1 Level AA. These guidelines explain how to
        make web content more accessible to people with disabilities, including visual, auditory, motor and cognitive
        impairments.
      </P>
    ),
  },
  {
    id: "features",
    title: "What we design for",
    content: (
      <>
        <P>We design and build Getaway with these practices in mind:</P>
        <UL
          items={[
            "semantic HTML structure with a logical heading hierarchy;",
            "text and controls with sufficient color contrast;",
            "descriptive alternative text for informative images, and decorative images hidden from assistive technology;",
            "keyboard access to interactive elements, with a visible focus indicator;",
            "labelled form fields, with errors described in text;",
            "accessible names and roles for interactive components;",
            "no content that flashes more than three times per second; and",
            "reduced motion when your device asks for it.",
          ]}
        />
      </>
    ),
  },
  {
    id: "limitations",
    title: "Known limitations",
    content: (
      <>
        <P>Some areas of the platform may not yet fully conform to WCAG 2.1 AA:</P>
        <UL
          items={[
            <Term key="map" label="Interactive map view.">
              The map has limited screen reader support. Use the list of results, which shows the same rentals.
            </Term>,
            <Term key="gallery" label="Photo gallery.">
              The listing photo gallery may not announce photo changes in every screen reader and browser. Each photo can
              also be reached individually with the keyboard.
            </Term>,
          ]}
        />
      </>
    ),
  },
  {
    id: "report",
    title: "Report an accessibility issue",
    content: (
      <>
        <P>
          We welcome feedback on the accessibility of Getaway. If you experience a barrier or have a suggestion, contact <Mail />.
        </P>
        <P>
          When reporting an issue, please include the address of the page, a description of the barrier you encountered,
          and the browser and assistive technology you were using.
        </P>
      </>
    ),
  },
  {
    id: "complaints",
    title: "Formal complaints",
    content: (
      <P>
        If you are not satisfied with our response to your accessibility inquiry, you may contact the relevant enforcement
        authority in your jurisdiction. In the United States, accessibility complaints related to websites may be filed with
        the U.S. Department of Justice under Title III of the Americans with Disabilities Act (ADA).
      </P>
    ),
  },
  {
    id: "related",
    title: "Related policies",
    content: (
      <P>
        See also the <DocLink slug="privacy" /> and the <DocLink slug="terms" />.
      </P>
    ),
  },
];

export default function AccessibilityPage() {
  return (
    <LegalDocument
      slug="accessibility"
      lead={
        <p>
          Getaway is committed to making its marketplace usable by people with disabilities. We keep improving the experience
          for everyone and apply the relevant accessibility standards.
        </p>
      }
      sections={sections}
    />
  );
}

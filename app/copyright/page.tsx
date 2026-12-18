import { SiteShell } from "@/components/site-shell";
import { L, LegalDocument, Mail, Notice, P, UL, legalMetadata, type LegalSection } from "@/components/legal/legal-document";
import { SITE } from "@/lib/site";

export const metadata = legalMetadata(
  "copyright",
  `How to report copyright infringement on ${SITE.name} under the DMCA, submit a counter-notice, and how we handle repeat infringers.`
);

const n = SITE.name;

const sections: LegalSection[] = [
  {
    id: "policy",
    title: "Our policy",
    content: (
      <P>
        {n}{" "}respects the intellectual property rights of others and expects members to do the same. In accordance with the Digital Millennium
        Copyright Act, 17 U.S.C. &sect; 512 (the &ldquo;DMCA&rdquo;), we respond to notices of alleged copyright infringement concerning content
        hosted on the Platform, such as listing photos, video, descriptions, profile content and reviews. This policy is part of our{" "}
        <L href="/terms">Terms of Service</L>.
      </P>
    ),
  },
  {
    id: "agent",
    title: "Designated agent",
    content: (
      <>
        <P>Send notices of claimed infringement and counter-notices to our designated copyright agent:</P>
        <Notice>
          <p>Copyright Agent</p>
          <p>{SITE.legalEntity}</p>
          <p>{SITE.legalAddress}</p>
          <p>
            Email: <Mail to={SITE.emails.copyright} />
          </p>
        </Notice>
        <P>This contact is only for copyright matters. Other inquiries sent to this address will not receive a response.</P>
      </>
    ),
  },
  {
    id: "notice",
    title: "Notice of claimed infringement",
    content: (
      <>
        <P>
          If you believe content on the Platform infringes your copyright, send our designated agent a written notice that includes all of the
          following, as required by 17 U.S.C. &sect; 512(c)(3):
        </P>
        <UL
          ordered
          items={[
            "a physical or electronic signature of a person authorized to act on behalf of the owner of the exclusive right that is allegedly infringed;",
            "identification of the copyrighted work claimed to have been infringed or, if multiple works are covered by a single notice, a representative list of those works;",
            "identification of the material that is claimed to be infringing and that is to be removed or disabled, with information reasonably sufficient for us to locate it, such as the URL of the listing or profile and a description of the specific photo, video or text;",
            "information reasonably sufficient for us to contact you, such as your name, mailing address, telephone number and email address;",
            "a statement that you have a good faith belief that use of the material in the manner complained of is not authorized by the copyright owner, its agent or the law; and",
            "a statement that the information in the notice is accurate and, under penalty of perjury, that you are authorized to act on behalf of the owner of the exclusive right that is allegedly infringed.",
          ]}
        />
        <P>
          Notices that do not substantially comply with these requirements may not be acted on. When we receive a valid notice, we will remove or
          disable access to the material and make a reasonable effort to notify the member who posted it, including by providing a copy of the
          notice.
        </P>
      </>
    ),
  },
  {
    id: "counter-notice",
    title: "Counter-notice",
    content: (
      <>
        <P>
          If your content was removed and you believe it was removed by mistake or misidentification, you may send our designated agent a
          counter-notice that includes all of the following, as required by 17 U.S.C. &sect; 512(g)(3):
        </P>
        <UL
          ordered
          items={[
            "your physical or electronic signature;",
            "identification of the material that was removed or to which access was disabled, and the location where it appeared before it was removed or disabled;",
            "a statement under penalty of perjury that you have a good faith belief that the material was removed or disabled as a result of mistake or misidentification of the material to be removed or disabled; and",
            "your name, address and telephone number, and a statement that you consent to the jurisdiction of the federal district court for the judicial district in which your address is located (or, if your address is outside the United States, any judicial district in which " +
              SITE.legalEntity +
              " may be found), and that you will accept service of process from the person who provided the original notice or that person's agent.",
          ]}
        />
        <P>
          When we receive a valid counter-notice, we will send a copy to the person who submitted the original notice. We will restore the
          material in not less than 10 and not more than 14 business days after receiving the counter-notice, unless our designated agent first
          receives notice that the original complainant has filed an action seeking a court order to restrain the member from engaging in
          infringing activity relating to the material.
        </P>
      </>
    ),
  },
  {
    id: "repeat",
    title: "Repeat infringers",
    content: (
      <P>
        We terminate, in appropriate circumstances, the accounts of members who are repeat infringers. We may also limit access to the Platform or
        terminate the accounts of members who infringe the intellectual property rights of others, whether or not there is repeat infringement,
        at our discretion.
      </P>
    ),
  },
  {
    id: "misrepresentation",
    title: "Misrepresentation",
    content: (
      <P>
        Under 17 U.S.C. &sect; 512(f), any person who knowingly materially misrepresents that material is infringing, or that material was removed
        or disabled by mistake or misidentification, may be liable for damages, including costs and attorneys&rsquo; fees, incurred by the alleged
        infringer, the copyright owner or its licensee, or by us. Before submitting a notice, consider whether the use may be authorized or
        protected by fair use.
      </P>
    ),
  },
  {
    id: "other-ip",
    title: "Trademarks and other rights",
    content: (
      <P>
        To report a trademark, privacy or other non-copyright concern about content on the Platform, contact <Mail to={SITE.emails.legal} /> with
        the location of the content and a description of the right you believe is being violated.
      </P>
    ),
  },
];

export default function CopyrightPage() {
  return (
    <SiteShell>
      <LegalDocument slug="copyright" sections={sections} />
    </SiteShell>
  );
}

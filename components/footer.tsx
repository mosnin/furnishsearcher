import Link from "next/link";
import { Brand, GetawayMark } from "@/components/brand";
import { footerLegalLinks } from "@/lib/legal";

const groups = [
  {
    title: "Company",
    links: [
      ["Join the waitlist", "/waitlist?from=footer"],
      ["About", "/about"],
      ["Blog", "/blog"],
      ["Contact", "/contact"],
      ["Careers", "/careers"],
    ],
  },
  {
    title: "Travelers",
    links: [
      ["Locations", "/cities"],
      ["Resources", "/resources"],
      ["Legal", "/legal"],
      ["Your account", "/account"],
    ],
  },
  {
    title: "Property owners",
    links: [
      ["List your property", "/list-your-property"],
      ["Plans and pricing", "/pricing"],
      ["Get started", "/onboarding"],
      ["Your dashboard", "/dashboard"],
    ],
  },
  {
    title: "More",
    links: [
      ["Market insights", "/market-insights"],
      ["Affiliates", "/affiliates"],
      ["Accessibility", "/accessibility"],
      ["Success stories", "/success-stories"],
    ],
  },
] as const;

export default function Footer() {
  return (
    <footer className="w-footer">
      <div className="w-footer-social">
        <Brand size={28} />
        <Link href="/search">Monthly rentals</Link>
        <Link href="/guides/travel-nurse">Travel nurses</Link>
        <Link href="/guides/corporate-housing">Corporate housing</Link>
      </div>
      <div className="w-footer-main">
        <Link href="/" aria-label="Getaway home" className="w-footer-mark">
          <GetawayMark size={36} />
        </Link>
        {groups.map((group) => (
          <div key={group.title}>
            <h2>{group.title}</h2>
            {group.links.map(([label, href]) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
          </div>
        ))}
      </div>
      <div className="w-footer-bottom">
        <span>Room for your next chapter.</span>
        <span>© {new Date().getUTCFullYear()} Getaway</span>
        <nav className="w-footer-legal" aria-label="Legal">
          {footerLegalLinks().map((link) => (
            <Link key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}

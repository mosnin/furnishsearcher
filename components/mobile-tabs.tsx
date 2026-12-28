"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthState, useCurrentAccount } from "@/components/auth/use-account";
import {
  Buildings, CalendarBlank, ChatCircle, Heart, House, Lifebuoy, MagnifyingGlass, UserCircle,
} from "@phosphor-icons/react";

const explore = { label: "Explore", href: "/", icon: MagnifyingGlass };
const inbox = { label: "Inbox", href: "/dashboard/messages", icon: ChatCircle };
const account = { label: "Account", href: "/account", icon: UserCircle };
const traveler = [explore,
  { label: "Saved", href: "/account/saved", icon: Heart },
  { label: "Stays", href: "/account/stays", icon: CalendarBlank },
  inbox, account,
];
const owner = [explore,
  { label: "Listings", href: "/dashboard/landlord/listings", icon: Buildings },
  { label: "Stays", href: "/dashboard/inquiries", icon: CalendarBlank },
  inbox, account,
];
const staff = [
  { label: "Home", href: "/dashboard/admin", icon: House },
  { label: "Listings", href: "/dashboard/admin/listings", icon: Buildings },
  { label: "Bookings", href: "/dashboard/admin/bookings", icon: CalendarBlank },
  { label: "Support", href: "/dashboard/admin/support", icon: Lifebuoy },
  account,
];

export default function MobileTabs() {
  const path = usePathname();
  const { isLoaded, isSignedIn } = useAuthState();
  const current = useCurrentAccount();
  const role = current?.role;
  const tabs = role === "admin" ? staff : role === "landlord" ? owner : traveler;
  // Keep booking, editing and full-screen account flows clear of fixed controls.
  const visible = path === "/" || path === "/search" || path === "/list-your-property" ||
    path === "/account" || path === "/account/stays" || path === "/account/saved" ||
    /^\/dashboard\/(tenant|landlord|admin|inquiries|messages|notifications|landlord\/listings|admin\/(bookings|support|listings))$/.test(path);
  if (!visible) return null;
  let selected = tabs.findIndex((tab) => tab.href === path);
  if (selected < 0) selected = path.startsWith("/dashboard") ? 4 : 0;
  return (
    <nav className="getaway-tabs" aria-label="Quick navigation" data-path={path}>
      <span className="getaway-tab-lens" aria-hidden="true" style={{ transform: "translateX(" + selected * 100 + "%)" }} />
      {tabs.map(({ href, label, icon: Icon }, i) => {
        const needsLogin = i !== 0 && !isSignedIn;
        const destination = needsLogin
          ? i === 4 ? "/sign-in" : "/sign-in?redirect=" + encodeURIComponent(href)
          : href;
        const name = i === 4 && !isSignedIn ? "Log in" : label;
        return (
          <Link key={label} aria-label={name} title={name} prefetch={false} href={destination}
            aria-current={selected === i ? "page" : undefined}
            onClick={(event) => {
              if (!isLoaded && i !== 0) event.preventDefault();
              if (path === href) {
                event.preventDefault();
                window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
              }
            }}>
            <Icon size={24} weight={i === selected ? "fill" : "regular"} aria-hidden />
          </Link>
        );
      })}
    </nav>
  );
}

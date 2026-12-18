"use client";
import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui-system/primitives";
import { formatPrice } from "@/lib/utils";
import {
  Barbell,
  Car,
  CheckCircle,
  CookingPot,
  Desk,
  Door,
  Elevator,
  Fan,
  Fire,
  ForkKnife,
  Lightning,
  PawPrint,
  ShieldCheck,
  Snowflake,
  Sun,
  SwimmingPool,
  Television,
  Toilet,
  WashingMachine,
  Wheelchair,
  WifiHigh,
  type Icon,
} from "@phosphor-icons/react";

/**
 * Phosphor icon for an amenity label. Owners can type their own labels
 * ("Washer", "Workspace"), so this matches whole keywords rather than exact
 * names. Order matters: the more specific word wins ("Dishwasher" before
 * "washer"), and every keyword is bounded so "Dedicated" never reads as "cat"
 * or "Carpet" as "pet".
 */
const AMENITY_ICONS: [RegExp, Icon][] = [
  [/\bwi-?fi\b|\binternet\b/i, WifiHigh],
  [/\bparking\b|\bgarage\b/i, Car],
  [/\bdishwashers?\b/i, ForkKnife],
  [/\bwashers?\b|\bdryers?\b|\blaundry\b/i, WashingMachine],
  [/\bair ?condition(ing|ed|er)?\b|\ba\/c\b/i, Snowflake],
  [/\bheat(ing|er)?\b|\bfireplace\b/i, Fire],
  [/\bkitchen(ette)?\b|\bcook(ing|ware)?\b/i, CookingPot],
  [/\bgym\b|\bfitness\b/i, Barbell],
  [/\bpools?\b/i, SwimmingPool],
  [/\bworkspace\b|\bdesk\b|\boffice\b/i, Desk],
  [/\bpets?\b|\bdogs?\b|\bcats?\b/i, PawPrint],
  [/\btv\b|\btelevision\b|\bstreaming\b/i, Television],
  [/\bbalcony\b|\bpatio\b|\bterrace\b|\byard\b/i, Sun],
  [/\butilities\b/i, Lightning],
  [/\belevator\b|\blift\b/i, Elevator],
  [/\bdoorman\b|\bconcierge\b|\bsecurity\b/i, ShieldCheck],
  [/\baccessible bathroom\b|\bgrab bars?\b/i, Toilet],
  [/\bwheelchair\b|\baccessible\b/i, Wheelchair],
  [/\bstep-?free\b|\bentry\b|\bentrance\b/i, Door],
  [/\b(ceiling )?fans?\b/i, Fan],
];
export function amenityIcon(name: string): Icon {
  return (
    AMENITY_ICONS.find(([pattern]) => pattern.test(name))?.[1] ?? CheckCircle
  );
}

/** Acronyms and brand spellings kept as written when a label is sentence-cased. */
const KEEP_CASE = /^(?:[A-Z0-9]+|WiFi)$/;

/**
 * Display label for an amenity in Globe's sentence case. The search catalogue
 * stores Title Case values ("Pet Friendly", "Utilities Included"); they are shown
 * as "Pet friendly" and "Utilities included". Acronyms ("TV", "WiFi") keep their
 * case, and a label an owner typed in lower case is left as written.
 */
export function amenityLabel(name: string): string {
  let first = true;
  return name.replace(/[A-Za-z0-9][A-Za-z0-9]*/g, (word) => {
    const keep = first || KEEP_CASE.test(word);
    first = false;
    return keep ? word : word.charAt(0).toLowerCase() + word.slice(1);
  });
}

export function PropertySectionNav({
  price,
  showRooms,
}: {
  price: number;
  showRooms: boolean;
}) {
  const [active, setActive] = useState("photos");
  const [visible, setVisible] = useState(false);
  const links = [
    ["photos", "Photos"],
    ["about", "About"],
    ...(showRooms ? [["sleep", "Sleep"]] : []),
    ["amenities", "Amenities"],
    ["reviews", "Reviews"],
    ["location", "Location"],
    ["rules", "Rules"],
  ];
  useEffect(() => {
    const update = () => {
      const gallery = document.getElementById("photos");
      setVisible(!!gallery && gallery.getBoundingClientRect().bottom < 120);
      const sections = links
        .map(([key]) => document.getElementById(key))
        .filter(Boolean) as HTMLElement[];
      const current = sections
        .filter((section) => section.getBoundingClientRect().top <= 160)
        .at(-1);
      if (current) setActive(current.id);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [showRooms]);
  return (
    <nav
      className="w-property-section-nav"
      data-visible={visible}
      aria-label="Property sections"
    >
      <div className="w-property-section-links">
        {links.map(([key, label]) => (
          <a
            href={`#${key}`}
            key={key}
            aria-current={active === key ? "location" : undefined}
          >
            {label}
          </a>
        ))}
      </div>
      <div className="w-property-nav-request">
        <span>
          <strong>{formatPrice(price)}</strong>
          <small>per month</small>
        </span>
        <a href="#stay-request">Request stay</a>
      </div>
    </nav>
  );
}

export function PropertyDescription({ description }: { description: string }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const long = description.length > 320;
  return (
    <>
      <p className="w-property-description">
        {long ? `${description.slice(0, 320).trim()}…` : description}
      </p>
      {long && (
        <button
          ref={trigger}
          className="w-property-pill"
          onClick={() => setOpen(true)}
        >
          Read more
        </button>
      )}
      <Modal
        title="About the property"
        open={open}
        onOpenChange={setOpen}
        className="w-property-text-dialog"
        finalFocus={trigger}
      >
        <p className="w-property-description">{description}</p>
      </Modal>
    </>
  );
}

export function PropertyAmenities({
  amenities,
  renderIcon,
}: {
  amenities: string[];
  renderIcon: (name: string) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false),
    trigger = useRef<HTMLButtonElement | null>(null);
  const list = (items: string[]) => (
    <div className="w-property-amenities">
      {items.map((name) => (
        <div key={name}>
          {renderIcon(name)}
          <span>{amenityLabel(name)}</span>
        </div>
      ))}
    </div>
  );
  return (
    <>
      {list(amenities.slice(0, 8))}
      {amenities.length > 8 && (
        <button
          ref={trigger}
          className="w-property-pill"
          onClick={() => setOpen(true)}
        >
          Show all {amenities.length} amenities
        </button>
      )}
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Amenities"
        className="w-property-text-dialog"
        finalFocus={trigger}
      >
        {list(amenities)}
      </Modal>
    </>
  );
}

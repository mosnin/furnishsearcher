import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/site-shell";
import { SITE, absoluteUrl } from "@/lib/site";
import { stateName } from "@/lib/taxonomy";
import type { ListingDetail } from "@/components/listing/types";
import { loadListing } from "./data";
import ListingClient from "./listing-client";

type Props = { params: Promise<{ id: string }> };

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const res = await loadListing(id);
  if (res.status !== "ok") {
    return {
      title: "Furnished rental",
      description: `Furnished monthly rental on ${SITE.name}.`,
      robots: res.status === "missing" ? { index: false } : undefined,
    };
  }
  const l = res.listing;
  const title = `${l.title} · ${l.city}, ${l.state}`;
  const description = clip(
    `${l.propertyType} in ${l.city}, ${stateName(l.state) || l.state}. ${l.bedrooms === 0 ? "Studio" : `${l.bedrooms} bed`}, ${l.bathrooms} bath, $${l.price.toLocaleString("en-US")}/month. ${l.description}`,
    160
  );
  const image = l.photos[0];
  return {
    title,
    description,
    alternates: { canonical: `/listings/${l._id}` },
    robots: l.status === "active" ? undefined : { index: false, follow: false },
    openGraph: {
      type: "website",
      title,
      description,
      url: absoluteUrl(`/listings/${l._id}`),
      siteName: SITE.name,
      images: image ? [{ url: image, alt: l.title }] : undefined,
    },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images: image ? [image] : undefined },
  };
}

function jsonLd(l: ListingDetail) {
  const typeMap: Record<string, string> = { Apartment: "Apartment", House: "House", Condo: "Apartment", Studio: "Apartment", Townhouse: "House", Room: "Room" };
  const accommodation: Record<string, unknown> = {
    "@type": typeMap[l.propertyType] ?? "Accommodation",
    name: l.title,
    description: clip(l.description, 500),
    image: l.photos.slice(0, 5),
    url: absoluteUrl(`/listings/${l._id}`),
    address: { "@type": "PostalAddress", addressLocality: l.city, addressRegion: l.state, addressCountry: "US" },
    numberOfRooms: l.bedrooms,
    numberOfBathroomsTotal: l.bathrooms,
    petsAllowed: l.petFriendly,
    amenityFeature: l.amenities.slice(0, 20).map((a) => ({ "@type": "LocationFeatureSpecification", name: a, value: true })),
  };
  if (l.maxGuests) accommodation.occupancy = { "@type": "QuantitativeValue", maxValue: l.maxGuests };
  const doc: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Offer",
    url: absoluteUrl(`/listings/${l._id}`),
    price: l.price,
    priceCurrency: "USD",
    priceSpecification: { "@type": "UnitPriceSpecification", price: l.price, priceCurrency: "USD", unitCode: "MON" },
    availabilityStarts: new Date(l.availableFrom).toISOString().slice(0, 10),
    seller: { "@type": "Organization", name: SITE.name, url: SITE.url },
    itemOffered: accommodation,
  };
  if (l.ratingCount > 0 && l.ratingAvg) {
    accommodation.aggregateRating = { "@type": "AggregateRating", ratingValue: l.ratingAvg, reviewCount: l.ratingCount, bestRating: 5, worstRating: 1 };
  }
  // Escape "<" so listing text can never close the script tag.
  return JSON.stringify(doc).replace(/</g, "\\u003c");
}

export default async function ListingPage({ params }: Props) {
  const { id } = await params;
  const res = await loadListing(id);
  if (res.status === "missing") notFound();
  const initial = res.status === "ok" ? res.listing : undefined;
  // Bottom padding below lg keeps the fixed mobile booking bar from covering the footer.
  return (
    <div className="pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:pb-0">
    <SiteShell>
      {initial && initial.status === "active" && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(initial) }} />}
      <ListingClient id={id} initial={initial} />
    </SiteShell>
    </div>
  );
}

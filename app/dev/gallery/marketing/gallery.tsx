"use client";

import type { ReactNode } from "react";
import { CookieConsent } from "@/components/cookie-consent";
import { InboundForm } from "@/components/marketing/inbound-form";
import { CONTACT_FIELDS } from "@/components/marketing/form-configs";
import { NewsletterForm } from "@/components/marketing/newsletter-form";
import { WaitlistForm, WaitlistSuccess } from "@/components/marketing/waitlist-form";
import { MarketInsightsSkeleton, MarketInsightsView, type MarketData } from "@/components/marketing/market-insights";

export type MarketingClientSection = "waitlist" | "forms" | "insights" | "consent";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const MARKET: MarketData = {
  stats: { totalListings: 214, totalLandlords: 97, avgPrice: 2480, cities: 18, approximate: false },
  prices: [
    { city: "San Francisco", state: "CA", avgPrice: 4150, count: 12 },
    { city: "Boston", state: "MA", avgPrice: 3720, count: 14 },
    { city: "New York", state: "NY", avgPrice: 3650, count: 21 },
    { city: "Seattle", state: "WA", avgPrice: 3100, count: 16 },
    { city: "San Diego", state: "CA", avgPrice: 2980, count: 19 },
    { city: "Denver", state: "CO", avgPrice: 2450, count: 13 },
    { city: "Austin", state: "TX", avgPrice: 2310, count: 15 },
    { city: "Nashville", state: "TN", avgPrice: 2200, count: 11 },
    { city: "Atlanta", state: "GA", avgPrice: 2050, count: 17 },
    { city: "Phoenix", state: "AZ", avgPrice: 1890, count: 22 },
    { city: "Houston", state: "TX", avgPrice: 1760, count: 18 },
    { city: "Saint Louis", state: "MO", avgPrice: 1540, count: 9 },
  ],
  types: [
    { type: "Apartment", count: 118 },
    { type: "House", count: 41 },
    { type: "Condo", count: 27 },
    { type: "Studio", count: 15 },
    { type: "Townhouse", count: 9 },
    { type: "Cabin", count: 4 },
  ],
  amenities: [
    { amenity: "WiFi", count: 201 },
    { amenity: "Kitchen", count: 196 },
    { amenity: "Washer/Dryer", count: 152 },
    { amenity: "Air conditioning", count: 140 },
    { amenity: "Dedicated workspace", count: 88 },
    { amenity: "Parking", count: 85 },
  ],
};

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-muted-foreground">{title}</h3>
      {children}
    </div>
  );
}

/** Interactive marketing components with injected submit handlers (no backend calls). */
export function MarketingClientGallery({ only }: { only?: MarketingClientSection }) {
  const show = (s: MarketingClientSection) => !only || only === s;
  return (
    <div className="space-y-16">
      {show("waitlist") ? (
        <section className="space-y-6">
          <h2 className="text-xl font-semibold text-foreground">Waitlist</h2>
          <div className="grid gap-8 lg:grid-cols-2">
            <Block title="Form (submit resolves after 800ms)">
              <WaitlistForm refParam="a1b2c3d4e5" sourceParam="gallery" join={async () => (await wait(800), { position: 128, total: 128 })} />
            </Block>
            <Block title="Success">
              <WaitlistSuccess autoFocus={false} role="guest" result={{ position: 128, total: 128, refCode: "a1b2c3d4e5" }} />
            </Block>
            <Block title="Form (rate limited on submit)">
              <WaitlistForm
                defaultRole="host"
                join={async () => {
                  await wait(500);
                  throw new Error("[CONVEX A(waitlist:join)] Uncaught Error: Too many requests. Please slow down and try again shortly.");
                }}
              />
            </Block>
            <Block title="Success (already joined, host)">
              <WaitlistSuccess autoFocus={false} role="host" result={{ position: 37, total: 412, refCode: "f0e1d2c3b4" }} />
            </Block>
          </div>
        </section>
      ) : null}

      {show("forms") ? (
        <section className="space-y-6">
          <h2 className="text-xl font-semibold text-foreground">Intake forms</h2>
          <div className="grid gap-8 lg:grid-cols-2">
            <Block title="Contact form">
              <InboundForm
                kind="contact"
                fields={CONTACT_FIELDS}
                submitLabel="Send message"
                successTitle="Message sent"
                successBody="Thanks for reaching out. We'll reply by email."
                submit={async () => wait(700)}
              />
            </Block>
            <Block title="Contact form, success state">
              <InboundForm
                kind="contact"
                fields={CONTACT_FIELDS}
                successTitle="Message sent"
                successBody="Thanks for reaching out. We'll reply by email."
                submit={async () => undefined}
                initialSubmitted
              />
            </Block>
            <Block title="Newsletter">
              <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
                <NewsletterForm source="gallery" submit={async () => wait(600)} />
              </div>
            </Block>
            <Block title="Newsletter on primary, subscribed">
              <div className="rounded-xl bg-primary p-6">
                <NewsletterForm source="gallery" tone="dark" submit={async () => undefined} initialSubmitted />
              </div>
            </Block>
          </div>
        </section>
      ) : null}

      {show("insights") ? (
        <section className="space-y-6">
          <h2 className="text-xl font-semibold text-foreground">Market insights</h2>
          <Block title="Loaded">
            <MarketInsightsView data={MARKET} />
          </Block>
          <Block title="Loading">
            <MarketInsightsSkeleton />
          </Block>
          <Block title="Empty">
            <MarketInsightsView data={{ ...MARKET, prices: [], types: [], amenities: [], stats: { ...MARKET.stats, totalListings: 0, totalLandlords: 0, cities: 0, avgPrice: 0 } }} />
          </Block>
        </section>
      ) : null}

      {show("consent") ? (
        <section className="space-y-6">
          <h2 className="text-xl font-semibold text-foreground">Cookie consent banner</h2>
          <CookieConsent forceOpen />
        </section>
      ) : null}
    </div>
  );
}

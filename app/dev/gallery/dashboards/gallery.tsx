"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ShellFrame } from "@/components/dashboard/dashboard-shell";
import { SidebarPanel } from "@/components/dashboard/sidebar";
import { MobileNav } from "@/components/dashboard/mobile-nav";
import { mobilePrimary, navSections } from "@/components/dashboard/nav";
import { RoleSwitchButton } from "@/components/dashboard/role-switcher";
import { FinishingSetup, OnboardingBanner, DashboardPageSkeleton } from "@/components/dashboard/states";
import { HostOverviewView, type HostOverviewData } from "@/components/dashboard/host-overview";
import { GuestOverviewView, SavedSearchesView, SavedView, type GuestOverviewData, type SavedSearchRow } from "@/components/dashboard/guest-views";
import { HostListingsView, type HostListing, type ListingActions } from "@/components/dashboard/host-listings";
import { AnalyticsView, type HostStats, type PerfRow, type Range } from "@/components/dashboard/analytics-view";
import { RequestsFilters, RequestsList, type HousingRequestRow } from "@/components/dashboard/requests-view";
import { AvailabilityView } from "@/components/dashboard/availability-view";
import { ProfileView, type ProfileUser } from "@/components/dashboard/profile-view";
import { AccountCard, NotificationsCard, QuickRepliesManager, RoleCard, type QuickReply } from "@/components/dashboard/settings-view";
import { BasicsStep, HostDone, RoleStep, type OnboardingBasics, type OnboardRole } from "@/components/dashboard/onboarding-flow";
import { HousingRequestFormView, HousingRequestSuccess } from "@/components/dashboard/housing-request-form";
import { ReferralView } from "@/components/dashboard/referral-panel";
import { ListingForm } from "@/components/listing-form/listing-form";
import { ModerationBanner } from "@/components/listing-form/edit-listing-page";
import { emptyListingValues, type ListingFormValues, type StepId } from "@/components/listing-form/schema";
import { TagPicker } from "@/components/tag-picker";
import { PhotoUpload, type PhotoItem, type Uploader } from "@/components/photo-upload";
import { VideoUploadView, type VideoRow } from "@/components/video-upload";
import type { BookingRowData } from "@/components/dashboard/booking-row";
import { PageContainer } from "@/components/dashboard/ui";

import { SECTIONS, type GallerySection } from "./sections";

const DAY = 86_400_000;
const HOUR = 3_600_000;
const utcDay = (offset: number) => {
  const n = new Date();
  return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) + offset * DAY;
};
const isoDay = (offset: number) => new Date(utcDay(offset)).toISOString().slice(0, 10);

// Remote fixture photos are not reachable in the sandbox; empty src renders the placeholder.
const NO_PHOTO = "";

const fakeUploader: Uploader = async (file, onProgress) => {
  for (let i = 1; i <= 5; i++) {
    await new Promise((r) => setTimeout(r, 120));
    onProgress(i / 5);
  }
  return { value: `fake_${file.name}_${Math.random().toString(36).slice(2)}`, url: URL.createObjectURL(file) };
};

const listings: HostListing[] = [
  { _id: "l1", title: "Sunny 1BR near Rose Medical Center", city: "Denver", state: "CO", price: 2400, bedrooms: 1, bathrooms: 1, photos: [NO_PHOTO], status: "active", approvedAt: 1, createdAt: utcDay(-90), featuredUntil: utcDay(10) },
  { _id: "l2", title: "Quiet mountain cabin with hot tub and fast Wi-Fi for remote work", city: "Evergreen", state: "CO", price: 3100, bedrooms: 2, bathrooms: 1.5, photos: [NO_PHOTO], status: "pending", createdAt: utcDay(-2) },
  { _id: "l3", title: "Downtown studio, walk to the convention center", city: "Austin", state: "TX", price: 1850, bedrooms: 0, bathrooms: 1, photos: [NO_PHOTO], status: "rejected", rejectionReason: "Photos show a different unit than the address. Please upload photos of this home.", createdAt: utcDay(-20) },
  { _id: "l4", title: "Family townhouse with garage", city: "Plano", state: "TX", price: 2900, bedrooms: 3, bathrooms: 2.5, photos: [NO_PHOTO], status: "inactive", approvedAt: 1, createdAt: utcDay(-200) },
];

const bookingRows: BookingRowData[] = [
  { _id: "b1", status: "confirmed", checkIn: utcDay(6), checkOut: utcDay(97), listingTitle: listings[0].title, otherName: "Jordan" },
  { _id: "b2", status: "active", checkIn: utcDay(-30), checkOut: utcDay(60), listingTitle: listings[3].title, otherName: "Sam" },
];
const pendingRows: BookingRowData[] = [
  { _id: "b3", status: "requested", checkIn: utcDay(21), checkOut: utcDay(112), listingTitle: listings[0].title, otherName: "Priya" },
  { _id: "b4", status: "offered", checkIn: utcDay(40), checkOut: utcDay(130), listingTitle: listings[1].title, otherName: "Alex" },
];

const hostData: HostOverviewData = {
  name: "Dana",
  pendingReservations: 2,
  openRequests: { count: 10, more: true },
  unreadMessages: 3,
  listings,
  upcoming: bookingRows,
  pending: pendingRows,
  stats: { views: 1284, inquiriesInRange: 17, saves: 42, activeListings: 1 },
};

const searches: SavedSearchRow[] = [
  {
    _id: "s1",
    name: "Denver near hospitals",
    emailAlerts: true,
    createdAt: utcDay(-10),
    intent: { raw: "1br near hospital in denver under 2500 pets ok", text: "", city: "Denver", state: "CO", tags: ["setting:medical-district"], maxPrice: 2500, bedrooms: 1, petFriendly: true },
  },
  {
    _id: "s2",
    name: "Winter cabin, Arizona",
    emailAlerts: false,
    createdAt: utcDay(-3),
    intent: { raw: "rustic winter cabin in arizona", text: "", state: "AZ", propertyType: "Cabin", tags: ["style:rustic", "season:winter"] },
  },
];

const savedListing = (id: string, title: string, city: string, state: string, price: number) => ({
  _id: id,
  title,
  city,
  state,
  price,
  bedrooms: 1,
  bathrooms: 1,
  propertyType: "Apartment",
  photos: [] as string[],
  tags: ["audience:travel-nurse"],
  ratingCount: 0,
});

const guestData: GuestOverviewData = {
  name: "Jordan",
  nextTrip: { ...bookingRows[0], hostName: "Dana", city: "Denver", state: "CO" },
  pending: pendingRows,
  saved: [
    { _id: "sv1", listingId: "x1", savedAt: utcDay(-1), available: true, listing: savedListing("x1", "Garden-level 1BR in Capitol Hill", "Denver", "CO", 2100) },
    { _id: "sv2", listingId: "x2", savedAt: utcDay(-4), available: true, listing: savedListing("x2", "Bright loft by the river", "Austin", "TX", 2650) },
    { _id: "sv3", listingId: "x3", savedAt: utcDay(-9), available: false, listing: null },
  ],
  searches,
  requests: [
    { _id: "h1", city: "Denver", state: "CO", moveInDate: utcDay(30), duration: 3, maxBudget: 2500, bedrooms: 1, status: "open", createdAt: utcDay(-5) },
    { _id: "h2", city: "Phoenix", state: "AZ", moveInDate: utcDay(-60), duration: 2, maxBudget: 2000, bedrooms: 1, status: "fulfilled", createdAt: utcDay(-90) },
  ],
};

const stats: HostStats = {
  days: 30,
  totalListings: 4,
  activeListings: 1,
  views: 1284,
  inquiries: 46,
  inquiriesInRange: 17,
  saves: 42,
  bookings: { requested: 2, offered: 1, confirmed: 3, active: 1, completed: 4, declined: 2, expired: 1 },
  viewsByDay: Array.from({ length: 30 }, (_, i) => ({ day: isoDay(i - 29), views: [22, 31, 45, 38, 52, 61, 40][i % 7] + (i % 5) * 3 })),
  approximate: false,
};
const perf: PerfRow[] = listings.map((l, i) => ({
  _id: l._id,
  title: l.title,
  status: l.status,
  price: l.price,
  views: [812, 301, 98, 73][i],
  inquiries: [30, 9, 4, 3][i],
  inquiriesInRange: [11, 5, 1, 0][i],
  saves: [25, 12, 3, 2][i],
  bookings: i === 0 ? { confirmed: 2, completed: 3 } : i === 3 ? { completed: 1, active: 1 } : {},
}));

const requests: HousingRequestRow[] = [
  { _id: "r1", city: "Denver", state: "CO", moveInDate: utcDay(28), duration: 3, maxBudget: 2500, bedrooms: 1, petFriendly: true, description: "ICU travel nurse starting a 13-week contract at Rose Medical. Quiet, non-smoker, small dog.", createdAt: Date.now() - 5 * HOUR, requester: { firstName: "Jordan" } },
  { _id: "r2", city: "Aurora", state: "CO", moveInDate: utcDay(45), duration: 6, maxBudget: 3200, bedrooms: 2, petFriendly: false, description: "Relocating family of three while our house closes.", createdAt: Date.now() - 2 * DAY, requester: { firstName: "Maya" } },
];

const profileUser: ProfileUser = {
  _id: "u1",
  name: "Dana Whitfield",
  role: "landlord",
  firstName: "Dana",
  lastName: "Whitfield",
  occupation: "Property manager",
  city: "Denver",
  state: "CO",
  bio: "I host two furnished homes in Denver, mostly for travel nurses and relocating families.",
  phone: "+1 303 555 0100",
  phoneVerified: false,
  identityVerified: true,
  languages: ["English", "Spanish"],
};

const filledForm: ListingFormValues = {
  ...emptyListingValues(),
  title: "Sunny 1BR near Rose Medical Center",
  propertyType: "Apartment",
  description:
    "Bright one-bedroom on a quiet tree-lined street, a 6-minute drive to Rose Medical Center. Dedicated desk, fast Wi-Fi, in-unit laundry and off-street parking.",
  address: "1234 Example St",
  city: "Denver",
  state: "CO",
  zip: "80220",
  price: "2400",
  amenities: ["WiFi", "Washer/Dryer", "Kitchen", "Workspace"],
  parkingIncluded: true,
  utilitiesIncluded: true,
  photos: [
    { value: "p1", url: NO_PHOTO },
    { value: "p2", url: NO_PHOTO },
    { value: "p3", url: NO_PHOTO },
  ],
  tags: ["audience:travel-nurse", "setting:medical-district", "feature:workspace", "style:modern"],
  minStay: "1",
  maxStay: "6",
  securityDeposit: "1000",
  cleaningFee: "150",
  houseRules: "No smoking. Quiet hours 10pm to 7am.",
  checkInInstructions: "Lockbox on the side gate. Code sent the day before arrival.",
};

const videos: VideoRow[] = [
  { _id: "v1", status: "ready", durationSec: 74, createdAt: utcDay(-5) },
  { _id: "v2", status: "processing", createdAt: Date.now() - HOUR },
  { _id: "v3", status: "errored", error: "Unsupported codec", createdAt: utcDay(-1) },
];

function Section({ id, title, children, bare }: { id: string; title: string; children: ReactNode; bare?: boolean }) {
  return (
    <section id={id} className="border-b border-border py-8">
      <h2 className="mx-auto mb-4 max-w-6xl px-4 font-mono text-xs uppercase tracking-wider text-muted-foreground sm:px-6">{title}</h2>
      {bare ? children : <div className="mx-auto max-w-6xl px-4 sm:px-6">{children}</div>}
    </section>
  );
}

const noopActions: ListingActions = {
  onPublish: (id) => toast(`publish ${id}`),
  onUnpublish: (id) => toast(`unpublish ${id}`),
  onDelete: (l) => toast(`delete ${l.title}`),
};

function useFixtures() {
  const [tags, setTags] = useState<string[]>(["style:rustic", "season:winter", "setting:mountain"]);
  const [photos, setPhotos] = useState<PhotoItem[]>([
    { value: "a", url: NO_PHOTO },
    { value: "b", url: NO_PHOTO },
    { value: "c", url: NO_PHOTO },
  ]);
  return { tags, setTags, photos, setPhotos };
}

export function DashboardsGallery({ only, step }: { only?: GallerySection; step?: StepId }) {
  const { tags, setTags, photos, setPhotos } = useFixtures();
  const [range, setRange] = useState<Range>(30);
  const [role, setRole] = useState<OnboardRole | null>("landlord");
  const [basics, setBasics] = useState<OnboardingBasics>({ firstName: "Dana", lastName: "", city: "Denver", state: "CO", occupation: "", phone: "", bio: "" });
  const [replies, setReplies] = useState<QuickReply[]>([
    { _id: "q1", title: "Parking", body: "There's a dedicated spot behind the building, number 4. Street parking is free after 6pm." },
    { _id: "q2", title: "Check-in", body: "Self check-in from 3pm. I'll send the lockbox code the day before you arrive." },
  ]);
  const show = (s: GallerySection) => !only || only === s;

  if (only === "shell-host" || only === "shell-guest") {
    const host = only === "shell-host";
    return (
      <ShellFrame
        role={host ? "landlord" : "tenant"}
        pathname={host ? "/dashboard/landlord" : "/dashboard/tenant"}
        badges={{ messages: 3, notifications: 1, reservations: 2 }}
        calendarHref="/dashboard/landlord/calendar"
        userLabel={host ? "Dana" : "Jordan"}
        roleLabel={host ? "Hosting" : "Traveling"}
        footerExtra={<RoleSwitchButton role={host ? "landlord" : "tenant"} onSwitch={() => toast("switch")} />}
        accountSlot={<span className="h-8 w-8 shrink-0 rounded-full bg-secondary" aria-hidden />}
        banner={host ? null : <OnboardingBanner />}
      >
        {host ? <HostOverviewView data={hostData} /> : <GuestOverviewView data={guestData} />}
      </ShellFrame>
    );
  }

  return (
    <div className="bg-muted/40 pb-24">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <h1 className="text-xl font-semibold text-foreground">Gallery: dashboards, host tools, account</h1>
        <p className="text-sm text-muted-foreground">
          Fixture data only. Full-screen shells: ?only=shell-host, ?only=shell-guest. Sections: {SECTIONS.join(", ")}. Listing form step: &step=review
        </p>
      </div>

      {show("nav") && (
        <Section id="nav" title="Sidebar (guest / host / admin) and mobile tab bar">
          <div className="grid gap-4 md:grid-cols-3">
            {(["tenant", "landlord", "admin"] as const).map((r) => (
              <div key={r} className="h-[560px] overflow-hidden rounded-xl border border-border bg-background">
                <SidebarPanel
                  sections={navSections(r)}
                  pathname={r === "tenant" ? "/dashboard/tenant/saved" : "/dashboard/landlord/listings/abc/availability"}
                  badges={{ messages: 3, notifications: 12, reservations: 2 }}
                  footer={<RoleSwitchButton role={r} onSwitch={() => toast("switch")} />}
                />
              </div>
            ))}
          </div>
          <div className="relative mt-4 h-16 overflow-hidden rounded-xl border border-border [transform:translateZ(0)] md:hidden">
            <MobileNav items={mobilePrimary("landlord")} pathname="/dashboard/reservations" badges={{ messages: 3, reservations: 2 }} onMore={() => toast("more")} />
          </div>
        </Section>
      )}

      {show("states") && (
        <Section id="states" title="Shell states: finishing setup, onboarding banner, page skeleton" bare>
          <OnboardingBanner />
          <FinishingSetup />
          <DashboardPageSkeleton />
        </Section>
      )}

      {show("host-overview") && (
        <Section id="host-overview" title="Host overview" bare>
          <HostOverviewView data={hostData} />
          <HostOverviewView data={{ ...hostData, listings: [], name: "" }} />
          <HostOverviewView
            data={{ name: "Dana", pendingReservations: undefined, openRequests: undefined, unreadMessages: undefined, listings: undefined, upcoming: undefined, pending: undefined, stats: undefined }}
          />
        </Section>
      )}

      {show("guest-overview") && (
        <Section id="guest-overview" title="Guest overview (data, then empty)" bare>
          <GuestOverviewView data={guestData} onCloseRequest={(id) => toast(`close ${id}`)} />
          <GuestOverviewView data={{ name: "Jordan", nextTrip: null, pending: [], saved: [], searches: [], requests: [] }} />
        </Section>
      )}

      {show("listings") && (
        <Section id="listings" title="Host listings (all statuses, empty, loading)" bare>
          <HostListingsView listings={listings} actions={noopActions} />
          <HostListingsView listings={[]} actions={noopActions} />
          <HostListingsView listings={undefined} actions={noopActions} />
        </Section>
      )}

      {show("listing-form") && (
        <Section id="listing-form" title="Listing form: create mode (empty)" bare>
          <PageContainer className="max-w-4xl">
            <ListingForm mode="create" initialValues={emptyListingValues()} uploader={fakeUploader} initialStep={step} onSubmit={async () => void toast.success("Submitted (fixture)")} />
          </PageContainer>
        </Section>
      )}

      {show("listing-edit") && (
        <Section id="listing-edit" title="Listing form: edit mode (rejected banner, video step)" bare>
          <PageContainer className="max-w-4xl">
            <ListingForm
              mode="edit"
              initialValues={filledForm}
              uploader={fakeUploader}
              initialStep={step ?? "review"}
              header={<ModerationBanner status="rejected" rejectionReason={listings[2].rejectionReason} />}
              videoSlot={<VideoUploadView enabled videos={videos} progress={null} onPick={() => toast("pick")} onDelete={() => toast("delete")} />}
              onSubmit={async () => void toast.success("Saved (fixture)")}
            />
            <div className="mt-6 space-y-3">
              <ModerationBanner status="pending" />
              <ModerationBanner status="active" />
            </div>
          </PageContainer>
        </Section>
      )}

      {show("tags") && (
        <Section id="tags" title="Tag picker">
          <div className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-6">
            <TagPicker value={tags} onChange={setTags} />
          </div>
        </Section>
      )}

      {show("photos") && (
        <Section id="photos" title="Photo upload (try choosing files: fake uploader)">
          <div className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-6">
            <PhotoUpload value={photos} onChange={setPhotos} uploader={fakeUploader} />
          </div>
        </Section>
      )}

      {show("video") && (
        <Section id="video" title="Video upload: list, uploading, not enabled, loading">
          <div className="grid gap-6 lg:grid-cols-2">
            <VideoUploadView enabled videos={videos} progress={null} onPick={() => {}} onDelete={() => {}} deletingId="v3" />
            <VideoUploadView enabled videos={[]} progress={0.42} onPick={() => {}} onDelete={() => {}} />
            <VideoUploadView enabled={false} videos={[]} progress={null} onPick={() => {}} onDelete={() => {}} />
            <VideoUploadView enabled={undefined} videos={undefined} progress={null} onPick={() => {}} onDelete={() => {}} />
          </div>
        </Section>
      )}

      {show("analytics") && (
        <Section id="analytics" title="Host analytics (data, loading, empty)" bare>
          <AnalyticsView range={range} onRange={setRange} stats={{ ...stats, days: range }} perf={perf} />
          <AnalyticsView range={30} onRange={() => {}} stats={undefined} perf={undefined} />
          <AnalyticsView range={30} onRange={() => {}} stats={{ ...stats, totalListings: 0 }} perf={[]} />
        </Section>
      )}

      {show("requests") && (
        <Section id="requests" title="Housing requests (host)">
          <div className="space-y-6">
            <RequestsFilters state="CO" city="" onState={() => {}} onCity={() => {}} />
            <RequestsList requests={requests} status="CanLoadMore" onLoadMore={() => {}} onRespond={(r) => toast(`respond ${r._id}`)} />
            <RequestsList requests={[]} status="Exhausted" onLoadMore={() => {}} onRespond={() => {}} />
          </div>
        </Section>
      )}

      {show("availability") && (
        <Section id="availability" title="Availability calendar" bare>
          <AvailabilityView
            title={listings[0].title}
            listingId="l1"
            otherListings={listings}
            onSwitchListing={() => {}}
            blocks={[
              { _id: "k1", startDate: utcDay(6), endDate: utcDay(97), type: "booked" },
              { _id: "k2", startDate: utcDay(1), endDate: utcDay(4), type: "unavailable", note: "Deep clean and repaint" },
            ]}
            stays={[{ _id: "b1", checkIn: utcDay(6), checkOut: utcDay(97), status: "confirmed", guestName: "Jordan" }]}
            onAdd={async () => void toast("add block")}
            onRemove={async () => void toast("remove block")}
          />
        </Section>
      )}

      {show("profile") && (
        <Section id="profile" title="Profile" bare>
          <ProfileView user={profileUser} emailVerified uploader={fakeUploader} onSave={async () => {}} onPhoto={async () => {}} />
          <ProfileView user={{ ...profileUser, _id: "u2", role: "tenant", identityVerified: false, petInfo: "Beagle, 6 years" }} emailVerified={false} uploader={fakeUploader} onSave={async () => {}} onPhoto={async () => {}} />
        </Section>
      )}

      {show("settings") && (
        <Section id="settings" title="Settings">
          <div className="mx-auto max-w-3xl space-y-6">
            <NotificationsCard enabled onToggle={() => {}} />
            <QuickRepliesManager
              items={replies}
              onCreate={async (title, body) => setReplies((r) => [...r, { _id: `q${r.length + 1}`, title, body }])}
              onUpdate={async (id, title, body) => setReplies((r) => r.map((x) => (x._id === id ? { ...x, title, body } : x)))}
              onRemove={async (id) => setReplies((r) => r.filter((x) => x._id !== id))}
            />
            <QuickRepliesManager items={[]} onCreate={async () => {}} onUpdate={async () => {}} onRemove={async () => {}} />
            <RoleCard role="landlord" onSwitch={() => {}} />
            <AccountCard onManage={() => toast("Clerk profile")} />
          </div>
        </Section>
      )}

      {show("onboarding") && (
        <Section id="onboarding" title="Onboarding: role, basics, host done">
          <div className="mx-auto max-w-2xl space-y-8">
            <RoleStep value={role} onChange={setRole} />
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-6">
              <BasicsStep role={role ?? "tenant"} value={basics} onChange={setBasics} errors={{ phone: "Enter a valid phone number" }} />
            </div>
            <div className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-10">
              <HostDone name="Dana" />
            </div>
          </div>
        </Section>
      )}

      {show("housing") && (
        <Section id="housing" title="Housing request form and success">
          <div className="mx-auto max-w-3xl space-y-6">
            <HousingRequestFormView onSubmit={async (p) => void toast(JSON.stringify(p))} />
            <HousingRequestSuccess />
          </div>
        </Section>
      )}

      {show("referral") && (
        <Section id="referral" title="Referral">
          <div className="mx-auto max-w-3xl space-y-8">
            <ReferralView code="K7Q2MX9A" stats={{ code: "K7Q2MX9A", totalReferrals: 2, converted: 0, referrals: [{ _id: "rf1", status: "pending", createdAt: utcDay(-3), firstName: "Maya" }, { _id: "rf2", status: "pending", createdAt: utcDay(-12), firstName: "Chris" }] }} />
            <ReferralView code={undefined} stats={undefined} />
          </div>
        </Section>
      )}

      {show("saved") && (
        <Section id="saved" title="Saved homes and saved searches" bare>
          <SavedView rows={guestData.saved} onUnsave={(id) => toast(`unsave ${id}`)} />
          <SavedView rows={[]} onUnsave={() => {}} />
          <SavedSearchesView rows={searches} onToggleAlerts={() => {}} onDelete={() => {}} />
          <SavedSearchesView rows={[]} onToggleAlerts={() => {}} onDelete={() => {}} />
        </Section>
      )}
    </div>
  );
}

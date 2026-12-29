"use client";

import { previewOnly } from "@/lib/preview-services";
import { useState, type FormEvent, type ReactNode } from "react";
import { useQuery, useMutation, useConvexAuth } from "convex/react";
import { api } from "@/convex/_generated/api";
import { toast } from "sonner";
import { ArrowSquareOut, Plus } from "@/components/icons";
import { formatPrice, formatStayDate } from "@/lib/utils";
import { buildSearchUrl, criteriaOnly } from "@/lib/search";
import { errorMessage } from "@/lib/errors";
import { PublicReviews } from "@/components/public-reviews";
import { REGION_KEYS } from "@/lib/cities";
import { ProfileImageEditor } from "@/components/profile-image-editor";
import { OwnerPhoneSettings } from "@/components/listing-phone-contact";
import PhoneVerifyDialog from "@/components/phone-verify-dialog";
import { MessageEmailSettings } from "@/components/message-email-settings";
import {
  ActionLink,
  Button,
  Empty,
  Input,
  PageHeader,
  Panel,
  Status,
  ViewTabs,
  Widget,
} from "@/components/ui-system/primitives";
import { useAuthState, useCurrentAccount } from "@/components/auth/use-account";
import { ProfileSkeleton } from "./profile-skeleton";
import styles from "./profile.module.css";

type Account = NonNullable<ReturnType<typeof useCurrentAccount>>;

/** Fields that count toward the completeness meter, plus the profile photo. */
const COMPLETENESS_FIELDS = [
  "firstName",
  "lastName",
  "displayName",
  "phone",
  "city",
  "state",
  "zip",
  "occupation",
  "bio",
] as const;

const ROLE_LABEL: Record<Account["role"], string> = {
  tenant: "Traveler",
  landlord: "Property owner",
  admin: "Platform admin",
};

const REQUEST_STATUS = {
  open: { label: "Open", tone: "positive" },
  fulfilled: { label: "Fulfilled", tone: "neutral" },
  closed: { label: "Closed", tone: "neutral" },
} as const;

export default function ProfilePage() {
  const { isSignedIn, isLoaded, user: authUser } = useAuthState();
  const { isAuthenticated } = useConvexAuth();
  const account = useCurrentAccount();
  const images = useQuery(
    api.profileImages.mine,
    isAuthenticated && account ? {} : "skip",
  );
  const [view, setView] = useState("personal");

  if (isLoaded && !isSignedIn)
    return (
      <div className="ds-page">
        <PageHeader title="Profile" />
        <Panel>
          <Empty
            title="Log in to see your profile"
            action={
              <ActionLink href="/sign-in?redirect=%2Fdashboard%2Fprofile">
                Log in
              </ActionLink>
            }
          />
        </Panel>
      </div>
    );
  if (account === undefined) return <ProfileSkeleton />;
  if (!account)
    return (
      <div className="ds-page">
        <PageHeader title="Profile" />
        <Panel>
          <Empty
            title="Finish setting up your account"
            action={<ActionLink href="/onboarding">Continue setup</ActionLink>}
          >
            Choose how you’ll use Getaway before editing your profile.
          </Empty>
        </Panel>
      </div>
    );

  const traveler = account.role === "tenant";
  // Pet details only apply to travelers, so only their meter counts them.
  const fields = traveler
    ? [...COMPLETENESS_FIELDS, "petInfo" as const]
    : COMPLETENESS_FIELDS;
  const filled =
    fields.filter((field) => !!account[field]).length +
    (images?.profile.url ? 1 : 0);
  const pct = Math.round((filled / (fields.length + 1)) * 100);
  const tabs = [
    { value: "personal", label: "Personal info" },
    { value: "reviews", label: "Reviews" },
    ...(traveler
      ? [
          { value: "searches", label: "Searches" },
          { value: "requests", label: "Requests" },
        ]
      : []),
  ];

  return (
    <div className="ds-page">
      <PageHeader
        title="Profile"
        description="How owners and travelers see you on Getaway."
        action={
          <ActionLink
            href={
              account.role === "landlord"
                ? `/landlords/${account._id}`
                : `/travelers/${account._id}`
            }
          >
            <ArrowSquareOut size={14} />
            View public profile
          </ActionLink>
        }
      />
      <Panel>
        <div className={`ds-widget-body flex flex-col gap-5 sm:flex-row sm:items-center ${styles.panelBody}`}>
          <ProfileImageEditor kind="profile" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="m-0 text-[15px] font-[600]">
                {account.displayName || account.name}
              </h2>
              <Status>{ROLE_LABEL[account.role]}</Status>
            </div>
            <p className="ds-caption mt-1">
              {pct === 100
                ? "Your profile is complete."
                : "A complete profile helps owners and travelers decide."}
            </p>
            <div
              className="ds-progress-track max-w-xs"
              role="progressbar"
              aria-label="Profile completeness"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
            >
              <span style={{ width: `${pct}%` }} />
            </div>
            <p className="ds-caption mt-1">{pct}% complete</p>
          </div>
        </div>
      </Panel>
      <ViewTabs value={view} onValueChange={setView} tabs={tabs}>
        {view === "personal" && (
          <>
            <PersonalInfo account={account} authUser={authUser} />
            {!previewOnly && (
              <Panel>
                <div className={`ds-widget-body ${styles.panelBody}`}>
                  <MessageEmailSettings />
                </div>
              </Panel>
            )}
          </>
        )}
        {view === "reviews" && <Reviews account={account} />}
        {view === "searches" && traveler && <SavedSearches account={account} />}
        {view === "requests" && traveler && (
          <HousingRequests account={account} />
        )}
      </ViewTabs>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`ds-field ${className ?? ""}`}>
      <span className="flex items-center justify-between gap-2">
        {label}
        {hint}
      </span>
      {children}
    </label>
  );
}

function PersonalInfo({
  account,
  authUser,
}: {
  account: Account;
  authUser: ReturnType<typeof useAuthState>["user"];
}) {
  const updateProfile = useMutation(api.users.updateProfile);
  const revokePhone = useMutation(api.users.revokePhone);
  const [saving, setSaving] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [verifyingPhone, setVerifyingPhone] = useState(false);
  const [form, setForm] = useState({
    firstName: account.firstName ?? "",
    lastName: account.lastName ?? "",
    displayName: account.displayName ?? "",
    phone: account.phone ?? "",
    city: account.city ?? "",
    state: account.state ?? "",
    zip: account.zip ?? "",
    hometown: account.hometown ?? "",
    occupation: account.occupation ?? "",
    company: account.company ?? "",
    bio: account.bio ?? "",
    petInfo: account.petInfo ?? "",
  });
  const set =
    (key: keyof typeof form) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) =>
      setForm((previous) => ({ ...previous, [key]: e.target.value }));

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await updateProfile({ userId: account._id, ...form });
      toast.success("Profile updated");
    } catch (error) {
      toast.error(errorMessage(error, "Could not save your profile."));
    } finally {
      setSaving(false);
    }
  }

  const email = authUser?.email ?? account.email;
  const emailConfirmed = authUser?.emailVerified === true;
  const phoneConfirmed = account.phoneVerified && form.phone === account.phone;

  return (
    <form onSubmit={save} className={styles.form}>
      <Widget
        title="General information"
        description="Your name and how to reach you"
      >
        <div
          className={`ds-widget-body grid gap-3 sm:grid-cols-3 ${styles.fields}`}
        >
          <Field label="First name">
            <Input
              value={form.firstName}
              onChange={set("firstName")}
              autoComplete="given-name"
              maxLength={80}
            />
          </Field>
          <Field label="Last name">
            <Input
              value={form.lastName}
              onChange={set("lastName")}
              autoComplete="family-name"
              maxLength={80}
            />
          </Field>
          <Field label="Display name">
            <Input
              value={form.displayName}
              onChange={set("displayName")}
              autoComplete="nickname"
              maxLength={120}
            />
          </Field>
          <Field
            label="Email"
            className="sm:col-span-1"
            hint={
              <Status tone={emailConfirmed ? "positive" : "neutral"}>
                {emailConfirmed ? "Confirmed" : "Not confirmed"}
              </Status>
            }
          >
            <Input value={email} readOnly className={styles.readonly} />
          </Field>
          <div className="ds-field sm:col-span-2">
            <label
              htmlFor="profile-phone"
              className="flex items-center justify-between gap-2"
            >
              Phone number
              <Status tone={phoneConfirmed ? "positive" : "neutral"}>
                {phoneConfirmed
                  ? account.phoneVerificationMode === "test"
                    ? "Test confirmation"
                    : "Confirmed"
                  : "Not confirmed"}
              </Status>
            </label>
            <div className="flex flex-wrap gap-2">
              <Input
                id="profile-phone"
                type="tel"
                autoComplete="tel"
                value={form.phone}
                onChange={set("phone")}
                placeholder="+14155552671"
                className="min-w-0 flex-1 basis-48"
              />
              <Button
                variant="secondary"
                onClick={() => setVerifyingPhone(true)}
                disabled={!form.phone.trim()}
              >
                {phoneConfirmed ? "Confirm again" : "Confirm by SMS"}
              </Button>
              {account.phoneVerified && (
                <Button
                  variant="ghost"
                  disabled={stopping}
                  onClick={async () => {
                    setStopping(true);
                    try {
                      await revokePhone({});
                      toast.success("Phone sharing stopped");
                    } catch (error) {
                      toast.error(
                        errorMessage(
                          error,
                          "Could not stop phone sharing. Try again.",
                        ),
                      );
                    } finally {
                      setStopping(false);
                    }
                  }}
                >
                  {stopping ? "Stopping…" : "Stop phone sharing"}
                </Button>
              )}
            </div>
            <span className="ds-caption font-normal">
              Include the country code. Changing or removing a saved number
              stops sharing it on existing requests and listings.
            </span>
          </div>
          {account.role === "landlord" && (
            <div className="sm:col-span-3">
              <OwnerPhoneSettings
                phoneMatches={form.phone === (account.phone ?? "")}
              />
            </div>
          )}
        </div>
      </Widget>
      <PhoneVerifyDialog
        isOpen={verifyingPhone}
        onClose={() => setVerifyingPhone(false)}
        phone={form.phone}
        onVerified={(phone) => {
          setForm((previous) => ({ ...previous, phone }));
          toast.success("Phone confirmed");
        }}
      />
      <Widget title="Location" description="Where you live now">
        <div
          className={`ds-widget-body grid gap-3 sm:grid-cols-2 ${styles.fields}`}
        >
          <Field label="City">
            <Input
              value={form.city}
              onChange={set("city")}
              autoComplete="address-level2"
            />
          </Field>
          <Field label="Country or US state">
            <select
              value={form.state}
              onChange={set("state")}
              className="w-full px-2.5"
            >
              <option value="">Choose a country or US state</option>
              {REGION_KEYS.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Postal code">
            <Input
              value={form.zip}
              onChange={set("zip")}
              autoComplete="postal-code"
              inputMode="numeric"
              maxLength={10}
            />
          </Field>
          <Field label="Hometown">
            <Input value={form.hometown} onChange={set("hometown")} />
          </Field>
        </div>
      </Widget>
      <Widget
        title="Work"
        description="Self-reported. Getaway does not verify employers."
      >
        <div
          className={`ds-widget-body grid gap-3 sm:grid-cols-2 ${styles.fields}`}
        >
          <Field label="Occupation">
            <Input
              value={form.occupation}
              onChange={set("occupation")}
              placeholder="For example, travel nurse"
              autoComplete="organization-title"
            />
          </Field>
          <Field label="Company">
            <Input
              value={form.company}
              onChange={set("company")}
              placeholder="Company or organization"
              autoComplete="organization"
            />
          </Field>
        </div>
      </Widget>
      <Widget
        title="About you"
        description="A short introduction for owners and travelers"
      >
        <div
          className={`ds-widget-body ${styles.fields}`}
          id="traveler-introduction"
        >
          <textarea
            aria-label="Profile introduction"
            value={form.bio}
            onChange={set("bio")}
            rows={4}
            maxLength={2000}
            placeholder="What brings you to a monthly stay, and what you’re looking for."
            className="ds-input ds-textarea"
          />
        </div>
      </Widget>
      {account.role === "tenant" && (
        <Widget
          title="Traveling with a pet?"
          description="Shown with your profile when you contact owners"
        >
          <div
            className={`ds-widget-body grid gap-4 sm:grid-cols-2 ${styles.fields}`}
          >
            <Field label="Pet information">
              <textarea
                value={form.petInfo}
                onChange={set("petInfo")}
                rows={4}
                maxLength={1000}
                placeholder="Breed, size and temperament"
                className="ds-input ds-textarea font-normal"
              />
            </Field>
            <ProfileImageEditor kind="pet" />
          </div>
        </Widget>
      )}
      <div className={styles.saveBar}>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save profile"}
        </Button>
        <span className="ds-caption">
          Photos save on their own. Photo links can be opened by anyone who has
          the link, so share only images you’re happy to show.
        </span>
      </div>
    </form>
  );
}

function Reviews({ account }: { account: Account }) {
  return (
    <Widget
      title="Reviews about you"
      description={
        account.role === "landlord"
          ? "Published reviews of you and your properties"
          : "Published reviews from property owners"
      }
      action={
        <ActionLink variant="ghost" href="/dashboard/reviews">
          Manage reviews
        </ActionLink>
      }
    >
      <div className="ds-widget-body">
        {account.role === "landlord" ? (
          <PublicReviews landlordId={account._id} />
        ) : (
          <PublicReviews travelerId={account._id} />
        )}
      </div>
    </Widget>
  );
}

function SavedSearches({ account }: { account: Account }) {
  const searches = useQuery(api.savedSearches.getByUser, {
    userId: account._id,
  });
  const remove = useMutation(api.savedSearches.remove);
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <Widget
      title="Saved searches"
      description="Your 10 most recent searches"
      action={
        <ActionLink variant="ghost" href="/dashboard/tenant/searches">
          Manage searches
        </ActionLink>
      }
    >
      {searches === undefined ? (
        <Empty title="Loading saved searches…" />
      ) : !searches.length ? (
        <Empty
          title="No saved searches"
          action={<ActionLink href="/search">Start a search</ActionLink>}
        >
          Save a search to return to its location, budget and dates.
        </Empty>
      ) : (
        <div className="ds-task-list">
          {searches.map((search) => {
            let href: string | null = null;
            try {
              href = buildSearchUrl(criteriaOnly(search));
            } catch {
              /* Legacy invalid filters can still be removed. */
            }
            return (
              <article className="ds-task-row" key={search._id}>
                <div>
                  <h3>{search.name}</h3>
                  <p>
                    {[
                      [search.city, search.state].filter(Boolean).join(", "),
                      search.maxPrice !== undefined
                        ? `Up to ${formatPrice(search.maxPrice)}/mo`
                        : "",
                      search.bedrooms !== undefined
                        ? `${search.bedrooms}+ bedrooms`
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ") || "All monthly rentals"}
                  </p>
                </div>
                <div className="ds-row-actions">
                  {href && <ActionLink href={href}>Run search</ActionLink>}
                  <Button
                    variant="ghost"
                    disabled={busy !== null}
                    aria-label={`Remove saved search ${search.name}`}
                    onClick={async () => {
                      setBusy(search._id);
                      try {
                        await remove({ id: search._id });
                        toast.success("Saved search removed");
                      } catch (error) {
                        toast.error(
                          errorMessage(error, "Could not remove this search."),
                        );
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    {busy === search._id ? "Removing…" : "Remove"}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </Widget>
  );
}

function HousingRequests({ account }: { account: Account }) {
  const requests = useQuery(api.housingRequests.getByUser, {
    userId: account._id,
  });
  const close = useMutation(api.housingRequests.close);
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <Widget
      title="Housing requests"
      description="Your 10 most recent requests to property owners"
      action={
        <ActionLink variant="ghost" href="/housing-request">
          <Plus size={14} />
          New request
        </ActionLink>
      }
    >
      {requests === undefined ? (
        <Empty title="Loading housing requests…" />
      ) : !requests.length ? (
        <Empty
          title="No housing requests"
          action={
            <ActionLink href="/housing-request">Create a request</ActionLink>
          }
        >
          Share your dates and budget, and owners with a match can contact you.
        </Empty>
      ) : (
        <div className="ds-task-list">
          {requests.map((request) => {
            const status = REQUEST_STATUS[request.status];
            return (
              <article className="ds-task-row" key={request._id}>
                <div>
                  <Status tone={status.tone}>{status.label}</Status>
                  <h3>
                    {request.city}, {request.state}
                  </h3>
                  <p>
                    {[
                      `Move-in ${formatStayDate(request.moveInDate)}`,
                      `${request.duration} ${request.duration === 1 ? "month" : "months"}`,
                      `${request.bedrooms}+ ${request.bedrooms === 1 ? "bedroom" : "bedrooms"}`,
                      `Up to ${formatPrice(request.maxBudget)}/mo`,
                    ].join(" · ")}
                  </p>
                </div>
                {request.status === "open" && (
                  <Button
                    variant="secondary"
                    disabled={busy !== null}
                    onClick={async () => {
                      setBusy(request._id);
                      try {
                        await close({ id: request._id });
                        toast.success("Housing request closed");
                      } catch (error) {
                        toast.error(
                          errorMessage(error, "Could not close this request."),
                        );
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    {busy === request._id ? "Closing…" : "Close request"}
                  </Button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </Widget>
  );
}

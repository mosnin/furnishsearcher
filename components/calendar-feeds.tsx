"use client";

import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { Copy } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { CalendarProvider } from "@/lib/calendar/links";
import {
  Button,
  Input,
  Modal,
  SelectField,
  Status,
  Widget,
} from "@/components/ui-system/primitives";
import { errorMessage } from "@/lib/errors";
import { convexSiteUrl } from "@/lib/photos";
import styles from "@/components/booking.module.css";

const name = (provider: CalendarProvider) =>
  provider === "airbnb" ? "Airbnb" : "Vrbo";
const date = (value: number) =>
  new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

function exportUrl(path: string) {
  const site = convexSiteUrl(
    process.env.NEXT_PUBLIC_CONVEX_URL ?? "",
    process.env.NEXT_PUBLIC_CONVEX_SITE_URL,
  );
  return `${site.replace(/\/$/, "")}${path}`;
}

/**
 * Private iCal export of this rental's confirmed stays and blocked dates. The
 * link is shown once: only a hash is stored, so a lost link is replaced, and
 * replacing it stops the old one.
 */
export function CalendarExport({ listingId }: { listingId: Id<"listings"> }) {
  const status = useQuery(api.calendarFeeds.exportStatus, { listingId });
  const create = useAction(api.calendarFeeds.createExport);
  const revoke = useMutation(api.calendarFeeds.revokeExport);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  async function make() {
    setBusy(true);
    try {
      const result = await create({ listingId });
      setUrl(exportUrl(result.path));
      toast.success(
        status
          ? "New link created. The old link no longer works."
          : "Export link created",
      );
    } catch (e) {
      toast.error(errorMessage(e, "Could not create the export link."));
    } finally {
      setBusy(false);
    }
  }
  async function stop() {
    setBusy(true);
    try {
      await revoke({ listingId });
      setUrl(null);
      setConfirmRevoke(false);
      toast.success("Export link turned off");
    } catch (e) {
      toast.error(errorMessage(e, "Could not turn off the export link."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Widget
      title="Export to other calendars"
      description="Share confirmed stays and blocked dates with Airbnb, Vrbo, Google or Apple Calendar. Guests’ names and messages are never included."
      action={
        status ? <Status tone="positive">On</Status> : <Status>Off</Status>
      }
    >
      <div className={styles.body}>
        {status === undefined ? (
          <p className={styles.muted}>Loading export settings…</p>
        ) : url ? (
          <>
            <label className="ds-field">
              <span>Private calendar link</span>
              <Input readOnly value={url} onFocus={(e) => e.target.select()} />
            </label>
            <p className={styles.policyNote}>
              Copy this link now. For your security it won’t be shown again; you
              can always create a new one.
            </p>
          </>
        ) : status ? (
          <p className={styles.muted}>
            Link created {date(status.rotatedAt ?? status.createdAt)}. It’s
            shown only once. If you’ve lost it, create a new link; the old one
            stops working.
          </p>
        ) : (
          <p className={styles.muted}>
            Create a private link and paste it into the other calendar’s import
            setting. Anyone with the link can see which dates are taken, so
            share it only with calendars you use.
          </p>
        )}
        <div className={styles.actions}>
          {url && (
            <Button
              variant="primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  toast.success("Link copied");
                } catch {
                  toast.error("Copy the link from the field above.");
                }
              }}
            >
              <Copy size={14} />
              Copy link
            </Button>
          )}
          <Button
            variant={url ? "secondary" : status ? "secondary" : "primary"}
            disabled={busy || status === undefined}
            onClick={make}
          >
            {status ? "Create a new link" : "Create export link"}
          </Button>
          {status && (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => setConfirmRevoke(true)}
            >
              Turn off
            </Button>
          )}
        </div>
      </div>
      <Modal
        open={confirmRevoke}
        onOpenChange={(open) => !busy && setConfirmRevoke(open)}
        title="Turn off calendar export?"
        description="Calendars that import this link will stop receiving updates. Dates they already copied may stay until they refresh."
      >
        <div className="ds-dialog-footer">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => setConfirmRevoke(false)}
          >
            Keep exporting
          </Button>
          <Button variant="danger" disabled={busy} onClick={stop}>
            Turn off export
          </Button>
        </div>
      </Modal>
    </Widget>
  );
}

export function CalendarFeeds({ listingId }: { listingId: Id<"listings"> }) {
  const feeds = useQuery(api.calendarFeeds.getByListing, { listingId });
  const link = useMutation(api.calendarFeeds.link),
    refresh = useMutation(api.calendarFeeds.refresh),
    unlink = useMutation(api.calendarFeeds.unlink);
  const [provider, setProvider] = useState<CalendarProvider>("airbnb");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [removeId, setRemoveId] = useState<Id<"calendarFeeds"> | null>(null);
  const removing = feeds?.find((f) => f._id === removeId);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy("link");
    setError("");
    try {
      await link({ listingId, provider, url });
      setUrl("");
      toast.success("Calendar linked. Checking availability…");
    } catch (e) {
      setError(errorMessage(e, "Unable to link calendar."));
    } finally {
      setBusy(null);
    }
  }
  async function sync(feedId: Id<"calendarFeeds">) {
    setBusy(feedId);
    try {
      await refresh({ feedId });
      toast.success("Refresh requested");
    } catch (e) {
      toast.error(errorMessage(e, "Unable to refresh calendar."));
    } finally {
      setBusy(null);
    }
  }
  async function remove() {
    if (!removeId) return;
    setBusy(removeId);
    try {
      await unlink({ feedId: removeId });
      setRemoveId(null);
      toast.success("Calendar unlinked");
    } catch (e) {
      toast.error(errorMessage(e, "Unable to unlink calendar."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Widget
      title="Import from other calendars"
      description="Link one Airbnb and one Vrbo calendar so their reservations block these dates here."
    >
      {feeds === undefined ? (
        <div className={styles.body}>
          <p className={styles.muted} role="status">
            Loading calendar links…
          </p>
        </div>
      ) : feeds.length === 0 ? (
        <div className={styles.body}>
          <p className={styles.muted}>
            No calendars linked yet. Manual blocks continue to work.
          </p>
        </div>
      ) : (
        <div className="ds-task-list">
          {feeds.map((feed) => (
            <article className="ds-task-row" key={feed._id}>
              <div>
                <Status
                  tone={
                    feed.status === "error"
                      ? "critical"
                      : feed.status === "synced"
                        ? "positive"
                        : "neutral"
                  }
                >
                  {feed.status === "syncing"
                    ? "Refreshing…"
                    : feed.status === "synced"
                      ? "Synced"
                      : "Needs attention"}
                </Status>
                <h3>{name(feed.provider)}</h3>
                <p>
                  {feed.lastSyncedAt
                    ? `Last synced ${date(feed.lastSyncedAt)} · ${feed.importedBlocks} occupied ${feed.importedBlocks === 1 ? "period" : "periods"}`
                    : "No dates have been imported yet."}
                </p>
                {feed.error && (
                  <p className={styles.error} role="alert">
                    {feed.error}{" "}
                    {feed.lastSyncedAt
                      ? "Previously imported dates are still blocked."
                      : "Availability is not yet confirmed. Check the link or unlink this calendar."}
                  </p>
                )}
                <div className={styles.actions}>
                  <Button
                    variant="secondary"
                    disabled={busy !== null}
                    onClick={() => sync(feed._id)}
                  >
                    Refresh now
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy !== null}
                    onClick={() => {
                      setProvider(feed.provider);
                      setUrl("");
                      document.getElementById("calendar-export-url")?.focus();
                    }}
                  >
                    Replace link
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy !== null}
                    onClick={() => setRemoveId(feed._id)}
                  >
                    Unlink
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      <form onSubmit={save} className={styles.body}>
        <SelectField
          label="Calendar provider"
          value={provider}
          onValueChange={(value) => setProvider(value as CalendarProvider)}
          options={[
            { value: "airbnb", label: "Airbnb" },
            { value: "vrbo", label: "Vrbo" },
          ]}
        />
        <label className="ds-field">
          <span>Private calendar export URL</span>
          <Input
            id="calendar-export-url"
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            maxLength={4096}
            placeholder="https://…/calendar.ics"
            autoComplete="off"
            required
          />
        </label>
        <p className={styles.policyNote}>
          Copy the calendar export link from your provider’s calendar settings.
          This link stays private. Property page URLs and generic iCal services
          are not supported. Linked calendars refresh hourly and cover the next
          two years.
        </p>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <Button type="submit" disabled={busy !== null || !url.trim()}>
            {busy === "link"
              ? "Linking…"
              : feeds?.some((f) => f.provider === provider)
                ? `Replace ${name(provider)} link`
                : `Link ${name(provider)} calendar`}
          </Button>
        </div>
      </form>
      <Modal
        open={removeId !== null}
        onOpenChange={(open) => {
          if (!open && busy === null) setRemoveId(null);
        }}
        title={`Unlink ${removing ? name(removing.provider) : "this"} calendar?`}
        description="Dates imported from this calendar will be removed. Manual blocks and the other linked calendar will remain. Check your bookings before making those dates available."
      >
        <div className="ds-dialog-footer">
          <Button
            variant="secondary"
            disabled={busy !== null}
            onClick={() => setRemoveId(null)}
          >
            Keep calendar
          </Button>
          <Button variant="danger" disabled={busy !== null} onClick={remove}>
            {busy !== null ? "Unlinking…" : "Unlink calendar"}
          </Button>
        </div>
      </Modal>
    </Widget>
  );
}

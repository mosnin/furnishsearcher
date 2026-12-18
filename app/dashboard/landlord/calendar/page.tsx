"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { useConvexAuth, usePaginatedQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import { api } from "@/convex/_generated/api";
import {
  ActionLink,
  Button,
  Empty,
  PageHeader,
  Widget,
} from "@/components/ui-system/primitives";
import { MotionText } from "@/components/public-experience/motion";
import { useCurrentAccount } from "@/components/auth/use-account";
import { stayRange } from "@/lib/stays";
import styles from "@/components/booking.module.css";

type Row = FunctionReturnType<typeof api.availability.forOwner>["page"][number];
const DAY = 86_400_000;

function monthStart(year: number, month: number) {
  return Date.UTC(year, month, 1);
}
function todayUtc(now = Date.now()) {
  return now - (now % DAY);
}

type Bar = {
  key: string;
  start: number;
  end: number;
  source: "booking" | "manual" | "imported" | "pending" | "offered";
  label: string;
  title: string;
  href?: string;
  lane: 0 | 1;
};

function barsFor(row: Row): Bar[] {
  return [
    ...row.blocks.map<Bar>((block) => ({
      key: block._id,
      start: block.startDate,
      end: block.endDate,
      source: block.source,
      label: block.label,
      title: `${block.label} · ${stayRange(block.startDate, block.endDate)}`,
      href: block.inquiryId
        ? `/dashboard/inquiries/${block.inquiryId}`
        : undefined,
      lane: 0,
    })),
    ...row.holds.map<Bar>((hold) => ({
      key: hold.inquiryId,
      start: hold.moveIn,
      end: hold.moveOut,
      source: hold.status,
      label:
        hold.status === "offered"
          ? `Offer · ${hold.guestName}`
          : `Request · ${hold.guestName}`,
      title: `${hold.status === "offered" ? "Special offer to" : "Stay request from"} ${hold.guestName} · ${stayRange(hold.moveIn, hold.moveOut)}`,
      href: `/dashboard/inquiries/${hold.inquiryId}`,
      lane: 1,
    })),
  ].reduce<Bar[]>((placed, bar) => {
    // A hold shares the first lane unless it overlaps something already there.
    const clash = placed.some(
      (other) =>
        other.lane === 0 && other.start < bar.end && bar.start < other.end,
    );
    return [...placed, bar.lane === 1 && !clash ? { ...bar, lane: 0 } : bar];
  }, []);
}

export default function HostCalendarPage() {
  const { isAuthenticated } = useConvexAuth();
  const me = useCurrentAccount();
  const today = todayUtc();
  const initial = new Date(today);
  const [month, setMonth] = useState({
    year: initial.getUTCFullYear(),
    month: initial.getUTCMonth(),
  });
  const start = monthStart(month.year, month.month);
  const days = Math.round(
    (monthStart(month.year, month.month + 1) - start) / DAY,
  );
  const { results, status, loadMore } = usePaginatedQuery(
    api.availability.forOwner,
    isAuthenticated && me?.role === "landlord" ? { start, days } : "skip",
    { initialNumItems: 12 },
  );
  const dates = useMemo(
    () => Array.from({ length: days }, (_, index) => start + index * DAY),
    [start, days],
  );
  const monthLabel = new Date(start).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const end = start + days * DAY;
  function shift(by: number) {
    const next = new Date(Date.UTC(month.year, month.month + by, 1));
    setMonth({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  }
  const openHolds = results.reduce((sum, row) => sum + row.holds.length, 0);
  const bookedNights = results.reduce(
    (sum, row) =>
      sum +
      row.blocks
        .filter((block) => block.source === "booking")
        .reduce(
          (n, block) =>
            n +
            Math.max(
              0,
              (Math.min(block.endDate, end) -
                Math.max(block.startDate, start)) /
                DAY,
            ),
          0,
        ),
    0,
  );

  if (me && me.role !== "landlord")
    return (
      <div className="ds-page">
        <PageHeader title="Host calendar" />
        <Empty
          title="The host calendar is for property owners"
          action={<ActionLink href="/dashboard">Back to dashboard</ActionLink>}
        >
          Your confirmed stays are listed under inquiries and stays.
        </Empty>
      </div>
    );

  return (
    <div className="ds-page">
      <PageHeader
        eyebrow="Bookings"
        title="Host calendar"
        description="Every rental’s confirmed stays, blocked dates, imported reservations and open requests in one view."
        action={
          <ActionLink href="/dashboard/inquiries">Inquiries & stays</ActionLink>
        }
      />
      <Widget
        title={monthLabel}
        description={
          status === "LoadingFirstPage"
            ? undefined
            : `${bookedNights} booked ${bookedNights === 1 ? "night" : "nights"} · ${openHolds} open ${openHolds === 1 ? "request" : "requests"}`
        }
        action={
          <div className={styles.toolbar}>
            <Button
              variant="secondary"
              size="icon"
              aria-label="Previous month"
              onClick={() => shift(-1)}
            >
              <CaretLeft size={14} />
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                const now = new Date(today);
                setMonth({
                  year: now.getUTCFullYear(),
                  month: now.getUTCMonth(),
                });
              }}
            >
              Today
            </Button>
            <Button
              variant="secondary"
              size="icon"
              aria-label="Next month"
              onClick={() => shift(1)}
            >
              <CaretRight size={14} />
            </Button>
          </div>
        }
      >
        <div className={styles.legend} aria-hidden="true">
          <span>
            <i className={styles.swatchBooking} />
            Confirmed stay
          </span>
          <span>
            <i className={styles.swatchManual} />
            Blocked
          </span>
          <span>
            <i className={styles.swatchImported} />
            Imported
          </span>
          <span>
            <i className={styles.swatchHold} />
            Request or offer awaiting an answer
          </span>
        </div>
        {status === "LoadingFirstPage" ? (
          <Empty title="Loading your calendar…" />
        ) : results.length === 0 ? (
          <Empty
            title="No rentals yet"
            action={
              <ActionLink href="/dashboard/landlord/listings">
                Manage listings
              </ActionLink>
            }
          >
            Publish a rental to see its stays here.
          </Empty>
        ) : (
          <div
            className={styles.timeline}
            role="region"
            aria-label={`Calendar for ${monthLabel}`}
            tabIndex={0}
          >
            <div
              className={styles.timelineGrid}
              style={{ ["--days" as string]: days }}
            >
              <div className={styles.corner} style={{ gridRow: 1 }}>
                Rental
              </div>
              {dates.map((date) => {
                const d = new Date(date);
                const weekday = d.getUTCDay();
                return (
                  <div
                    key={date}
                    className={styles.dayHead}
                    style={{ gridRow: 1 }}
                    data-today={date === today ? "" : undefined}
                    data-weekend={
                      weekday === 0 || weekday === 6 ? "" : undefined
                    }
                  >
                    {d.toLocaleDateString("en-US", {
                      weekday: "narrow",
                      timeZone: "UTC",
                    })}
                    <b>{d.getUTCDate()}</b>
                  </div>
                );
              })}
              {[...results]
                .sort(
                  (a, b) =>
                    Number(b.status === "active") -
                    Number(a.status === "active"),
                )
                .map((row, index) => {
                  const gridRow = index + 2;
                  const bars = barsFor(row);
                  const twoLanes = bars.some((bar) => bar.lane === 1);
                  return (
                    <Fragment key={row.listingId}>
                      <div className={styles.name} style={{ gridRow }}>
                        <Link
                          href={`/dashboard/landlord/listings/${row.listingId}/availability`}
                          title={row.title}
                        >
                          {row.title}
                        </Link>
                        <small>
                          {[row.unitName, row.city].filter(Boolean).join(" · ")}
                          {row.status !== "active" ? " · Not live" : ""}
                          {row.truncated ? " · Some entries hidden" : ""}
                        </small>
                      </div>
                      {dates.map((date) => {
                        const weekday = new Date(date).getUTCDay();
                        return (
                          <div
                            key={date}
                            className={styles.cell}
                            style={{
                              gridRow,
                              minHeight: twoLanes ? 78 : undefined,
                            }}
                            data-today={date === today ? "" : undefined}
                            data-weekend={
                              weekday === 0 || weekday === 6 ? "" : undefined
                            }
                          />
                        );
                      })}
                      <div className={styles.lane} style={{ gridRow }}>
                        {bars.map((bar) => {
                          const from = Math.max(bar.start, start);
                          const to = Math.min(bar.end, end);
                          if (to <= from) return null;
                          const position = {
                            left: `calc(var(--day) * ${(from - start) / DAY} + 2px)`,
                            width: `calc(var(--day) * ${(to - from) / DAY} - 4px)`,
                            top: bar.lane === 1 ? 44 : undefined,
                            height: bar.lane === 1 ? 24 : undefined,
                          };
                          const props = {
                            className: styles.bar,
                            style: position,
                            title: bar.title,
                            "data-source": bar.source,
                            "data-clipped-start":
                              bar.start < start ? "" : undefined,
                            "data-clipped-end": bar.end > end ? "" : undefined,
                          };
                          return bar.href ? (
                            <Link key={bar.key} href={bar.href} {...props}>
                              {bar.label}
                            </Link>
                          ) : (
                            <span key={bar.key} {...props}>
                              {bar.label}
                            </span>
                          );
                        })}
                      </div>
                    </Fragment>
                  );
                })}
            </div>
          </div>
        )}
        {(status === "CanLoadMore" || status === "LoadingMore") && (
          <div className="ds-widget-footer">
            <Button
              variant="secondary"
              disabled={status === "LoadingMore"}
              onClick={() => loadMore(12)}
            >
              <MotionText
                text={status === "LoadingMore" ? "Loading…" : "More rentals"}
              />
            </Button>
          </div>
        )}
      </Widget>
    </div>
  );
}

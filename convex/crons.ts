import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Booking lifecycle (ADR-004)
crons.interval("expire stale booking requests", { minutes: 15 }, internal.bookings.expireStale, {});
crons.interval("start stays", { hours: 1 }, internal.bookings.startStays, {});
crons.interval("complete stays", { hours: 1 }, internal.bookings.completeStays, {});
crons.interval("publish expired review windows", { hours: 1 }, internal.bookings.publishExpiredReviewWindows, {});

// Featured listing expiry (owned by listings.ts)
crons.interval("expire featured listings", { hours: 1 }, internal.listings.expireFeatured, {});

// Housekeeping
crons.interval("prune rate limit windows", { hours: 6 }, internal.maintenance.pruneRateLimits, {});

export default crons;

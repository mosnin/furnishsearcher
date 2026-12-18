import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    name: v.string(),
    email: v.string(),
    avatar: v.optional(v.string()),
    role: v.union(v.literal("tenant"), v.literal("landlord"), v.literal("admin")),
    createdAt: v.number(),
    // Extended profile fields
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    displayName: v.optional(v.string()),
    phone: v.optional(v.string()),
    phoneVerified: v.optional(v.boolean()),
    profilePhoto: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    zip: v.optional(v.string()),
    hometown: v.optional(v.string()),
    occupation: v.optional(v.string()),
    company: v.optional(v.string()),
    bio: v.optional(v.string()),
    petInfo: v.optional(v.string()),
    petPhoto: v.optional(v.string()),
    linkedinVerified: v.optional(v.boolean()),
    // Referral system
    referralCode: v.optional(v.string()),
    // Trust + lifecycle (server-set only)
    identityVerified: v.optional(v.boolean()),
    suspended: v.optional(v.boolean()),
    suspendedReason: v.optional(v.string()),
    onboarded: v.optional(v.boolean()),
    lastActiveAt: v.optional(v.number()),
    // Host performance, recomputed by bookings/messages
    responseRate: v.optional(v.number()), // 0..1
    responseTimeHours: v.optional(v.number()),
    // Notification preferences
    emailNotifications: v.optional(v.boolean()),
    languages: v.optional(v.array(v.string())),
  }).index("by_clerk_id", ["clerkId"])
    .index("by_referral_code", ["referralCode"])
    .index("by_email", ["email"])
    .index("by_role", ["role"])
    .index("by_created", ["createdAt"]),

  listings: defineTable({
    landlordId: v.id("users"),
    title: v.string(),
    description: v.string(),
    city: v.string(),
    state: v.string(),
    zip: v.string(),
    address: v.string(),
    price: v.number(),
    bedrooms: v.number(),
    bathrooms: v.number(),
    propertyType: v.string(),
    amenities: v.array(v.string()),
    photos: v.array(v.string()),
    petFriendly: v.boolean(),
    utilitiesIncluded: v.boolean(),
    parkingIncluded: v.boolean(),
    availableFrom: v.number(),
    minStay: v.number(),
    status: v.union(v.literal("active"), v.literal("inactive"), v.literal("pending"), v.literal("rejected")),
    createdAt: v.number(),
    views: v.number(),
    // Featured listing (paid boost via Creem.io)
    featured: v.optional(v.boolean()),
    featuredUntil: v.optional(v.number()),
    // Intent search (see lib/taxonomy.ts, lib/intent.ts, ADR-003)
    tags: v.optional(v.array(v.string())),
    searchText: v.optional(v.string()),
    // Geo (optional until geocoding is wired; map falls back to city centroid)
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
    // Host-facing stay terms (Airbnb parity)
    maxGuests: v.optional(v.number()),
    maxStay: v.optional(v.number()), // months
    securityDeposit: v.optional(v.number()),
    cleaningFee: v.optional(v.number()),
    cancellationPolicy: v.optional(
      v.union(v.literal("flexible"), v.literal("moderate"), v.literal("strict"))
    ),
    houseRules: v.optional(v.string()),
    // Revealed to guests only after a booking is confirmed
    checkInInstructions: v.optional(v.string()),
    // Moderation
    approvedAt: v.optional(v.number()),
    rejectionReason: v.optional(v.string()),
    alertsSentAt: v.optional(v.number()),
    updatedAt: v.optional(v.number()),
    // Denormalized from published reviews (written by reviews module)
    ratingAvg: v.optional(v.number()),
    ratingCount: v.optional(v.number()),
  })
    .index("by_landlord", ["landlordId"])
    .index("by_landlord_status", ["landlordId", "status"])
    .index("by_status", ["status"])
    .index("by_status_created", ["status", "createdAt"])
    .index("by_status_price", ["status", "price"])
    .index("by_status_state", ["status", "state"])
    .index("by_city_state", ["city", "state"])
    .index("by_status_city", ["status", "city"])
    .index("by_featured", ["featured", "featuredUntil"])
    .searchIndex("search_text", {
      searchField: "searchText",
      filterFields: ["status", "state", "propertyType"],
    }),

  // Daily view rollups. Keeps hot listing docs free of per-view writes so
  // search/featured subscriptions are not invalidated on every page view.
  listingViews: defineTable({
    listingId: v.id("listings"),
    day: v.string(), // YYYY-MM-DD (UTC)
    count: v.number(),
  })
    .index("by_listing_day", ["listingId", "day"]),

  // Mux-hosted listing video (ADR-006)
  listingVideos: defineTable({
    listingId: v.id("listings"),
    hostId: v.id("users"),
    muxUploadId: v.string(),
    muxAssetId: v.optional(v.string()),
    playbackId: v.optional(v.string()),
    status: v.union(
      v.literal("waiting_upload"),
      v.literal("processing"),
      v.literal("ready"),
      v.literal("errored")
    ),
    durationSec: v.optional(v.number()),
    aspectRatio: v.optional(v.string()),
    error: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_listing", ["listingId"])
    .index("by_upload", ["muxUploadId"])
    .index("by_asset", ["muxAssetId"]),

  savedListings: defineTable({
    tenantId: v.id("users"),
    listingId: v.id("listings"),
    savedAt: v.number(),
  })
    .index("by_tenant", ["tenantId"])
    .index("by_listing", ["listingId"])
    .index("by_tenant_listing", ["tenantId", "listingId"]),

  messages: defineTable({
    conversationId: v.string(),
    senderId: v.id("users"),
    receiverId: v.id("users"),
    listingId: v.id("listings"),
    content: v.string(),
    read: v.boolean(),
    createdAt: v.number(),
    // "text" = user message; "system" = booking lifecycle event rendered inline
    kind: v.optional(v.union(v.literal("text"), v.literal("system"))),
    bookingId: v.optional(v.id("bookings")),
  })
    .index("by_conversation", ["conversationId"])
    .index("by_receiver", ["receiverId"])
    .index("by_receiver_read", ["receiverId", "read"])
    .index("by_conversation_read", ["conversationId", "read"]),

  conversations: defineTable({
    listingId: v.id("listings"),
    tenantId: v.id("users"),
    landlordId: v.id("users"),
    lastMessage: v.string(),
    lastMessageAt: v.number(),
    tenantRead: v.boolean(),
    landlordRead: v.boolean(),
    // Stored copy of the derived conversation key used by messages.conversationId
    conversationKey: v.optional(v.string()),
    lastSenderId: v.optional(v.id("users")),
    activeBookingId: v.optional(v.id("bookings")),
    tenantArchived: v.optional(v.boolean()),
    landlordArchived: v.optional(v.boolean()),
  })
    .index("by_tenant", ["tenantId"])
    .index("by_landlord", ["landlordId"])
    .index("by_tenant_last", ["tenantId", "lastMessageAt"])
    .index("by_landlord_last", ["landlordId", "lastMessageAt"])
    .index("by_key", ["conversationKey"])
    .index("by_listing_tenant", ["listingId", "tenantId"]),

  reviews: defineTable({
    listingId: v.id("listings"),
    landlordId: v.id("users"),
    reviewerId: v.id("users"),
    rating: v.number(),
    comment: v.string(),
    createdAt: v.number(),
    // Verified-stay reviews (ADR-004). Legacy reviews have no bookingId.
    bookingId: v.optional(v.id("bookings")),
    // Category ratings 1..5
    cleanliness: v.optional(v.number()),
    accuracy: v.optional(v.number()),
    communication: v.optional(v.number()),
    location: v.optional(v.number()),
    value: v.optional(v.number()),
    // Blind reveal: hidden until both sides reviewed or the window closes
    published: v.optional(v.boolean()),
    hostResponse: v.optional(v.string()),
    hostResponseAt: v.optional(v.number()),
    hidden: v.optional(v.boolean()), // admin moderation
  })
    .index("by_booking", ["bookingId"])
    .index("by_listing", ["listingId"])
    .index("by_landlord", ["landlordId"])
    .index("by_reviewer", ["reviewerId"])
    .index("by_reviewer_listing", ["reviewerId", "listingId"]),

  savedSearches: defineTable({
    userId: v.id("users"),
    name: v.string(),
    location: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    maxPrice: v.optional(v.number()),
    bedrooms: v.optional(v.number()),
    propertyType: v.optional(v.string()),
    petFriendly: v.optional(v.boolean()),
    emailAlerts: v.optional(v.boolean()),
    createdAt: v.number(),
    // Intent search
    q: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    minPrice: v.optional(v.number()),
    lastAlertedAt: v.optional(v.number()),
  })
    .index("by_user", ["userId"])
    .index("by_alerts", ["emailAlerts"]),

  // Creem.io subscription plans
  subscriptions: defineTable({
    userId: v.id("users"),
    creemCustomerId: v.optional(v.string()),
    creemSubscriptionId: v.string(),
    creemProductId: v.string(),
    plan: v.union(
      v.literal("landlord_pro"),
      v.literal("landlord_premium"),
      v.literal("tenant_plus")
    ),
    status: v.union(
      v.literal("active"),
      v.literal("trialing"),
      v.literal("paused"),
      v.literal("canceled"),
      v.literal("expired")
    ),
    currentPeriodStart: v.number(),
    currentPeriodEnd: v.number(),
    cancelAtPeriodEnd: v.optional(v.boolean()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_creem_subscription", ["creemSubscriptionId"])
    .index("by_status", ["status"]),

  // One-time payments (featured listing boosts, security deposits, etc.)
  payments: defineTable({
    userId: v.id("users"),
    creemCustomerId: v.optional(v.string()),
    creemCheckoutId: v.string(),
    creemTransactionId: v.optional(v.string()),
    productId: v.string(),
    purpose: v.union(
      v.literal("feature_listing"),
      v.literal("subscription"),
      v.literal("security_deposit"),
      v.literal("other")
    ),
    listingId: v.optional(v.id("listings")),
    amountCents: v.number(),
    currency: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("completed"),
      v.literal("failed"),
      v.literal("refunded")
    ),
    metadata: v.optional(v.string()),
    createdAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index("by_user", ["userId"])
    .index("by_creem_checkout", ["creemCheckoutId"])
    .index("by_listing", ["listingId"])
    .index("by_status", ["status"]),

  // Raw webhook events for audit/replay protection
  webhookEvents: defineTable({
    source: v.string(),
    eventId: v.string(),
    eventType: v.string(),
    payload: v.string(),
    processedAt: v.number(),
  }).index("by_source_event", ["source", "eventId"]),

  housingRequests: defineTable({
    userId: v.id("users"),
    city: v.string(),
    state: v.string(),
    moveInDate: v.number(),
    duration: v.number(),
    maxBudget: v.number(),
    bedrooms: v.number(),
    petFriendly: v.boolean(),
    description: v.string(),
    status: v.union(v.literal("open"), v.literal("fulfilled"), v.literal("closed")),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_city_state", ["city", "state"])
    .index("by_status", ["status"]),

  // Landlord availability calendar blocks
  availabilityBlocks: defineTable({
    listingId: v.id("listings"),
    startDate: v.number(),
    endDate: v.number(),
    type: v.union(v.literal("unavailable"), v.literal("booked")),
    note: v.optional(v.string()),
    createdAt: v.number(),
    bookingId: v.optional(v.id("bookings")),
  })
    .index("by_booking", ["bookingId"])
    .index("by_listing", ["listingId"])
    .index("by_listing_start", ["listingId", "startDate"]),

  // Referral program
  referrals: defineTable({
    referrerId: v.id("users"),
    referralCode: v.string(),
    referredUserId: v.optional(v.id("users")),
    status: v.union(
      v.literal("code_created"),
      v.literal("signed_up"),
      v.literal("converted")
    ),
    createdAt: v.number(),
    convertedAt: v.optional(v.number()),
  })
    .index("by_referrer", ["referrerId"])
    .index("by_code", ["referralCode"])
    .index("by_referred_user", ["referredUserId"]),

  // ---------------------------------------------------------------------
  // Host <-> guest booking lifecycle (ADR-004)
  // ---------------------------------------------------------------------
  bookings: defineTable({
    listingId: v.id("listings"),
    guestId: v.id("users"),
    hostId: v.id("users"),
    conversationId: v.optional(v.id("conversations")),
    status: v.union(
      v.literal("requested"), // guest asked; host to respond
      v.literal("offered"), // host special offer; guest to accept
      v.literal("accepted"), // host accepted; guest to confirm
      v.literal("confirmed"), // reserved; dates blocked
      v.literal("active"), // stay in progress
      v.literal("completed"),
      v.literal("declined"),
      v.literal("withdrawn"),
      v.literal("cancelled"),
      v.literal("expired")
    ),
    checkIn: v.number(), // UTC midnight ms
    checkOut: v.number(),
    guests: v.number(),
    pets: v.boolean(),
    monthlyRate: v.number(),
    securityDeposit: v.optional(v.number()),
    cleaningFee: v.optional(v.number()),
    totalEstimate: v.number(),
    message: v.string(),
    hostNote: v.optional(v.string()),
    declineReason: v.optional(v.string()),
    cancelReason: v.optional(v.string()),
    cancelledBy: v.optional(v.union(v.literal("guest"), v.literal("host"), v.literal("admin"))),
    expiresAt: v.optional(v.number()),
    respondedAt: v.optional(v.number()),
    confirmedAt: v.optional(v.number()),
    guestReviewed: v.optional(v.boolean()),
    hostReviewed: v.optional(v.boolean()),
    reviewWindowEndsAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_guest", ["guestId", "createdAt"])
    .index("by_host", ["hostId", "createdAt"])
    .index("by_host_status", ["hostId", "status"])
    .index("by_guest_status", ["guestId", "status"])
    .index("by_listing", ["listingId"])
    .index("by_listing_status", ["listingId", "status"])
    .index("by_status_expires", ["status", "expiresAt"])
    .index("by_status_checkin", ["status", "checkIn"])
    .index("by_status_checkout", ["status", "checkOut"]),

  // Host reviews the guest after a completed stay (two-way reviews)
  guestReviews: defineTable({
    bookingId: v.id("bookings"),
    hostId: v.id("users"),
    guestId: v.id("users"),
    rating: v.number(),
    comment: v.string(),
    wouldHostAgain: v.optional(v.boolean()),
    published: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_booking", ["bookingId"])
    .index("by_guest", ["guestId"]),

  // Host saved replies for fast responses
  quickReplies: defineTable({
    userId: v.id("users"),
    title: v.string(),
    body: v.string(),
    createdAt: v.number(),
  }).index("by_user", ["userId"]),

  // In-app notifications (bell)
  notifications: defineTable({
    userId: v.id("users"),
    type: v.string(), // booking_requested, booking_accepted, message, listing_approved, ...
    title: v.string(),
    body: v.optional(v.string()),
    link: v.optional(v.string()),
    read: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_user", ["userId", "createdAt"])
    .index("by_user_read", ["userId", "read"]),

  // ---------------------------------------------------------------------
  // Growth, trust & safety, operations
  // ---------------------------------------------------------------------
  waitlist: defineTable({
    email: v.string(), // lowercased
    name: v.optional(v.string()),
    role: v.union(v.literal("guest"), v.literal("host"), v.literal("both")),
    city: v.optional(v.string()),
    source: v.optional(v.string()),
    referredBy: v.optional(v.string()),
    status: v.union(v.literal("waiting"), v.literal("invited"), v.literal("joined")),
    invitedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_status", ["status", "createdAt"])
    .index("by_created", ["createdAt"]),

  // Contact form, affiliate applications, press inquiries
  inbound: defineTable({
    kind: v.union(v.literal("contact"), v.literal("affiliate"), v.literal("press"), v.literal("newsletter")),
    name: v.optional(v.string()),
    email: v.string(),
    subject: v.optional(v.string()),
    message: v.optional(v.string()),
    meta: v.optional(v.string()), // JSON
    status: v.union(v.literal("new"), v.literal("handled")),
    createdAt: v.number(),
  })
    .index("by_kind_status", ["kind", "status"])
    .index("by_email", ["email"])
    .index("by_created", ["createdAt"]),

  // User-submitted reports for moderation
  reports: defineTable({
    reporterId: v.id("users"),
    targetType: v.union(v.literal("listing"), v.literal("user"), v.literal("message"), v.literal("review")),
    targetId: v.string(),
    reason: v.union(
      v.literal("scam"),
      v.literal("inaccurate"),
      v.literal("offensive"),
      v.literal("discrimination"),
      v.literal("safety"),
      v.literal("spam"),
      v.literal("other")
    ),
    details: v.optional(v.string()),
    status: v.union(v.literal("open"), v.literal("resolved"), v.literal("dismissed")),
    resolvedBy: v.optional(v.id("users")),
    resolution: v.optional(v.string()),
    createdAt: v.number(),
    resolvedAt: v.optional(v.number()),
  })
    .index("by_status", ["status", "createdAt"])
    .index("by_target", ["targetType", "targetId"]),

  // Privileged-action audit trail (ADR-002, ADR-008)
  auditLog: defineTable({
    actorId: v.optional(v.id("users")),
    action: v.string(),
    targetTable: v.string(),
    targetId: v.string(),
    detail: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_created", ["createdAt"])
    .index("by_target", ["targetTable", "targetId"]),

  // Fixed-window rate limiter (convex/lib/rateLimit.ts)
  rateLimits: defineTable({
    key: v.string(),
    windowStart: v.number(),
    count: v.number(),
  })
    .index("by_key", ["key"])
    .index("by_window", ["windowStart"]),
});

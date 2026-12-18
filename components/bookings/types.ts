/**
 * Props-level shapes for booking/messaging presentational components.
 * They are structural subsets of what convex/bookings.ts, messages.ts and reviews.ts
 * return, so server rows can be passed straight in and fixtures stay small.
 */

export type BookingStatus =
  | "requested"
  | "offered"
  | "accepted"
  | "confirmed"
  | "active"
  | "completed"
  | "declined"
  | "withdrawn"
  | "cancelled"
  | "expired";

export type BookingAction = "accept" | "decline" | "cancel" | "confirm" | "withdraw" | "review";

export type PartyRole = "guest" | "host" | "admin";

export interface PublicUserLite {
  _id: string;
  name: string;
  avatar?: string;
  city?: string;
  state?: string;
  occupation?: string;
  bio?: string;
  createdAt?: number;
  phoneVerified?: boolean;
  identityVerified?: boolean;
  linkedinVerified?: boolean;
  responseRate?: number;
  responseTimeHours?: number;
}

export interface ListingCardLite {
  _id: string;
  title: string;
  city: string;
  state: string;
  photo: string | null;
  price?: number;
  propertyType?: string;
}

export interface BookingLite {
  _id: string;
  status: BookingStatus;
  checkIn: number;
  checkOut: number;
  guests: number;
  pets: boolean;
  monthlyRate: number;
  securityDeposit?: number;
  cleaningFee?: number;
  totalEstimate: number;
  message: string;
  hostNote?: string;
  declineReason?: string;
  cancelReason?: string;
  cancelledBy?: "guest" | "host" | "admin";
  expiresAt?: number;
  respondedAt?: number;
  confirmedAt?: number;
  reviewWindowEndsAt?: number;
  guestReviewed?: boolean;
  hostReviewed?: boolean;
  createdAt: number;
  conversationId?: string;
  listing: ListingCardLite | null;
  host?: PublicUserLite | null;
  guest?: PublicUserLite | null;
  actions: BookingAction[];
}

export interface GuestReputationLite {
  count: number;
  average: number;
  wouldHostAgainRate: number | null;
}

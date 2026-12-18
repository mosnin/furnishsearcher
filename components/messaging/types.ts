import type { BookingStatus, ListingCardLite, PublicUserLite } from "@/components/bookings/types";

/** Structural subset of api.messages.list / get rows. */
export interface ConversationLite {
  _id: string;
  listingId: string;
  myRole: "guest" | "host";
  lastMessage: string;
  lastMessageAt: number;
  lastSenderId?: string;
  unread: boolean;
  archived: boolean;
  listing: ListingCardLite | null;
  otherUser: PublicUserLite | null;
  activeBooking: {
    _id: string;
    status: BookingStatus;
    checkIn: number;
    checkOut: number;
    monthlyRate: number;
    totalEstimate: number;
    expiresAt?: number;
  } | null;
}

/** Structural subset of api.messages.getMessages rows, plus local send state. */
export interface MessageLite {
  _id: string;
  senderId: string;
  content: string;
  createdAt: number;
  read: boolean;
  kind: "text" | "system";
  bookingId?: string;
  mine: boolean;
  /** Local only: optimistic message waiting for the server. */
  pending?: boolean;
  /** Local only: send failed; offer retry. */
  failed?: boolean;
}

export const MESSAGE_MAX = 4000;

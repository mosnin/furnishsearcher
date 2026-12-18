import type { HostCardData } from "./listing-sections";

/** Shape of api.listings.getById (structural, so fixtures and the gallery can build one). */
export interface ListingDetail {
  _id: string;
  title: string;
  description: string;
  city: string;
  state: string;
  zip?: string;
  price: number;
  bedrooms: number;
  bathrooms: number;
  propertyType: string;
  photos: string[];
  amenities: string[];
  tags: string[];
  petFriendly: boolean;
  utilitiesIncluded: boolean;
  parkingIncluded: boolean;
  featured?: boolean;
  lat?: number;
  lng?: number;
  ratingAvg?: number;
  ratingCount: number;
  minStay: number;
  maxStay?: number;
  maxGuests?: number;
  availableFrom: number;
  securityDeposit?: number;
  cleaningFee?: number;
  cancellationPolicy?: "flexible" | "moderate" | "strict";
  houseRules?: string;
  status: string;
  createdAt?: number;
  address?: string;
  checkInInstructions?: string;
  landlordId: string;
  host: HostCardData | null;
  video: { playbackId: string; aspectRatio?: string | number; durationSec?: number } | null;
  viewer: { isOwner: boolean; isAdmin: boolean; canSeeAddress: boolean };
}

export interface ListingReview {
  _id: string;
  rating: number;
  comment: string;
  createdAt: number;
  verifiedStay?: boolean;
  cleanliness?: number;
  accuracy?: number;
  communication?: number;
  location?: number;
  value?: number;
  hostResponse?: string;
  hostResponseAt?: number;
  reviewer: { name: string; avatar?: string } | null;
}

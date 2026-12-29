"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  parseSearchParams,
  searchParams,
  type SearchFilters,
} from "@/lib/search";

const key = "getaway.destination.v1";
const changed = "getaway:destination";

function subscribe(callback: () => void) {
  window.addEventListener(changed, callback);
  return () => window.removeEventListener(changed, callback);
}

function read() {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

// Remember filters only for this tab. No location permission, cross-device
// tracking, or persistence of the raw text entered into the search box.
export function rememberDestination(filters: SearchFilters | null) {
  try {
    if (
      filters &&
      !filters.propertyId &&
      !filters.propertyGroupId &&
      (filters.city || filters.state || filters.location)
    ) {
      const {
        mapBounds,
        nearLatitude,
        nearLongitude,
        radiusMiles,
        nearLabel,
        ...area
      } = filters;
      sessionStorage.setItem(key, searchParams(area).toString());
    } else {
      sessionStorage.removeItem(key);
    }
    window.dispatchEvent(new Event(changed));
  } catch {
    // Private browsing can disable storage. Searching still works.
  }
}

export function useRecentDestination() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  return useMemo(() => {
    if (raw === null) return undefined;
    if (!raw) return null;
    try {
      return parseSearchParams(new URLSearchParams(raw));
    } catch {
      return null;
    }
  }, [raw]);
}

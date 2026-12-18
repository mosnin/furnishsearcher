"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Cookie } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type ConsentChoice = "necessary" | "all";

export const CONSENT_STORAGE_KEY = "cookie_consent";
export const CONSENT_COOKIE = "cookie_consent";
const CONSENT_VERSION = 1;
const MAX_AGE = 60 * 60 * 24 * 180; // 180 days

interface StoredConsent {
  choice: ConsentChoice;
  version: number;
  at: number;
  gpc?: boolean;
}

function globalPrivacyControl(): boolean {
  return typeof navigator !== "undefined" && (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

function readConsent(): StoredConsent | null {
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredConsent;
    return parsed.version === CONSENT_VERSION ? parsed : null;
  } catch {
    return null;
  }
}

function writeConsent(choice: ConsentChoice, gpc = false) {
  const value: StoredConsent = { choice, version: CONSENT_VERSION, at: Date.now(), gpc };
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* storage disabled: the cookie below still records the choice */
  }
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${choice}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${secure}`;
  window.dispatchEvent(new CustomEvent("cookie-consent", { detail: value }));
}

/**
 * Current consent for optional (non-essential) technologies. Returns false
 * until the visitor accepts, and always false when Global Privacy Control is on.
 */
export function hasOptionalConsent(): boolean {
  if (typeof window === "undefined" || globalPrivacyControl()) return false;
  return readConsent()?.choice === "all";
}

/** Reopen the banner from anywhere (e.g. a "Cookie settings" link). */
export function openCookieSettings() {
  window.dispatchEvent(new Event("cookie-consent:open"));
}

/**
 * Small bottom banner: "Necessary only" or "Accept all". The choice is stored
 * in localStorage and a first-party cookie. Global Privacy Control is treated
 * as a refusal of optional cookies and the banner is not shown.
 * Mount once, in the root layout.
 */
export function CookieConsent({ forceOpen = false, className }: { forceOpen?: boolean; className?: string }) {
  const [open, setOpen] = useState(forceOpen);
  const regionRef = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef(false);

  useEffect(() => {
    if (forceOpen) return;
    const existing = readConsent();
    if (globalPrivacyControl()) {
      if (existing?.choice !== "necessary") writeConsent("necessary", true);
      return;
    }
    if (!existing) {
      const t = window.setTimeout(() => setOpen(true), 600);
      return () => window.clearTimeout(t);
    }
  }, [forceOpen]);

  useEffect(() => {
    const reopen = () => {
      focusOnOpen.current = true;
      setOpen(true);
    };
    window.addEventListener("cookie-consent:open", reopen);
    return () => window.removeEventListener("cookie-consent:open", reopen);
  }, []);

  useEffect(() => {
    if (open && focusOnOpen.current) {
      focusOnOpen.current = false;
      regionRef.current?.focus();
    }
  }, [open]);

  if (!open) return null;

  const choose = (choice: ConsentChoice) => {
    if (!forceOpen) writeConsent(choice);
    setOpen(false);
  };

  return (
    <div
      ref={regionRef}
      tabIndex={-1}
      role="region"
      aria-label="Cookie preferences"
      className={cn(
        "chip-in fixed inset-x-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring bottom-3 z-[70] mx-auto max-w-xl rounded-xl border border-border bg-card p-4 shadow-lg sm:inset-x-auto sm:left-4 sm:p-5",
        forceOpen && "static inset-auto",
        className
      )}
    >
      <div className="flex gap-3">
        <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary sm:flex">
          <Cookie className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Cookies on this site</p>
          <p className="mt-1 text-sm text-muted-foreground">
            We use strictly necessary cookies to sign you in and keep the site secure. Optional cookies are used only with your
            permission. Read our{" "}
            <Link href="/cookies" className="font-medium text-foreground underline underline-offset-2">
              Cookie Policy
            </Link>
            .
          </p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" onClick={() => choose("necessary")} className="press h-11 sm:h-10">
              Necessary only
            </Button>
            <Button onClick={() => choose("all")} className="press h-11 sm:h-10">
              Accept all
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CookieConsent;

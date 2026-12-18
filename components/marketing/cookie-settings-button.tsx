"use client";

import { openCookieSettings } from "@/components/cookie-consent";
import { Button } from "@/components/ui/button";

/** Reopens the cookie consent banner (used on the Cookie Policy page). */
export function CookieSettingsButton() {
  return (
    <Button type="button" variant="outline" onClick={openCookieSettings} className="press h-11 sm:h-10">
      Change cookie settings
    </Button>
  );
}

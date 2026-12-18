"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type TurnstileApi = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/** Whether Turnstile is configured. When it is not, the server does not ask for it. */
export const turnstileEnabled = Boolean(SITE_KEY);

/**
 * Fetch options carrying a Turnstile token for Better Auth's captcha check. Every
 * client call to a captcha endpoint (`/sign-up/email`, `/sign-in/email`,
 * `/email-otp/send-verification-otp`; see convex/auth.ts) must pass these.
 */
export function captchaHeaders(token: string | null, enabled = turnstileEnabled) {
  return enabled && token ? { headers: { "x-captcha-response": token } } : {};
}

/**
 * Cloudflare Turnstile, loaded only when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set
 * (the matching TURNSTILE_SECRET_KEY turns on Better Auth's captcha check).
 * Renders nothing otherwise. A token is single use: change `resetKey` after each
 * request that consumed one to get a fresh token.
 */
export function Turnstile({
  onToken,
  resetKey = 0,
  className,
}: {
  onToken: (token: string | null) => void;
  resetKey?: number;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const callback = useRef(onToken);
  const [ready, setReady] = useState(
    () => typeof window !== "undefined" && Boolean(window.turnstile),
  );
  useEffect(() => {
    callback.current = onToken;
  }, [onToken]);

  useEffect(() => {
    const api = window.turnstile;
    if (!SITE_KEY || !ready || !api || !container.current) return;
    widget.current = api.render(container.current, {
      sitekey: SITE_KEY,
      appearance: "interaction-only",
      callback: (token: string) => callback.current(token),
      "expired-callback": () => callback.current(null),
      "error-callback": () => callback.current(null),
    });
    return () => {
      if (widget.current) api.remove(widget.current);
      widget.current = null;
    };
  }, [ready]);

  useEffect(() => {
    if (resetKey && widget.current) {
      callback.current(null);
      window.turnstile?.reset(widget.current);
    }
  }, [resetKey]);

  if (!SITE_KEY) return null;
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setReady(true)}
      />
      <div ref={container} className={className} />
    </>
  );
}

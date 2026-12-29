"use client";

import { useEffect } from "react";
import { useWebHaptics } from "web-haptics/react";

const confirmation = "getaway:haptic-confirmed";

// Only dispatch after the server accepts an action. Browsers without a
// haptic device can still complete the action, including in private mode.
export function confirmTouch() {
  window.dispatchEvent(new Event(confirmation));
}

export function TouchFeedback() {
  const { trigger } = useWebHaptics();
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = window.matchMedia("(any-pointer: coarse)");
    let touchedAt = -Infinity;
    let lastPulse = -Infinity;
    const onPointer = (event: PointerEvent) => {
      touchedAt = event.pointerType === "touch" ? performance.now() : -Infinity;
    };
    function tap(event: MouseEvent) {
      if (!event.isTrusted || event.detail === 0 || reduced.matches || !coarse.matches ||
          performance.now() - touchedAt > 1200 || !(event.target instanceof Element)) return;
      const control = event.target.closest(
        'button, a[href], summary, [role="tab"], [role="option"], [role="menuitem"], [role="switch"], input:is([type=radio],[type=checkbox])',
      );
      if (!control || control.matches(":disabled, [aria-disabled=true], [inert], [data-haptics=off]")) return;
      if (performance.now() - lastPulse < 55) return;
      lastPulse = performance.now();
      const select = control.matches('[role="tab"], [role="option"], [role="switch"], input, .w-icon-button, .getaway-tabs a, .swiper-pagination-bullet');
      void trigger(select ? "selection" : "light")?.catch(() => {});
    }
    function confirmed() {
      if (!reduced.matches && coarse.matches && performance.now() - touchedAt < 12000) {
        void trigger([{ duration: 30 }, { delay: 60, duration: 40, intensity: 1 }])?.catch(() => {});
      }
    }
    document.addEventListener("pointerdown", onPointer, { capture: true, passive: true });
    document.addEventListener("click", tap, true);
    window.addEventListener(confirmation, confirmed);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("click", tap, true);
      window.removeEventListener(confirmation, confirmed);
    };
  }, [trigger]);
  return null;
}

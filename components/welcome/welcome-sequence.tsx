"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { Brand } from "@/components/brand";
import { prepareChime, useWelcomeChime } from "./welcome-chime";
import { unlockSound } from "@/components/sounds/react-bits-sound";

const WelcomePlayer = dynamic(
  () => import("./welcome-player").then(m => m.WelcomePlayer),
  { ssr: false, loading: () => <Brand size={42} /> },
);

// Safari requires a gesture for Web Audio. Prepare the player in parallel
// with account creation, without making auth depend on media or downloads.
export function prepareWelcome() {
  unlockSound();
  void prepareChime();
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  void import("./welcome-player").then(m => m.prepareMedia()).catch(() => undefined);
}

export function WelcomeSequence({ onFinish }: { onFinish: () => void }) {
  const [visible, setVisible] = useState(false);
  const [started, setStarted] = useState(false);
  const [reduced, setReduced] = useState(false);
  const onStart = useCallback(() => setStarted(true), []);
  useWelcomeChime(started || (reduced && visible));
  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const sync = () => setVisible(document.visibilityState === "visible");
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  useEffect(() => {
    if (!visible) return;
    // Separate load and playback limits so a slow chunk cannot use up the film.
    const timeout = reduced ? 6500 : started ? 9200 : 10000;
    const timer = window.setTimeout(onFinish, timeout);
    return () => window.clearTimeout(timer);
  }, [started, visible, reduced, onFinish]);

  return (
    <section className="getaway-welcome" role="status" aria-label="Welcome to Getaway">
      {reduced ? (
        <div className="getaway-welcome-still" data-welcome="reduced">
          <img src="/homes/1643383.jpg" alt="" width={132} height={132} />
          <Brand size={42} />
        </div>
      ) : visible || started ? (
        <WelcomePlayer visible={visible} onStart={onStart} onFinish={onFinish} />
      ) : <Brand size={42} />}
    </section>
  );
}

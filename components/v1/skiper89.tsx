"use client";

import NumberFlow from "@number-flow/react";
import {
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
} from "motion/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Skiper UI 89 · https://skiper-ui.com/registry/skiper89.json

const Skiper89 = () => {
  const { scrollYProgress } = useScroll();
  const bounds = useRef<HTMLDivElement>(null);
  const [dock, setDock] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 760px)");
    const update = () => setDock(mobile.matches ? document.getElementById("getaway-reading-slot") : null);
    update();
    mobile.addEventListener("change", update);
    return () => mobile.removeEventListener("change", update);
  }, []);
  const [progressPercent, setProgressPercent] = useState(0);

  const clampedProgress = useTransform(scrollYProgress, (value) =>
    Math.min(Math.max(value, 0), 1),
  );
  const progressAsPercent = useTransform(clampedProgress, (value) =>
    Math.round(value * 100),
  );

  useMotionValueEvent(progressAsPercent, "change", (value) => {
    setProgressPercent(value);
  });

  const svgRadius = 18;
  const circumference = 2 * Math.PI * svgRadius;

  const indicator = (
    <motion.div
      className="getaway-reading-ring"
      role="progressbar" aria-label="Reading progress"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent}
      drag={!dock} dragMomentum={false} dragConstraints={bounds} dragElastic={0}
    >
      <NumberFlow value={progressPercent} suffix="%" aria-hidden />
      <svg viewBox="0 0 48 48" role="presentation">
        <circle cx="24" cy="24" r={svgRadius} stroke="currentColor" strokeWidth="3" opacity=".12" fill="none" />
        <motion.circle
          cx="24" cy="24" r={svgRadius} stroke="currentColor" strokeWidth="3" fill="none"
          strokeLinecap="round" strokeDasharray={circumference}
          style={{ pathLength: clampedProgress, rotate: -90, transformOrigin: "50% 50%" }}
        />
      </svg>
    </motion.div>
  );
  return dock ? createPortal(indicator, dock) : (
    <div className="getaway-reading-bounds" ref={bounds}>{indicator}</div>
  );
};

export { Skiper89 };

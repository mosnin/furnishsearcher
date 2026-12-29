"use client";

import { AbsoluteFill, Sequence, interpolate, useCurrentFrame } from "remotion";
import { PickerCommit } from "@/components/snap-cn/picker-commit";
import { LogoCollapse } from "@/components/snap-cn/logo-collapse";

export const film = { width: 1424, height: 796, fps: 30, durationInFrames: 195 };
export const shots = ["1643383", "1454806", "1571459", "2102587", "259588", "1648776"]
  .map(id => "/homes/" + id + ".jpg");
export const places = [
  { label: "Cape Town", photo: "/destinations/cape-town.jpg", hue: "#fcbc70" },
  { label: "Rio de Janeiro", photo: "/destinations/rio.jpg", hue: "#eb7d4c" },
  { label: "Vancouver", photo: "/destinations/vancouver.jpg", hue: "#aec3fe" },
  { label: "Sydney", photo: "/destinations/sydney.jpg", hue: "#43cebb" },
  { label: "Tokyo", photo: "/destinations/tokyo.jpg", hue: "#ffb2cc" },
  { label: "Lisbon", photo: "/destinations/lisbon.jpg", hue: "#91ccfc" },
  { label: "Your next getaway", photo: "/destinations/bali.jpg", hue: "#79d4ff" },
];
const theme = { background: "transparent", foreground: "#111a20", primary: "#ffffff", muted: "#ffffff" };
// Let the live Aceternity canvas in the onboarding shell show through both scenes.
const clear = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/%3E';
const cut = 96;

export function GetawayWelcome() {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 5, film.durationInFrames - 8, film.durationInFrames - 1], [0, 1, 1, 0]);
  return (
    <AbsoluteFill style={{ opacity }}>
      <Sequence durationInFrames={cut} name="Picker Commit">
        <PickerCommit items={places} cta="Welcome" speed={0.87} theme={theme}
          fontFamily="Getaway" backdrop={clear} />
      </Sequence>
      <Sequence from={cut} name="Logo Collapse">
        <AbsoluteFill style={{ transform: "scale(1.34)" }}>
          <LogoCollapse images={shots.join("|")} sizes="0.42,0.395,0.35,0.30,0.255,0.195"
            holds="12,11,10,9,8,6" mark="/brand/getaway-mark.svg" accent="#245876"
            wordmark={<span style={{ display: "block", width: "3.6em", height: "1em",
              background: "center / contain no-repeat url(/brand/getaway-wordmark.svg)" }} />}
            fontFamily="Getaway" theme={theme} />
        </AbsoluteFill>
      </Sequence>
    </AbsoluteFill>
  );
}

"use client";

import { useState } from "react";
import { Avatar, type AvatarProps } from "@/components/arc/avatar/avatar";
import { Person } from "@/components/icons";

// The unchanged orb from UIArc's Avatar demo, hosted locally for first paint.
const orb = "/avatars/ava-mitchell-96.webp";

export function ProfileAvatar({ src, ...props }: AvatarProps) {
  const [failed, setFailed] = useState<string>();
  const photo = src && src !== failed ? src : undefined;
  return (
    <span
      className="getaway-avatar"
      data-avatar={photo ? "photo" : "default"}
      onErrorCapture={() => { if (photo) setFailed(photo); }}
    >
      <Avatar {...props} src={photo || orb} />
      {!photo && <Person animate="none" aria-hidden />}
    </span>
  );
}

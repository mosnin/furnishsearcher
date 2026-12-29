import { ProfileAvatar } from "@/components/profile-avatar";
import type { ReactNode } from "react";
import { SealCheck } from "@/components/icons";

const memberSince = (ms: number) =>
  new Date(ms).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

/**
 * Identity block for public owner and traveler profiles: photo or default avatar,
 * role label, name, facts, verification and anything extra (badges).
 */
export function ProfileIdentity({
  role,
  name,
  photo,
  facts,
  createdAt,
  verified,
  children,
}: {
  role: string;
  name: string;
  photo?: string | null;
  facts: (string | null | undefined | false)[];
  createdAt?: number;
  verified?: string | null;
  children?: ReactNode;
}) {
  const line = [
    ...facts.filter((fact): fact is string => !!fact),
    ...(createdAt ? [`Member since ${memberSince(createdAt)}`] : []),
  ];
  return (
    <header className="w-profile-identity">
      <div className="w-profile-avatar" aria-hidden={!photo}>
        <ProfileAvatar name={name} src={photo ?? undefined} size="xl" />
      </div>
      <div className="w-profile-copy">
        <p className="w-profile-role">{role}</p>
        <h1>{name}</h1>
        {line.length > 0 && (
          <p className="w-property-fact-line">
            {line.map((fact, i) => (
              <span key={fact} className="w-profile-fact">
                {i > 0 && <span aria-hidden>·</span>}
                {fact}
              </span>
            ))}
          </p>
        )}
        {verified && (
          <p className="w-profile-verified">
            <SealCheck size={16} aria-hidden />
            {verified}
          </p>
        )}
        {children}
      </div>
    </header>
  );
}

/** Skeleton for the identity block and two sections. */
export function ProfileSkeleton({ label }: { label: string }) {
  return (
    <div className="w-profile-skeleton" role="status" aria-label={label}>
      <div className="w-profile-identity" aria-hidden>
        <span className="w-profile-avatar t-skeleton" />
        <div className="w-profile-copy">
          <span
            className="w-skeleton-block t-skeleton"
            style={{ width: 110, height: 13 }}
          />
          <span
            className="w-skeleton-block t-skeleton"
            style={{ width: 240, height: 30, marginTop: 10 }}
          />
          <span
            className="w-skeleton-block t-skeleton"
            style={{ width: 280, height: 15, marginTop: 14 }}
          />
        </div>
      </div>
      <div className="w-property-section" aria-hidden>
        <span
          className="w-skeleton-block t-skeleton"
          style={{ width: 160, height: 22 }}
        />
        <span
          className="w-skeleton-block t-skeleton"
          style={{ height: 14, marginTop: 22 }}
        />
        <span
          className="w-skeleton-block t-skeleton"
          style={{ width: "64%", height: 14, marginTop: 10 }}
        />
      </div>
    </div>
  );
}

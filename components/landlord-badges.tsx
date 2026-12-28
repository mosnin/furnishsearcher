import {
  Clock,
  Medal,
  ShieldCheck,
  Star,
  type Icon,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

interface LandlordBadgesProps {
  averageRating: number;
  reviewCount: number;
  memberSinceMs: number;
  className?: string;
}

const MONTH = 1000 * 60 * 60 * 24 * 30;

/**
 * Host recognition earned from published reviews and account age. Each badge
 * states its rule in its tooltip, so nothing is implied beyond the data.
 */
export function LandlordBadges({
  averageRating,
  reviewCount,
  memberSinceMs,
  className,
}: LandlordBadgesProps) {
  const ageMonths = (Date.now() - memberSinceMs) / MONTH;
  const badges: { label: string; rule: string; icon: Icon; earned: boolean }[] =
    [
      {
        label: "Top rated",
        rule: "Average rating of 4.5 or more from at least 5 reviews",
        icon: Star,
        earned: averageRating >= 4.5 && reviewCount >= 5,
      },
      {
        label: "5-star owner",
        rule: "Perfect 5.0 average rating from at least 3 reviews",
        icon: Medal,
        earned: averageRating === 5 && reviewCount >= 3,
      },
      {
        label: "Trusted owner",
        rule: "Member for at least 6 months with published reviews",
        icon: ShieldCheck,
        earned: ageMonths >= 6 && reviewCount >= 1,
      },
      {
        label: "Established",
        rule: "Getaway member for more than a year",
        icon: Clock,
        earned: ageMonths >= 12,
      },
    ];
  const earned = badges.filter((badge) => badge.earned);
  if (!earned.length) return null;
  return (
    <ul
      className={cn("w-host-badges", className)}
      aria-label="Owner recognition"
    >
      {earned.map(({ label, rule, icon: BadgeIcon }) => (
        <li key={label} title={rule}>
          <BadgeIcon size={13} weight="fill" aria-hidden />
          {label}
          <span className="sr-only">: {rule}</span>
        </li>
      ))}
    </ul>
  );
}

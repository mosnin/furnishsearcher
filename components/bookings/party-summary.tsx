import { BadgeCheck, Briefcase, MapPin, Star } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { PersonAvatar } from "./media";
import type { GuestReputationLite, PublicUserLite } from "./types";

/** Compact person summary used in request cards, booking detail and thread headers. */
export function PartySummary({
  user,
  label,
  reputation,
  online,
  size = "md",
  className,
}: {
  user: PublicUserLite | null | undefined;
  /** e.g. "Guest" / "Your host" */
  label?: string;
  reputation?: GuestReputationLite | null;
  online?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  if (!user) {
    return (
      <div className={cn("flex items-center gap-3", className)}>
        <PersonAvatar name="?" size={size} />
        <p className="text-sm text-muted-foreground">Account unavailable</p>
      </div>
    );
  }
  const verified = user.identityVerified || user.phoneVerified;
  const place = [user.city, user.state].filter(Boolean).join(", ");
  return (
    <div className={cn("flex min-w-0 items-start gap-3", className)}>
      <PersonAvatar name={user.name} src={user.avatar} size={size} online={online} />
      <div className="min-w-0 flex-1">
        {label && <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>}
        <p className="flex items-center gap-1 truncate text-[15px] font-semibold text-foreground">
          <span className="truncate">{user.name}</span>
          {verified && (
            <BadgeCheck className="h-4 w-4 shrink-0 text-primary" aria-label={user.identityVerified ? "Identity verified" : "Phone verified"} />
          )}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          {user.occupation && (
            <span className="inline-flex items-center gap-1">
              <Briefcase className="h-3 w-3" aria-hidden />
              {user.occupation}
            </span>
          )}
          {place && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" aria-hidden />
              {place}
            </span>
          )}
          {user.createdAt && <span>Member since {format(user.createdAt, "MMM yyyy")}</span>}
        </div>
        {reputation !== undefined && (
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            {reputation && reputation.count > 0 ? (
              <>
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <Star className="h-3 w-3 fill-current text-warning" aria-hidden />
                  {reputation.average.toFixed(1)}
                  <span className="font-normal text-muted-foreground">
                    ({reputation.count} host review{reputation.count === 1 ? "" : "s"})
                  </span>
                </span>
                {reputation.wouldHostAgainRate !== null && (
                  <span>{Math.round(reputation.wouldHostAgainRate * 100)}% of hosts would host again</span>
                )}
              </>
            ) : (
              <span>No host reviews yet</span>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

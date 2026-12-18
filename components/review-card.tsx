import { BadgeCheck, MessageSquareReply } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { StarRating } from "@/components/star-rating";
import { formatDate } from "@/lib/utils";
import { cn } from "@/lib/utils";

export interface ReviewCardProps {
  rating: number;
  comment: string;
  reviewerName: string;
  reviewerAvatar?: string | null;
  createdAt: number;
  listingTitle?: string;
  /** Review is tied to a completed booking. */
  verifiedStay?: boolean;
  hostResponse?: string | null;
  hostResponseAt?: number | null;
  hostName?: string;
  className?: string;
}

function initials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function ReviewCard({
  rating,
  comment,
  reviewerName,
  reviewerAvatar,
  createdAt,
  listingTitle,
  verifiedStay,
  hostResponse,
  hostResponseAt,
  hostName,
  className,
}: ReviewCardProps) {
  return (
    <article className={cn("flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-sm", className)}>
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar className="h-10 w-10 shrink-0">
            {reviewerAvatar && <AvatarImage src={reviewerAvatar} alt="" />}
            <AvatarFallback className="bg-secondary text-xs font-semibold text-secondary-foreground">{initials(reviewerName)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{reviewerName}</p>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              <time dateTime={new Date(createdAt).toISOString()}>{formatDate(createdAt)}</time>
              {verifiedStay && (
                <span className="inline-flex items-center gap-1 text-success">
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Verified stay
                </span>
              )}
            </p>
          </div>
        </div>
        <StarRating rating={rating} size="sm" showNumeric={false} className="shrink-0" />
      </header>

      <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/90">{comment}</p>

      {listingTitle && <p className="truncate text-xs text-muted-foreground">Stayed at {listingTitle}</p>}

      {hostResponse && (
        <div className="rounded-lg bg-secondary p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <MessageSquareReply className="h-3.5 w-3.5" aria-hidden="true" />
            Response from {hostName ?? "the host"}
            {hostResponseAt ? <span className="font-normal text-muted-foreground"> · {formatDate(hostResponseAt)}</span> : null}
          </p>
          <p className="mt-1 whitespace-pre-line text-sm text-foreground/90">{hostResponse}</p>
        </div>
      )}
    </article>
  );
}

export default ReviewCard;

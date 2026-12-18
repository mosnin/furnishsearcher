"use client";
import { useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  MAX_LISTING_TAGS,
  TAG_GROUPS,
  sanitizeTags,
  tagsInGroup,
} from "@/lib/taxonomy";
import { errorMessage } from "@/lib/errors";
import { CheckField, Status, Widget } from "@/components/ui-system/primitives";

/**
 * Owner-chosen search tags for one listing, for the landlord listing editor
 * (a dashboard surface, so it is built from the ds-* primitives). Each change
 * saves itself through listings.setTags (owner or admin only); tags never send
 * a listing back to review. Renters find these through intent search
 * ("rustic winter cabin in Arizona").
 */
export function ListingTagPicker({
  listingId,
  initialTags = [],
}: {
  listingId: Id<"listings">;
  initialTags?: readonly string[];
}) {
  const setTags = useMutation(api.listings.setTags);
  const [tags, setLocal] = useState(() => sanitizeTags([...initialTags]));
  const [status, setStatus] = useState<{
    tone: "neutral" | "positive" | "critical";
    text: string;
  } | null>(null);
  const saved = useRef(tags),
    latest = useRef(0);
  async function toggle(id: string, on: boolean) {
    const next = on ? [...tags, id] : tags.filter((t) => t !== id);
    if (next.length > MAX_LISTING_TAGS) {
      setStatus({
        tone: "critical",
        text: `Choose at most ${MAX_LISTING_TAGS} tags.`,
      });
      return;
    }
    const ordered = sanitizeTags(next),
      request = ++latest.current;
    setLocal(ordered);
    setStatus({ tone: "neutral", text: "Saving…" });
    try {
      const result = await setTags({ id: listingId, tags: ordered });
      saved.current = result;
      if (request === latest.current) {
        setLocal(result);
        setStatus({ tone: "positive", text: "Saved" });
      }
    } catch (e) {
      if (request === latest.current) {
        setLocal(saved.current);
        setStatus({
          tone: "critical",
          text: errorMessage(e, "Could not save tags. Try again."),
        });
      }
    }
  }
  return (
    <Widget
      title="Search tags"
      description={`Pick what describes this place so renters find it when they search in their own words. ${tags.length} of ${MAX_LISTING_TAGS} chosen.`}
      action={
        <span role={status?.tone === "critical" ? "alert" : "status"}>
          {status && <Status tone={status.tone}>{status.text}</Status>}
        </span>
      }
    >
      <div className="ds-widget-body grid gap-4">
        {TAG_GROUPS.map((group) => (
          <fieldset key={group.id} className="ds-field">
            <legend className="mb-2">{group.label}</legend>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
              {tagsInGroup(group.id).map((tag) => (
                <CheckField
                  key={tag.id}
                  checked={tags.includes(tag.id)}
                  onCheckedChange={(on) => void toggle(tag.id, on)}
                >
                  {tag.label}
                </CheckField>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </Widget>
  );
}

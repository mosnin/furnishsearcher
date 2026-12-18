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
import "./public-experience/search.css";

/**
 * Owner-chosen search tags for one listing. Each change saves itself through
 * listings.setTags (owner or admin only); tags never send a listing back to review.
 * Renters find these through intent search ("rustic winter cabin in Arizona").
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
  const [status, setStatus] = useState<
    { tone: "neutral" | "positive" | "critical"; text: string } | null
  >(null);
  const saved = useRef(tags),
    latest = useRef(0);
  async function toggle(id: string) {
    const next = tags.includes(id)
      ? tags.filter((t) => t !== id)
      : [...tags, id];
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
    <section className="listing-tag-picker" aria-labelledby={`${listingId}-tags`}>
      <header className="listing-tag-picker-head">
        <h3 id={`${listingId}-tags`}>Search tags</h3>
        <p>
          Pick what describes this place so renters find it when they search
          in their own words. {tags.length} of {MAX_LISTING_TAGS} chosen.
        </p>
      </header>
      {TAG_GROUPS.map((group) => (
        <div className="listing-tag-picker-group" key={group.id}>
          <h4>{group.label}</h4>
          <div className="w-filter-pills" role="group" aria-label={group.label}>
            {tagsInGroup(group.id).map((tag) => (
              <button
                type="button"
                key={tag.id}
                aria-pressed={tags.includes(tag.id)}
                onClick={() => void toggle(tag.id)}
              >
                {tag.label}
              </button>
            ))}
          </div>
        </div>
      ))}
      <p
        className="listing-tag-picker-status"
        role={status?.tone === "critical" ? "alert" : "status"}
        data-tone={status?.tone}
      >
        {status?.text}
      </p>
    </section>
  );
}

"use client";
import { useState } from "react";
import { usePaginatedQuery, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { prepareMessageSearch } from "@/lib/message-search";
import { formatDate } from "@/lib/utils";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { Button, CheckField, Input } from "./ui-system/primitives";
import { errorMessage } from "@/lib/errors";
type Folder = "all" | "unread" | "archived" | "blocked";
export function MessageSearch({
  folder,
  onActiveChange,
  onSelect,
}: {
  folder: Folder;
  onActiveChange: (active: boolean) => void;
  onSelect: (
    conversationId: Id<"conversations">,
    messageId?: Id<"messages">,
  ) => void;
}) {
  const [draft, setDraft] = useState(""),
    [query, setQuery] = useState<string | null>(null),
    [error, setError] = useState("");
  const [everywhere, setEverywhere] = useState(true);
  const args = query
    ? { query, scope: everywhere ? ("everywhere" as const) : folder }
    : null;
  const people = usePaginatedQuery(api.messageSearch.people, args ?? "skip", {
    initialNumItems: 20,
  });
  const received = usePaginatedQuery(
    api.messageSearch.messages,
    args ? { ...args, direction: "received" } : "skip",
    { initialNumItems: 20 },
  );
  const sent = usePaginatedQuery(
    api.messageSearch.messages,
    args ? { ...args, direction: "sent" } : "skip",
    { initialNumItems: 20 },
  );
  const readiness = useQuery(api.messageSearch.status, query ? {} : "skip");
  const results = [received, sent];
  const loading =
    query &&
    [people, ...results].some((result) => result.status === "LoadingFirstPage");
  const noMatches =
    people.results.length + received.results.length + sent.results.length === 0;
  const complete =
    [people, ...results].every((result) => result.status === "Exhausted") &&
    readiness?.namesReady &&
    readiness.historyReady;
  function clear() {
    setDraft("");
    setQuery(null);
    setError("");
    onActiveChange(false);
  }
  return (
    <div className="ds-inbox-search">
      <form
        className="ds-search-form"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          try {
            const prepared = prepareMessageSearch(draft);
            setQuery(prepared.query);
            setError("");
            onActiveChange(true);
          } catch (e) {
            setError(errorMessage(e, "Enter a search query."));
          }
        }}
      >
        <label className="sr-only" htmlFor="inbox-search">
          Search messages and participant names
        </label>
        <div className="ds-search-field">
          <MagnifyingGlass size={14} aria-hidden="true" />
          <Input
            id="inbox-search"
            type="search"
            maxLength={200}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Search messages or names"
          />
        </div>
        {(draft || query) && (
          <>
            <CheckField checked={everywhere} onCheckedChange={setEverywhere}>
              Include archived and blocked history
            </CheckField>
            <div className="ds-search-actions">
              <Button type="submit" variant="primary">
                Search
              </Button>
              {query && (
                <Button type="button" variant="secondary" onClick={clear}>
                  Clear search
                </Button>
              )}
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="ds-form-error">
            {error}
          </p>
        )}
      </form>
      {query && (
        <div className="ds-search-results" aria-live="polite">
          <p className="ds-caption">
            Results for “{query}”, ranked by relevance in each section. The
            final word also matches word beginnings; spelling variants are not
            expanded. Profile-name changes update in the background.
          </p>
          {readiness && (!readiness.namesReady || !readiness.historyReady) && (
            <p role="status" className="ds-caption">
              Search indexes or folder changes are still updating. Current
              matches may be incomplete.
            </p>
          )}
          {loading && <p role="status">Searching saved history…</p>}
          {!loading && noMatches && (
            <p>
              {complete
                ? "No matches found."
                : "No matches loaded yet. More history may still be available."}
            </p>
          )}
          <section>
            <h2>Participant matches</h2>
            {people.results.map((conv) => (
              <button
                type="button"
                key={conv._id}
                onClick={() => onSelect(conv._id)}
                className="ds-search-hit"
              >
                <strong>{conv.otherUser?.name ?? "Unavailable account"}</strong>
                <small>{conv.listing?.title ?? "Unavailable property"}</small>
              </button>
            ))}
            {people.status === "CanLoadMore" && (
              <Button variant="secondary" onClick={() => people.loadMore(20)}>
                More participant matches
              </Button>
            )}
            {people.status === "LoadingMore" && (
              <p role="status" className="ds-caption">
                Loading participant matches…
              </p>
            )}
          </section>
          {results.map((result, index) => (
            <section key={index}>
              <h2>
                {index === 0
                  ? "Received message matches"
                  : "Sent message matches"}
              </h2>
              {result.results.map((hit) => (
                <button
                  type="button"
                  key={hit.messageId}
                  onClick={() => onSelect(hit.conversation._id, hit.messageId)}
                  className="ds-search-hit"
                >
                  <strong>
                    {hit.conversation.otherUser?.name ?? "Unavailable account"}
                  </strong>
                  <small>
                    {hit.conversation.listing?.title ?? "Unavailable property"}{" "}
                    · {formatDate(hit.createdAt)}
                  </small>
                  <span>{hit.excerpt}</span>
                </button>
              ))}
              {result.status === "CanLoadMore" && (
                <Button
                  variant="secondary"
                  onClick={() => result.loadMore(20)}
                >
                  More {index === 0 ? "received" : "sent"} matches
                </Button>
              )}
              {result.status === "LoadingMore" && (
                <p role="status" className="ds-caption">
                  Loading message matches…
                </p>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

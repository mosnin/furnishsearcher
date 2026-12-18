"use client";

import Link from "next/link";
import { toast } from "sonner";
import { useMemo, useState } from "react";
import {
  CaretLeft,
  CaretRight,
  PencilSimple,
  Plus,
  Trash,
} from "@phosphor-icons/react";
import {
  Button,
  CheckField,
  Input,
  SelectField,
  Status,
} from "@/components/ui-system/primitives";
import type { Doc } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/errors";
import { stayDate } from "@/lib/stays";
import styles from "./availability-calendar.module.css";

type AvailabilityBlock = Doc<"availabilityBlocks">;
type BlockType = "unavailable" | "booked";

interface AvailabilityCalendarProps {
  blocks: AvailabilityBlock[];
  onAddBlock?: (
    startDate: number,
    endDate: number,
    type: BlockType,
    metadata?: { title: string; note: string },
  ) => void | Promise<unknown>;
  onUpdateBlock?: (
    id: string,
    fields: {
      startDate: number;
      endDate: number;
      type: BlockType;
      title: string;
      note: string;
    },
  ) => Promise<unknown>;
  onRemoveBlock?: (id: string) => void;
  editable?: boolean;
  syncThrough?: number;
  availableFrom?: number;
}

const DAY = 86_400_000;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TYPE_LABEL: Record<BlockType, string> = {
  unavailable: "Unavailable",
  booked: "Booked",
};

const utcDay = (now: number) => now - (now % DAY);
const blockFor = (blocks: AvailabilityBlock[], ts: number) =>
  blocks.find((b) => ts < b.endDate && b.startDate < ts + DAY) ?? null;
/** Blocks end on an exclusive checkout day; show the last blocked day. */
const blockRange = (start: number, end: number) =>
  end - DAY <= start
    ? stayDate(start)
    : `${stayDate(start)} – ${stayDate(end - DAY)}`;

/**
 * Month calendar of a rental's blocked and booked dates. Read-only on the
 * public property page; with `editable` the owner selects a range to block,
 * filters the list and edits or removes manual events. Dates are UTC days.
 */
export function AvailabilityCalendar({
  blocks,
  onAddBlock,
  onRemoveBlock,
  onUpdateBlock,
  editable = false,
  syncThrough,
  availableFrom,
}: AvailabilityCalendarProps) {
  // Date.now(), not new Date(): one clock source for the whole page.
  const todayTs = utcDay(Date.now());
  const today = new Date(todayTs);
  const [showPast, setShowPast] = useState(true),
    [onlyBookings, setOnlyBookings] = useState(false),
    [editing, setEditing] = useState<string | null>(null),
    [title, setTitle] = useState(""),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false);
  const displayed = blocks.filter(
    (b) =>
      (!editable || showPast || b.endDate > todayTs) &&
      (!editable || !onlyBookings || (b.type === "booked" && !b.calendarFeedId)),
  );
  const [view, setView] = useState({
    year: today.getUTCFullYear(),
    month: today.getUTCMonth(),
  });
  const [selStart, setSelStart] = useState<number | null>(null);
  const [selEnd, setSelEnd] = useState<number | null>(null);
  const [blockType, setBlockType] = useState<BlockType>("unavailable");

  const monthLabel = new Date(Date.UTC(view.year, view.month, 1)).toLocaleDateString(
    "en-US",
    { month: "long", year: "numeric", timeZone: "UTC" },
  );
  const shift = (by: number) => {
    const next = new Date(Date.UTC(view.year, view.month + by, 1));
    setView({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  };

  const cells = useMemo(() => {
    const first = new Date(Date.UTC(view.year, view.month, 1)).getUTCDay();
    const count = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate();
    const result: Array<{ day: number; ts: number } | null> = [];
    for (let i = 0; i < first; i++) result.push(null);
    for (let d = 1; d <= count; d++)
      result.push({ day: d, ts: Date.UTC(view.year, view.month, d) });
    return result;
  }, [view]);

  const handleDayClick = (ts: number) => {
    if (!editable) return;
    if (!selStart || selEnd) {
      setSelStart(ts);
      setSelEnd(null);
    } else if (ts < selStart) {
      setSelEnd(selStart + DAY);
      setSelStart(ts);
    } else setSelEnd(ts + DAY);
  };

  const handleAddBlock = async () => {
    if (!selStart || !selEnd || !onAddBlock) return;
    setBusy(true);
    try {
      await onAddBlock(selStart, selEnd, blockType, { title, note });
      setSelStart(null);
      setSelEnd(null);
      setTitle("");
      setNote("");
    } catch (e) {
      toast.error(errorMessage(e, "Could not save event."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.calendar}>
      {editable && (
        <div className={styles.filters}>
          <div className={styles.filterChecks}>
            <CheckField checked={showPast} onCheckedChange={setShowPast}>
              Display past events
            </CheckField>
            <CheckField checked={onlyBookings} onCheckedChange={setOnlyBookings}>
              Show only booked stays
            </CheckField>
          </div>
          <p className={styles.note}>
            Display filters leave availability unchanged; hidden events can
            still block dates.
          </p>
        </div>
      )}

      <div className={styles.nav}>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Previous month"
          onClick={() => shift(-1)}
        >
          <CaretLeft size={14} />
        </Button>
        <strong aria-live="polite">{monthLabel}</strong>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next month"
          onClick={() => shift(1)}
        >
          <CaretRight size={14} />
        </Button>
      </div>

      <div className={styles.weekdays} aria-hidden="true">
        {DAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>

      <div className={styles.grid}>
        {cells.map((cell, i) => {
          if (!cell) return <span key={`empty-${i}`} />;
          const block = blockFor(displayed, cell.ts),
            actual = blockFor(blocks, cell.ts);
          const isPast = cell.ts < todayTs;
          const beforeStart =
            availableFrom !== undefined && cell.ts < availableFrom;
          const unconfirmed =
            syncThrough !== undefined && cell.ts + DAY > syncThrough;
          const selected =
            selStart !== null &&
            selEnd !== null &&
            cell.ts >= selStart &&
            cell.ts < selEnd;
          const anchor = selStart === cell.ts && selEnd === null;
          const label = isPast
            ? "past date"
            : beforeStart
              ? "unavailable"
              : actual
                ? `${actual.type}${!block ? " (event hidden by display filter)" : ""}`
                : unconfirmed
                  ? "availability not confirmed"
                  : "available";
          return (
            <button
              type="button"
              key={cell.day}
              className={styles.day}
              aria-label={`${stayDate(cell.ts)}: ${label}`}
              aria-pressed={editable ? selected || anchor : undefined}
              data-block={block?.type}
              data-muted={isPast || beforeStart || unconfirmed || undefined}
              data-today={cell.ts === todayTs || undefined}
              data-selected={selected || undefined}
              data-anchor={anchor || undefined}
              data-editable={(editable && !isPast) || undefined}
              disabled={isPast && editable}
              onClick={() => handleDayClick(cell.ts)}
            >
              {cell.day}
            </button>
          );
        })}
      </div>

      {syncThrough !== undefined && (
        <p className={styles.note}>
          {syncThrough === 0
            ? "Waiting for the linked calendar to sync. Availability is not yet confirmed."
            : `Linked calendar availability is confirmed through ${stayDate(syncThrough - 1)}. Later dates need confirmation from the owner.`}
        </p>
      )}

      <div className={styles.legend}>
        <span>
          <i className={styles.swatchUnavailable} />
          Unavailable
        </span>
        <span>
          <i className={styles.swatchBooked} />
          Booked
        </span>
        <span>
          <i className={styles.swatchOpen} />
          Available
        </span>
      </div>

      {editable && (
        <div className={styles.editor}>
          <div className={styles.typeChoice} role="group" aria-label="Event type">
            {(["unavailable", "booked"] as const).map((type) => (
              <Button
                key={type}
                variant={blockType === type ? "primary" : "secondary"}
                aria-pressed={blockType === type}
                onClick={() => setBlockType(type)}
              >
                {TYPE_LABEL[type]}
              </Button>
            ))}
          </div>

          {selStart && !selEnd && (
            <p className={styles.note}>Choose an end date to complete the range.</p>
          )}
          {selStart && selEnd && (
            <>
              <div className={styles.fields}>
                <label className="ds-field">
                  <span>Event name</span>
                  <Input
                    maxLength={100}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>
                <label className="ds-field">
                  <span>Private note</span>
                  <textarea
                    className="ds-input ds-textarea"
                    maxLength={2000}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
              </div>
              <div className={styles.selection}>
                <span>{blockRange(selStart, selEnd)}</span>
                <Button disabled={busy} onClick={handleAddBlock}>
                  <Plus size={14} />
                  Block dates
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setSelStart(null);
                    setSelEnd(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </>
          )}

          {displayed.length > 0 && (
            <div className={styles.list}>
              <h3>Blocked periods</h3>
              {displayed.map((block) => {
                const manual = !block.calendarFeedId && !block.inquiryId;
                return (
                  <div key={block._id} className={styles.row}>
                    <div className={styles.rowMain}>
                      <Status tone={block.type === "booked" ? "positive" : "neutral"}>
                        {TYPE_LABEL[block.type]}
                      </Status>
                      <span className={styles.rowDates}>
                        {blockRange(block.startDate, block.endDate)}
                      </span>
                      {block.title && <strong>{block.title}</strong>}
                      {block.note && (
                        <span className={styles.rowNote}>{block.note}</span>
                      )}
                    </div>
                    <div className={styles.rowActions}>
                      {block.calendarFeedId && (
                        <span className={styles.rowNote}>Imported</span>
                      )}
                      {block.inquiryId && (
                        <Link
                          className="ds-link"
                          href={`/dashboard/inquiries/${block.inquiryId}`}
                        >
                          Manage stay
                        </Link>
                      )}
                      {onUpdateBlock && manual && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Edit calendar event"
                          aria-expanded={editing === block._id}
                          onClick={() =>
                            setEditing(editing === block._id ? null : block._id)
                          }
                        >
                          <PencilSimple size={14} />
                        </Button>
                      )}
                      {onRemoveBlock && manual && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Remove calendar event"
                          onClick={() => onRemoveBlock(block._id)}
                        >
                          <Trash size={14} />
                        </Button>
                      )}
                    </div>
                    {editing === block._id && onUpdateBlock && (
                      <CalendarEventEditor
                        block={block}
                        save={async (fields) => {
                          await onUpdateBlock(block._id, fields);
                          setEditing(null);
                        }}
                        cancel={() => setEditing(null)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CalendarEventEditor({
  block,
  save,
  cancel,
}: {
  block: AvailabilityBlock;
  save: (fields: {
    startDate: number;
    endDate: number;
    type: BlockType;
    title: string;
    note: string;
  }) => Promise<unknown>;
  cancel: () => void;
}) {
  const [start, setStart] = useState(
      new Date(block.startDate).toISOString().slice(0, 10),
    ),
    [end, setEnd] = useState(
      new Date(block.endDate - 1).toISOString().slice(0, 10),
    ),
    [title, setTitle] = useState(block.title ?? ""),
    [note, setNote] = useState(block.note ?? ""),
    [type, setType] = useState<BlockType>(block.type),
    [busy, setBusy] = useState(false);
  return (
    <div className={styles.rowEditor}>
      <label className="ds-field">
        <span>Event name</span>
        <Input maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className={styles.dates}>
        <label className="ds-field">
          <span>First blocked day</span>
          <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="ds-field">
          <span>Last blocked day</span>
          <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
      </div>
      <SelectField
        label="Event type"
        value={type}
        onValueChange={(value) => setType((value || type) as BlockType)}
        options={[
          { value: "unavailable", label: "Unavailable" },
          { value: "booked", label: "Booked stay" },
        ]}
      />
      <label className="ds-field">
        <span>Private note</span>
        <textarea
          className="ds-input ds-textarea"
          maxLength={2000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <div className={styles.selection}>
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await save({
                startDate: Date.parse(start),
                endDate: Date.parse(end) + DAY,
                type,
                title,
                note,
              });
            } catch (e) {
              toast.error(errorMessage(e, "Could not save calendar event."));
            } finally {
              setBusy(false);
            }
          }}
        >
          Save event
        </Button>
        <Button variant="secondary" disabled={busy} onClick={cancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

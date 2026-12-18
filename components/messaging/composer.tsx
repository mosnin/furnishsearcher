"use client";

import { useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { ArrowUp, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { MESSAGE_MAX } from "./types";

const MAX_HEIGHT = 176;

/**
 * Message composer: autosizing textarea, Enter sends, Shift+Enter inserts a newline,
 * IME-safe. Shows a counter near the 4000-char limit. `tools` renders left of the field.
 */
export function Composer({
  value,
  onChange,
  onSend,
  sending = false,
  disabled = false,
  onTyping,
  tools,
  placeholder = "Write a message…",
  autoFocus = false,
  maxLength = MESSAGE_MAX,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  sending?: boolean;
  disabled?: boolean;
  onTyping?: () => void;
  tools?: ReactNode;
  placeholder?: string;
  autoFocus?: boolean;
  maxLength?: number;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const uid = useId();
  const fieldId = `composer-${uid}`;
  const hintId = `composer-hint-${uid}`;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
  }, [value]);

  const trimmed = value.trim();
  const canSend = !disabled && !sending && trimmed.length > 0 && value.length <= maxLength;
  const nearLimit = value.length > maxLength - 500;

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSend) onSend();
    }
  }

  return (
    <form
      className={cn("border-t border-border bg-card px-3 py-3 sm:px-4", className)}
      onSubmit={(e) => {
        e.preventDefault();
        if (canSend) onSend();
      }}
    >
      <div className="mx-auto flex max-w-3xl items-end gap-2">
        {tools}
        <div className="relative min-w-0 flex-1">
          <label htmlFor={fieldId} className="sr-only">
            Message
          </label>
          <textarea
            id={fieldId}
            ref={ref}
            rows={1}
            value={value}
            autoFocus={autoFocus}
            disabled={disabled}
            maxLength={maxLength}
            placeholder={placeholder}
            onKeyDown={onKeyDown}
            onChange={(e) => {
              onChange(e.target.value);
              if (e.target.value) onTyping?.();
            }}
            aria-describedby={hintId}
            className="block max-h-44 min-h-11 w-full resize-none rounded-2xl border border-input bg-background px-4 py-2.5 text-[15px] leading-snug placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          />
        </div>
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send message"
          className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-40"
        >
          {sending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <ArrowUp className="h-5 w-5" aria-hidden />}
        </button>
      </div>
      <p id={hintId} className="mx-auto mt-1.5 flex max-w-3xl justify-between px-1 text-[11px] text-muted-foreground">
        <span className="hidden sm:inline">Enter to send · Shift+Enter for a new line</span>
        <span className="sm:hidden" />
        {nearLimit && (
          <span className={cn("tabular-nums", value.length >= maxLength && "font-medium text-destructive")}>
            {value.length}/{maxLength}
          </span>
        )}
      </p>
    </form>
  );
}

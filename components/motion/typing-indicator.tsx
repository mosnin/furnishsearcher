import { cn } from "@/lib/utils";

export function TypingIndicator({ className, label = "Typing" }: { className?: string; label?: string }) {
  return (
    <span role="status" aria-label={label} className={cn("inline-flex items-center gap-1 rounded-full bg-muted px-3 py-2", className)}>
      <span className="typing-dot" />
      <span className="typing-dot" />
      <span className="typing-dot" />
    </span>
  );
}

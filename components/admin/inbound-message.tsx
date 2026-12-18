import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusPill } from "./status-badge";
import { INBOUND_KIND_LABEL, type InboundKind } from "./labels";
import { formatDateTime } from "./format";

export interface InboundData {
  _id: string;
  kind: InboundKind;
  name?: string;
  email: string;
  subject?: string;
  message?: string;
  meta?: string;
  status: "new" | "handled";
  createdAt: number;
}

/** Parse the optional JSON meta blob into displayable pairs; never throws. */
export function parseMeta(meta?: string): [string, string][] {
  if (!meta) return [];
  try {
    const obj = JSON.parse(meta) as unknown;
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return [["Details", meta]];
    return Object.entries(obj as Record<string, unknown>)
      .filter(([, v]) => v !== null && v !== undefined && v !== "")
      .map(([k, v]) => [k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase()), typeof v === "string" ? v : JSON.stringify(v)]);
  } catch {
    return [["Details", meta]];
  }
}

export function mailtoHref(item: Pick<InboundData, "email" | "subject" | "kind">) {
  const subject = item.subject ? `Re: ${item.subject}` : `Re: your ${INBOUND_KIND_LABEL[item.kind].toLowerCase()} message`;
  return `mailto:${item.email}?subject=${encodeURIComponent(subject)}`;
}

/** Full inbound submission with reply and handled actions. */
export function InboundMessage({
  item,
  onMarkHandled,
  busy,
}: {
  item: InboundData;
  onMarkHandled?: () => void;
  busy?: boolean;
}) {
  const meta = parseMeta(item.meta);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill tone="info">{INBOUND_KIND_LABEL[item.kind]}</StatusPill>
        {item.status === "new" ? <StatusPill tone="warning">New</StatusPill> : <StatusPill tone="muted">Handled</StatusPill>}
        <span className="text-xs text-muted-foreground">{formatDateTime(item.createdAt)}</span>
      </div>
      <div>
        <p className="font-medium text-foreground">{item.name || "No name given"}</p>
        <a href={`mailto:${item.email}`} className="break-all text-sm text-primary hover:underline">
          {item.email}
        </a>
      </div>
      {item.subject ? <h3 className="break-words text-base font-semibold text-foreground">{item.subject}</h3> : null}
      {item.message ? (
        <p className="whitespace-pre-line break-words rounded-lg bg-muted/50 p-4 text-sm leading-6 text-foreground">{item.message}</p>
      ) : (
        <p className="text-sm text-muted-foreground">No message body.</p>
      )}
      {meta.length ? (
        <dl className="divide-y divide-border rounded-lg border border-border px-4">
          {meta.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4 py-2">
              <dt className="text-sm text-muted-foreground">{k}</dt>
              <dd className="min-w-0 break-words text-right text-sm text-foreground">{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button asChild variant="outline" className="press max-sm:h-11">
          <a href={mailtoHref(item)}>
            <Mail className="mr-2 h-4 w-4" aria-hidden />
            Reply by email
          </a>
        </Button>
        {item.status === "new" && onMarkHandled ? (
          <Button className="press max-sm:h-11" onClick={onMarkHandled} disabled={busy}>
            Mark handled
          </Button>
        ) : null}
      </div>
    </div>
  );
}

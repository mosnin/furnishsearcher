import Link from "next/link";
import { ArrowUpRight } from "@/components/icons";
import { CloudShader } from "@/components/ui/cloud-shader";

const messages = [
  "No traveler booking fees",
  "Message owners directly",
  "Compare monthly rents",
];

export function AnnouncementBar() {
  return (
    <Link prefetch={false} className="getaway-announcement" href="/waitlist?from=home"
      aria-label="Join the Getaway waitlist">
      <span className="getaway-announcement-sky" aria-hidden>
        <CloudShader still pixelBudget={32_000}
          skyTopColor="#72b8de" skyBottomColor="#c3e5f6" cloudColor="#fffaf5" />
      </span>
      <span className="getaway-bulletins" aria-hidden>
        {messages.map((message) => <span key={message}>{message}</span>)}
      </span>
      <span className="getaway-announcement-link">
        Join the waitlist <ArrowUpRight size={14} aria-hidden />
      </span>
    </Link>
  );
}

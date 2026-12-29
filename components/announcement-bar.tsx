import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { CloudShader } from "@/components/ui/cloud-shader";

const messages = [
  "No traveler booking fees",
  "Message owners directly",
  "Compare monthly rents",
];

export function AnnouncementBar() {
  return (
    <Link className="getaway-announcement" href="/waitlist?from=home"
      aria-label="Join the Getaway waitlist">
      <span className="getaway-announcement-sky" aria-hidden>
        <CloudShader speed={0.52} pixelBudget={42_000}
          skyTopColor="#72b8de" skyBottomColor="#c3e5f6" cloudColor="#fffaf5" />
      </span>
      <span className="getaway-bulletins" aria-hidden>
        {messages.map((message) => <span key={message}>{message}</span>)}
      </span>
      <span className="getaway-announcement-link">
        Join the waitlist <ArrowUpRight size={14} weight="bold" aria-hidden />
      </span>
    </Link>
  );
}

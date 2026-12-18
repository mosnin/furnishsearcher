"use client";

import { Share } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for non-secure contexts / denied clipboard permission.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  }
}

/** navigator.share when available (mobile), otherwise copy the link. */
export function ShareButton({ title, url, className }: { title: string; url?: string; className?: string }) {
  const onClick = async () => {
    const href = url ?? window.location.href;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url: href });
        return;
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
      }
    }
    if (await copy(href)) toast.success("Link copied");
    else toast.error("Couldn't copy the link");
  };
  return (
    <Button type="button" variant="ghost" size="sm" onClick={onClick} className={cn("press h-10 gap-1.5 px-3", className)}>
      <Share className="h-4 w-4" aria-hidden="true" />
      Share
    </Button>
  );
}

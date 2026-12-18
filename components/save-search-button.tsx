"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { Bell, BookmarkPlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCurrentUser } from "@/hooks/use-current-user";
import { errorMessage } from "@/lib/errors";
import { intentChips, type SearchIntent } from "@/lib/intent";
import { describeIntent, intentForQuery } from "@/components/search/search-params";
import { IntentChips } from "@/components/search/intent-chips";
import { signInHref, useCurrentHref } from "@/components/listing/use-saved-listings";
import { cn } from "@/lib/utils";

interface SaveSearchButtonProps {
  intent: SearchIntent;
  className?: string;
  size?: "sm" | "default";
}

/** Saves the full normalized intent (every filter) to api.savedSearches.save, with optional email alerts. */
export function SaveSearchButton({ intent, className, size = "sm" }: SaveSearchButtonProps) {
  const router = useRouter();
  const href = useCurrentHref();
  const { isAuthenticated, user } = useCurrentUser();
  const save = useMutation(api.savedSearches.save);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [alerts, setAlerts] = useState(true);
  const [busy, setBusy] = useState(false);
  const chips = intentChips(intent);

  const openDialog = () => {
    if (!isAuthenticated) {
      router.push(signInHref(href));
      return;
    }
    setName(describeIntent(intent).slice(0, 80));
    setOpen(true);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (user === null) {
      toast.message("Finishing your account setup. Try again in a moment.");
      return;
    }
    setBusy(true);
    try {
      await save({ name: name.trim(), intent: intentForQuery(intent), emailAlerts: alerts });
      setOpen(false);
      toast.success("Search saved", {
        description: alerts ? "We will email you when new homes match." : undefined,
        action: { label: "View", onClick: () => router.push("/dashboard/tenant/searches") },
      });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button type="button" variant="outline" size={size} onClick={openDialog} className={cn("press gap-1.5", size === "sm" && "h-9 rounded-full px-3.5", className)}>
        <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
        Save search
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={submit} className="space-y-5">
            <DialogHeader>
              <DialogTitle>Save this search</DialogTitle>
              <DialogDescription>
                Find it again in <Link href="/dashboard/tenant/searches" className="font-medium text-primary underline-offset-4 hover:underline">Saved searches</Link>.
              </DialogDescription>
            </DialogHeader>
            {chips.length > 0 && <IntentChips chips={chips} />}
            <div className="space-y-2">
              <Label htmlFor="saved-search-name">Name</Label>
              <Input
                id="saved-search-name"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                required
                className="h-11"
              />
            </div>
            <div className="flex items-start justify-between gap-4 rounded-xl border border-border p-4">
              <div className="flex gap-3">
                <Bell className="mt-0.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <div>
                  <Label htmlFor="saved-search-alerts" className="text-sm font-medium">
                    Email me new matches
                  </Label>
                  <p className="text-xs text-muted-foreground">When a new home matching this search is published.</p>
                </div>
              </div>
              <Switch id="saved-search-alerts" checked={alerts} onCheckedChange={setAlerts} />
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !name.trim()} className="press">
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                Save search
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default SaveSearchButton;

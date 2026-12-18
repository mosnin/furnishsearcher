"use client";

import { Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/**
 * Phone verification is not wired to an SMS provider yet, so this dialog only explains
 * that. It never marks a number verified: `phoneVerified` is set server-side only.
 */
export function PhoneVerifyDialog({ phone, trigger }: { phone?: string; trigger?: React.ReactNode }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" size="sm" className="press h-10">
            Verify
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-primary">
            <Phone className="h-5 w-5" aria-hidden />
          </span>
          <DialogTitle>Phone verification is coming soon</DialogTitle>
          <DialogDescription>
            {phone ? `We'll text a code to ${phone} once verification launches.` : "Add a phone number to your profile first."} Until then your
            number stays unverified and is never shown to other members.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogTrigger asChild>
            <Button className="press h-11">Got it</Button>
          </DialogTrigger>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default PhoneVerifyDialog;

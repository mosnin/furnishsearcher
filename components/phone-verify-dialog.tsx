"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export interface PhoneVerifyDialogProps {
  isOpen: boolean;
  onClose: () => void;
  phone: string;
  onVerified: (phone: string) => void;
}

/**
 * Phone confirmation needs an SMS provider, which is not configured yet (decision D2:
 * the phone sign-in plugin stays off). No proof is ever recorded from this dialog;
 * `users.confirmPhone` refuses unless the sign-in account has verified the number.
 * Existing confirmations stay valid until they expire.
 */
export default function PhoneVerifyDialog({
  isOpen,
  onClose,
  phone,
}: PhoneVerifyDialogProps) {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Phone confirmation is not available yet</DialogTitle>
          <DialogDescription>
            We can’t send a confirmation text to {phone || "your number"} right
            now. Your number stays saved on your profile, and you can keep using
            messages and email.
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-slate-600">
          A number you confirmed before stays confirmed until it expires. Contact
          support if you need phone contact turned on sooner.
        </p>
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      </DialogContent>
    </Dialog>
  );
}

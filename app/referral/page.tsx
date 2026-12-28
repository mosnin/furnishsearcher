import type { Metadata } from "next";
import { ReferralContent } from "./referral-content";

export const metadata: Metadata = {
  title: "Invite friends",
  description: "Share Getaway with property owners and travelers, and see who joined from your link.",
};

export default function ReferralPage() {
  return <ReferralContent />;
}

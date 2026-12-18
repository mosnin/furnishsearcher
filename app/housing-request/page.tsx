import type { Metadata } from "next";
import { HousingRequestContent } from "./housing-request-content";

export const metadata: Metadata = {
  title: "Housing request",
  description: "Describe the furnished monthly stay you need. Owners with matching properties can reply to you.",
};

export default function HousingRequestPage() {
  return <HousingRequestContent />;
}

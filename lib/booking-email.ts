import {
  bookingEventTitle,
  formatCents,
  stayRange,
  type BookingEventAction,
} from "./stays";

export type BookingEmailInput = {
  action: BookingEventAction;
  origin?: "offer";
  listingTitle: string;
  moveIn: number;
  moveOut: number;
  reason: string;
  monthlyRateCents?: number;
  recipientIsOwner: boolean;
  url: string;
};

const FOOTER =
  "Rental agreements, deposits, cancellation terms and payments are arranged directly with your stay partner. Getaway does not take payment.";

/**
 * Plain-text booking emails (area B). One template per booking event, written
 * for the recipient. Never includes the exact address or check-in
 * instructions: those stay behind sign-in on the booking page.
 */
export function bookingEmail(input: BookingEmailInput) {
  const dates = stayRange(input.moveIn, input.moveOut);
  const where = input.listingTitle.slice(0, 120);
  const rate =
    input.monthlyRateCents !== undefined
      ? `${formatCents(input.monthlyRateCents)} a month`
      : null;
  const lines: string[] = [];
  switch (input.action) {
    case "inquiry_created":
      lines.push(
        `A traveler asked to stay at ${where} for ${dates}.`,
        "Accept or decline within 48 hours. Requests you don’t answer expire and count against your response rate.",
      );
      break;
    case "offer_sent":
      lines.push(
        `The owner of ${where} sent you a special offer for ${dates}${rate ? ` at ${rate}` : ""}.`,
        "The offer expires in 48 hours. Accepting it confirms the stay and reserves the dates.",
      );
      break;
    case "offer_accepted":
      lines.push(
        `The traveler accepted your special offer for ${where}, ${dates}. The dates are now reserved on your calendar.`,
      );
      break;
    case "offer_declined":
      lines.push(`The traveler declined your special offer for ${where}, ${dates}.`);
      break;
    case "confirmed":
      lines.push(
        `The owner confirmed your stay at ${where} for ${dates}.`,
        "Your booking page now shows the exact address and the owner’s check-in instructions.",
      );
      break;
    case "declined":
      lines.push(
        `The owner declined your request to stay at ${where} for ${dates}.`,
        "Other rentals may still be available for these dates.",
      );
      break;
    case "withdrawn":
      lines.push(
        input.origin === "offer"
          ? `The owner withdrew the special offer for ${where}, ${dates}.`
          : `The traveler withdrew their request for ${where}, ${dates}.`,
      );
      break;
    case "expired":
      lines.push(
        input.origin === "offer"
          ? `Your special offer for ${where}, ${dates}, expired before the traveler answered it.`
          : `Your request to stay at ${where} for ${dates} expired before the owner answered it.`,
        input.origin === "offer"
          ? "You can send a new offer from the conversation."
          : "Other rentals may still be available for these dates.",
      );
      break;
    case "change_requested":
      lines.push(
        `Your stay partner asked to change the stay at ${where}.`,
        `Proposed: ${dates}.`,
        `Their note: ${input.reason}`,
      );
      break;
    case "dates_changed":
      lines.push(`The stay at ${where} now runs ${dates}.`);
      break;
    case "cancelled":
      lines.push(`The stay at ${where} was cancelled.`, `Note: ${input.reason}`);
      break;
    default:
      lines.push(`There is an update to the stay at ${where}, ${dates}.`);
  }
  return {
    subject: `${bookingEventTitle(input.action, input.origin)} · Getaway`,
    text: [...lines, "", `Open your booking: ${input.url}`, "", FOOTER].join("\n"),
  };
}

import type { InboundField } from "./inbound-form";

/** Field sets for the intake forms (shared by pages and the dev gallery). */

export const CONTACT_FIELDS: InboundField[] = [
  { name: "name", label: "Name", required: true, autoComplete: "name" },
  { name: "email", label: "Email", type: "email", required: true, autoComplete: "email" },
  {
    name: "topic",
    label: "Topic",
    type: "select",
    required: true,
    options: [
      { value: "guest", label: "Help as a guest" },
      { value: "host", label: "Help as a host" },
      { value: "account", label: "Account or sign-in" },
      { value: "safety", label: "Safety or a scam concern" },
      { value: "accessibility", label: "Accessibility" },
      { value: "partnership", label: "Partnerships" },
      { value: "other", label: "Something else" },
    ],
  },
  { name: "subject", label: "Subject", required: true, maxLength: 200 },
  { name: "message", label: "Message", type: "textarea", required: true, placeholder: "How can we help? Include a listing or booking link if it relates to one." },
];

export const AFFILIATE_FIELDS: InboundField[] = [
  { name: "name", label: "Your name", required: true, autoComplete: "name" },
  { name: "email", label: "Work email", type: "email", required: true, autoComplete: "email" },
  { name: "organization", label: "Organization", required: true, autoComplete: "organization", maxLength: 150 },
  {
    name: "partnerType",
    label: "Partner type",
    type: "select",
    required: true,
    options: [
      { value: "staffing", label: "Staffing agency" },
      { value: "relocation", label: "Relocation or HR" },
      { value: "property_manager", label: "Property manager" },
      { value: "creator", label: "Creator or community" },
      { value: "other", label: "Other" },
    ],
  },
  { name: "website", label: "Website", type: "url", placeholder: "https://", maxLength: 300, wide: true },
  { name: "message", label: "How would you like to work together?", type: "textarea", required: true },
];

export const PRESS_FIELDS: InboundField[] = [
  { name: "name", label: "Name", required: true, autoComplete: "name" },
  { name: "email", label: "Email", type: "email", required: true, autoComplete: "email" },
  { name: "outlet", label: "Publication or outlet", required: true, maxLength: 150 },
  { name: "deadline", label: "Deadline", placeholder: "e.g. Friday 5 p.m. ET", maxLength: 100 },
  { name: "subject", label: "Subject", required: true, maxLength: 200, wide: true },
  { name: "message", label: "Your request", type: "textarea", required: true },
];

export const STORY_FIELDS: InboundField[] = [
  { name: "name", label: "Name", required: true, autoComplete: "name" },
  { name: "email", label: "Email", type: "email", required: true, autoComplete: "email" },
  {
    name: "role",
    label: "I stayed or hosted as a",
    type: "select",
    required: true,
    options: [
      { value: "guest", label: "Guest" },
      { value: "host", label: "Host" },
    ],
  },
  { name: "city", label: "City", autoComplete: "address-level2", maxLength: 100 },
  { name: "message", label: "Your story", type: "textarea", required: true, placeholder: "Where were you headed, and how did it go?" },
  {
    name: "consent",
    label: "May we contact you about featuring your story?",
    type: "select",
    required: true,
    wide: true,
    options: [
      { value: "yes", label: "Yes, you may contact me about featuring it" },
      { value: "no", label: "No, this is feedback only" },
    ],
  },
];

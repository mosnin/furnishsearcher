const HOUR = 60 * 60 * 1000;
export const MESSAGE_LIMIT_WINDOWS = { hour: HOUR, day: 24 * HOUR } as const;

/**
 * Per-account send limits (04-backend-audit H3). They count every message an
 * account sends, whichever path it comes through (inbox, property page, stay
 * request, housing-request reply), and are keyed by the server-side user id.
 */
export const MESSAGE_LIMITS = {
  perHour: 30,
  perDay: 200,
  newConversationsPerDay: 20,
} as const;
export const MESSAGE_LIMIT_TEXT = {
  hour: "You have sent a lot of messages in the last hour. Please wait a little before sending more.",
  day: "You have reached today's message limit. Please try again tomorrow.",
  newConversations:
    "You have started the most new conversations allowed today. You can still reply in your existing conversations.",
} as const;


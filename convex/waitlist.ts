import { v } from "convex/values";
import { action } from "./_generated/server";
import { notAvailable } from "./lib/stubs";
import { waitlistRole } from "./validators/waitlist";

/**
 * Public waitlist (area E). `join` verifies Turnstile when TURNSTILE_SECRET_KEY
 * is set and accepts no token when it is unset. The answer is the same whether
 * or not the address was already on the list. Phase 1B stub.
 */
export const join = action({
  args: {
    email: v.string(),
    name: v.optional(v.string()),
    role: v.optional(waitlistRole),
    turnstileToken: v.optional(v.string()),
  },
  returns: v.object({ position: v.number(), total: v.number() }),
  handler: async () => notAvailable(),
});

import { userError } from "../convex/lib/errors";
// A confirmation is deliberately time-limited. Legacy booleans are not proof.
export const PHONE_PROOF_LIFETIME = 30 * 24 * 60 * 60 * 1000;
export function canonicalPhone(value: string) {
  const phone = value.trim().replace(/[\s().-]/g, "");
  if (!/^\+[1-9]\d{7,14}$/.test(phone))
    throw userError(
      "Enter a phone number with country code, for example +14155552671.",
    );
  return phone;
}
export function phoneIsConfirmed(
  user: {
    offboardedAt?: number;
    phone?: string;
    phoneVerified?: boolean;
    phoneVerificationSource?: string;
    phoneVerificationMode?: string;
    phoneVerifiedAt?: number;
    phoneVerificationExpiresAt?: number;
  },
  now = Date.now(),
) {
  return (
    user.offboardedAt === undefined &&
    user.phoneVerified === true &&
    // The schema limits the source to proofs from the current provider and legacy
    // proofs honored until their own expiry (decision D2, option B).
    user.phoneVerificationSource !== undefined &&
    (user.phoneVerificationMode === "test" ||
      user.phoneVerificationMode === "prod") &&
    !!user.phone &&
    /^\+[1-9]\d{7,14}$/.test(user.phone) &&
    typeof user.phoneVerifiedAt === "number" &&
    user.phoneVerifiedAt <= now &&
    typeof user.phoneVerificationExpiresAt === "number" &&
    user.phoneVerificationExpiresAt > now &&
    user.phoneVerificationExpiresAt <=
      user.phoneVerifiedAt + PHONE_PROOF_LIFETIME
  );
}

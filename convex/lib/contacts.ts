import { phoneIsConfirmed } from "../../lib/contact-verification";
import { legacyModeSetting } from "../authMigration";
import { isOffboarded, type OffboardingMarkers } from "./auth";
import { userError } from "./errors";

/** "test" or "prod": partitions phone proofs between deployments. */
export function contactMode(): "test" | "prod" {
  const mode =
    process.env.AUTH_CONTACT_MODE ?? legacyModeSetting("contact") ?? "test";
  if (mode !== "test" && mode !== "prod")
    throw userError("Phone confirmation is not configured. Contact support.");
  return mode;
}

/** A current phone proof for this deployment's mode on an account that still exists. */
export function currentPhoneProof(
  user: Parameters<typeof phoneIsConfirmed>[0] & OffboardingMarkers,
) {
  return (
    !isOffboarded(user) &&
    user.phoneVerificationMode === contactMode() &&
    phoneIsConfirmed(user)
  );
}

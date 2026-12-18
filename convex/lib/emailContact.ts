import { emailProofCurrent, type EmailProof } from "../../lib/email-contact";
import { legacyModeSetting } from "../authMigration";
import { isOffboarded, type OffboardingMarkers } from "./auth";
import { userError } from "./errors";

/** "test" or "prod": partitions message-email proofs between deployments. */
export function emailContactMode(): "test" | "prod" {
  const mode =
    process.env.AUTH_EMAIL_MODE ?? legacyModeSetting("email") ?? "test";
  if (mode !== "test" && mode !== "prod")
    throw userError("Email confirmation is not configured. Contact support.");
  return mode;
}

type ProofHolder = EmailProof & OffboardingMarkers;

/** A current message-email proof on an account that still exists. */
export function currentEmailProof(user: ProofHolder, mode = emailContactMode()) {
  return !isOffboarded(user) && emailProofCurrent(user, mode);
}

export function messageEmailRecipient(user: ProofHolder): string | null {
  if (user.messageEmailsEnabled !== true || !currentEmailProof(user))
    return null;
  return user.notificationEmail!;
}

/** Better Auth client errors in plain words. Never shows raw server text for unknown codes. */
export function authErrorMessage(
  error: { code?: string; status?: number; message?: string } | null | undefined,
  fallback = "Something went wrong. Try again.",
): string {
  if (!error) return fallback;
  if (error.status === 429)
    return "Too many attempts. Wait a minute, then try again.";
  switch (error.code) {
    case "INVALID_OTP":
      return "That code is not right. Check the latest email and try again.";
    case "OTP_EXPIRED":
      return "That code has expired. Send a new one.";
    case "TOO_MANY_ATTEMPTS":
      return "Too many wrong codes. Send a new one.";
    case "INVALID_EMAIL":
      return "Enter a valid email address.";
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password do not match. Try again or use a code.";
    case "PASSWORD_TOO_SHORT":
      return "Use at least 10 characters for your password.";
    case "PASSWORD_TOO_LONG":
      return "That password is too long.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account with this email already exists. Log in instead.";
    case "SESSION_EXPIRED":
    case "SESSION_NOT_FRESH":
      return "For your security, log in again to make this change.";
    case "MISSING_RESPONSE":
    case "VERIFICATION_FAILED":
      return "Complete the security check, then try again.";
  }
  if (error.status === 403)
    return "This account is not available. Contact support if you think this is a mistake.";
  if (error.status === 503)
    return "Email sign-in is not available right now. Try again later.";
  return fallback;
}

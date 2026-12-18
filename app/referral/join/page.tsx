import { redirect } from "next/navigation";

/**
 * Shared referral link: /referral/join?ref=CODE. Sends the visitor to sign-up with
 * the code; the form keeps it for this tab and `users.ensureCurrent` applies it to
 * the new account only (it is ignored for older accounts and self-referrals).
 */
export default async function ReferralJoin({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string | string[] }>;
}) {
  const raw = (await searchParams).ref;
  const code = (Array.isArray(raw) ? raw[0] : raw)?.trim().toUpperCase();
  redirect(
    code && /^[A-Z0-9]{4,16}$/.test(code)
      ? `/sign-up?ref=${encodeURIComponent(code)}`
      : "/sign-up",
  );
}

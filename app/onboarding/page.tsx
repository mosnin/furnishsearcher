"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useConvexAuth, useMutation, useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import { MagnifyingGlass, House, ArrowsLeftRight } from "@/components/icons";
import wizard from "@/components/onboardingwizard.module.css";
import Link from "next/link";
import { toast } from "sonner";
import { previewOnly } from "@/lib/preview-services";
import { dashboardHome } from "@/lib/dashboard-access";
import { safeReturnTo } from "@/lib/auth-redirect";
import { errorMessage } from "@/lib/errors";

import dynamic from "next/dynamic";
import { unlockSound } from "@/components/sounds/react-bits-sound";
import { Brand } from "@/components/brand";

const WelcomePlayer = dynamic(
  () => import("@/components/welcome/welcome-player").then(m => m.WelcomePlayer),
  { ssr: false },
);

type Role = "tenant" | "landlord" | "both";

/** useSearchParams needs a Suspense boundary so the route can prerender. */
export default function OnboardingPage() {
  return (
    <Suspense fallback={<main className={wizard.shell} aria-busy="true" />}>
      <Onboarding />
    </Suspense>
  );
}

function Onboarding() {
  const router = useRouter();
  const params = useSearchParams();
  const returnTo = safeReturnTo(params.get("redirect"), "");
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const ensureCurrent = useMutation(api.users.ensureCurrent);
  const updateRole = useMutation(api.users.updateRole);
  const setWorkspace = useMutation(api.users.setWorkspace);
  const sendWelcome = useAction(api.emails.sendWelcomeEmail);

  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [referralCode, setReferralCode] = useState("");
  const [showReferral, setShowReferral] = useState(false);
  const [review, setReview] = useState(false);
  const checked = useRef(false);

  const [welcome, setWelcome] = useState<{ href: string; reduced: boolean }>();
  const leaving = useRef(false);
  const finish = useCallback(() => {
    if (!welcome || leaving.current) return;
    leaving.current = true;
    router.replace(welcome.href);
  }, [welcome, router]);
  useEffect(() => {
    if (!welcome) return;
    router.prefetch(welcome.href);
    // A missing media device or a slow module must never delay a new account.
    const timer = window.setTimeout(finish, welcome.reduced ? 550 : 4600);
    return () => window.clearTimeout(timer);
  }, [welcome, router, finish]);

  // Set up (or find) the account for this sign-in; leave if it is already set up.
  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.replace("/sign-in?redirect=%2Fonboarding");
      return;
    }
    if (checked.current) return;
    checked.current = true;
    void ensureCurrent({})
      .then((result) => {
        if (result.status === "link_review") setReview(true);
        else if (result.status === "ready")
          router.replace(returnTo || dashboardHome(result.user!.role));
      })
      .catch((error) => {
        toast.error(
          errorMessage(error, "We could not open your account. Log in again."),
        );
      });
  }, [authLoading, isAuthenticated, ensureCurrent, router, returnTo]);

  async function handleRoleSelect(role: Role) {
    if (isLoading) return;
    setSelectedRole(role);
  }

  async function handleContinue() {
    if (!selectedRole || !isAuthenticated || isLoading) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced) unlockSound();
    setIsLoading(true);

    try {
      // Name and email come from the verified sign-in on the server.
      const { status, user } = await ensureCurrent({
        referralCode: referralCode.trim() || undefined,
      });
      if (status === "link_review" || !user) {
        setReview(true);
        setIsLoading(false);
        return;
      }
      if (status === "ready") {
        router.replace(returnTo || dashboardHome(user.role));
        return;
      }
      const firstMode = selectedRole === "both"
        ? (returnTo.startsWith("/dashboard/landlord") ? "landlord" : "tenant")
        : selectedRole;
      if (selectedRole === "both") {
        await setWorkspace({ mode: firstMode, enableBoth: true });
      } else {
        await updateRole({ userId: user._id, role: firstMode });
      }

      // The welcome email never blocks setup: the account type is already saved,
      // so a mail failure must not leave the person on this step.
      if (!previewOnly) void sendWelcome({
        toEmail: user.email,
        toName: user.displayName || user.name,
        role: firstMode,
      }).catch(() => undefined);

      // Only a successful first role selection reaches the welcome.
      const href = firstMode === "landlord"
        ? (previewOnly ? "/dashboard/landlord" : "/dashboard/landlord/listings/new")
        : returnTo || "/dashboard/tenant";
      setWelcome({ href, reduced });
    } catch (err) {
      toast.error(
        errorMessage(
          err,
          "We could not finish setting up your account. Try again.",
        ),
      );
      setIsLoading(false);
    }
  }

  if (review)
    return (
      <main className={wizard.shell}>
        <p className={wizard.eyebrow}>Welcome back to Getaway</p>
        <h1 className={wizard.heading}>We need to confirm your account.</h1>
        <p className={wizard.intro}>
          This email belongs to an existing Getaway account that our team checks
          by hand before it can be used. We will email you when it is ready.
          Nothing in the account has changed.
        </p>
        <div className={wizard.navigation}>
          <Link className={wizard.back} href="/">
            Back to explore
          </Link>
          <Link className={wizard.continue} href="/contact">
            Contact support
          </Link>
        </div>
      </main>
    );

  if (welcome) {
    return (
      <section className="getaway-welcome" role="status" aria-label="Welcome to Getaway">
        {welcome.reduced ? <Brand size={42} /> : <WelcomePlayer running onFinish={finish} />}
      </section>
    );
  }

  return (
    <main className={wizard.shell}>
      {selectedRole && <WelcomePlayer running={false} onFinish={finish} />}
      <p className={wizard.eyebrow}>Welcome to Getaway</p>
      <h1 className={wizard.heading}>Travel, host or both?</h1>
      <p className={wizard.intro}>
        You can switch anytime with one login.
      </p>
      <div className={wizard.step}>
        <div className={wizard.choices}>
          {(
            [
              {
                role: "tenant",
                title: "Find a furnished home",
                description:
                  "Search monthly rentals and message owners.",
                icon: MagnifyingGlass,
              },
              {
                role: "landlord",
                title: "Share your property",
                description:
                  "List a home and manage stay requests.",
                icon: House,
              },
              {
                role: "both",
                title: "Travel and host",
                description: "Book stays and manage your own rentals.",
                icon: ArrowsLeftRight,
              },
            ] as const
          ).map((option) => (
            <button
              type="button"
              key={option.role}
              className={wizard.choice}
              aria-pressed={selectedRole === option.role}
              disabled={isLoading}
              onClick={() => handleRoleSelect(option.role)}
            >
              <option.icon size={25} aria-hidden="true" />
              <span>
                <strong>{option.title}</strong>
                <small>{option.description}</small>
              </span>
              <span className={wizard.circle} aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className={wizard.referral}>
          {!showReferral ? (
            <button type="button" onClick={() => setShowReferral(true)}>
              Have a referral code?
            </button>
          ) : (
            <label>
              Referral code
              <input
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                maxLength={10}
                placeholder="Enter code"
              />
            </label>
          )}
        </div>
      </div>
      <div className={wizard.navigation}>
        <Link className={wizard.back} href="/">
          Back to explore
        </Link>
        <button
          className={wizard.continue}
          onClick={handleContinue}
          disabled={!selectedRole || isLoading || !isAuthenticated}
        >
          {isLoading ? "Setting up…" : "Continue"}
        </button>
      </div>
      <p className={wizard.note}>
        By continuing you agree to our{" "}
        <Link href="/terms">terms of service</Link> and{" "}
        <Link href="/privacy">privacy policy</Link>.
      </p>
    </main>
  );
}

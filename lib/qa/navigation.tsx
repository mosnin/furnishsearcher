"use client";

import { useMemo, type ReactNode } from "react";
import {
  AppRouterContext,
  type AppRouterInstance,
} from "next/dist/shared/lib/app-router-context.shared-runtime";
import {
  NavigationPromisesContext,
  PathParamsContext,
  PathnameContext,
  SearchParamsContext,
} from "next/dist/shared/lib/hooks-client-context.shared-runtime";

const suppressed = (method: string) => (href?: string) =>
  console.info(`[qa] router.${method}(${href ?? ""}) suppressed`);

/**
 * Makes `usePathname`, `useSearchParams`, `useParams` and `useRouter` inside a QA
 * screen answer as if the page were at `path`, so a layout that checks the
 * route (the dashboard shell does) renders the screen instead of redirecting.
 * Router calls are logged and ignored: a screen stays put while it is captured.
 *
 * These are Next's own client contexts (the ones `next/navigation` reads), from
 * Next 16.5. If an upgrade moves them, the QA screens are what breaks, and
 * only in development.
 */
export function QaNavigation({
  path,
  params = {},
  children,
}: {
  path: string;
  params?: Record<string, string | string[]>;
  children: ReactNode;
}) {
  const url = useMemo(() => new URL(path, "http://qa.invalid"), [path]);
  const router = useMemo<AppRouterInstance>(
    () => ({
      back: suppressed("back"),
      forward: suppressed("forward"),
      refresh: suppressed("refresh"),
      hmrRefresh: suppressed("hmrRefresh"),
      push: suppressed("push"),
      replace: suppressed("replace"),
      prefetch: () => undefined,
      bfcacheId: "_b_qa_",
    }),
    [],
  );
  const searchParams = useMemo(
    () => new URLSearchParams(url.search),
    [url],
  );
  return (
    <AppRouterContext.Provider value={router}>
      <NavigationPromisesContext.Provider value={null}>
        <PathnameContext.Provider value={url.pathname}>
          <SearchParamsContext.Provider value={searchParams}>
            <PathParamsContext.Provider value={params}>
              {children}
            </PathParamsContext.Provider>
          </SearchParamsContext.Provider>
        </PathnameContext.Provider>
      </NavigationPromisesContext.Provider>
    </AppRouterContext.Provider>
  );
}

import type { ReactNode } from "react";
import type { QaFixture } from "../fixtures";

/** One screen of the QA fixture harness, served at `/qa/<id>`. */
export type QaScreen = {
  /** URL slug: lowercase letters, digits and dashes, unique across areas. */
  id: string;
  title: string;
  /**
   * The URL the page believes it is at (`usePathname`, `useSearchParams`), for
   * example `/dashboard/landlord` or `/search?city=Austin`. Defaults to `/qa/<id>`.
   */
  path?: string;
  /** Route params for `useParams()` (pass them to `params` props yourself). */
  params?: Record<string, string | string[]>;
  /** Merged in order; later files win key by key. */
  fixtures: QaFixture[];
  /** The real layout chain and page, e.g. `<DashboardLayout><Page /></DashboardLayout>`. */
  render: () => ReactNode;
};

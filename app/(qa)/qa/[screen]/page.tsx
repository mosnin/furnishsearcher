import { notFound } from "next/navigation";
import { qaFixturesEnabled } from "../../../../lib/qa/gate";

export const metadata = { robots: { index: false, follow: false } };

/**
 * QA fixture harness: `/qa/<screen>` renders a real page over canned Convex data
 * (docs/qa-fixtures.md). Development only, behind `QA_FIXTURES=1`.
 *
 * The literal `NODE_ENV` check lets a production build drop the harness and
 * its fixtures from the bundle; `qaFixturesEnabled` is the tested gate.
 */
export default async function QaScreenPage({
  params,
}: {
  params: Promise<{ screen: string }>;
}) {
  if (process.env.NODE_ENV !== "production" && qaFixturesEnabled(process.env)) {
    const { screen } = await params;
    const { QaScreenRoot } = await import("../../../../lib/qa/root");
    return <QaScreenRoot id={screen} />;
  }
  notFound();
}

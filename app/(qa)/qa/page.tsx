import { notFound } from "next/navigation";
import { qaFixturesEnabled } from "../../../lib/qa/gate";

export const metadata = { robots: { index: false, follow: false } };

/** Lists the QA fixture screens. Development only, behind `QA_FIXTURES=1`. */
export default async function QaIndexPage() {
  if (process.env.NODE_ENV !== "production" && qaFixturesEnabled(process.env)) {
    const { QaScreenIndex } = await import("../../../lib/qa/root");
    return <QaScreenIndex />;
  }
  notFound();
}

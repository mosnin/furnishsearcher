type QaEnvironment = {
  NODE_ENV?: string;
  QA_FIXTURES?: string;
};

/**
 * The QA fixture harness (`/qa/<screen>`) renders real pages over canned data so
 * data screens can be screenshotted without a Convex backend. It is a
 * development tool only: never on in a production build, and off in development
 * unless `QA_FIXTURES=1` is set for the dev server. See docs/qa-fixtures.md.
 */
export function qaFixturesEnabled(env: QaEnvironment): boolean {
  return env.NODE_ENV !== "production" && env.QA_FIXTURES === "1";
}

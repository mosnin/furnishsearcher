# QA fixture screens

The sandbox and CI cannot reach a Convex deployment, so data screens (dashboards, inbox, listing detail, admin, account) normally render only their loading states. The QA fixture harness renders the **real** layout and page components at `/qa/<screen>` over canned Convex results, so they can be screenshotted and reviewed.

It is a development tool only. `app/(qa)/qa/[screen]/page.tsx` and `app/(qa)/qa/page.tsx` call `notFound()` unless `NODE_ENV !== "production"` and `QA_FIXTURES=1` (`lib/qa/gate.ts`, tested in `tests/qa-harness.test.ts`). The literal `NODE_ENV` check also lets a production build drop the harness and its fixtures from the bundle.

## Run it

```sh
NEXT_PUBLIC_CONVEX_URL=https://placeholder.convex.cloud QA_FIXTURES=1 npx next dev -p 3270
```

Open `http://localhost:3270/qa` for the list of screens. Screenshot with the usual script (1440x900 and 390x844):

```sh
node scripts/qa/shot.cjs http://localhost:3270 <outDir> desktop,mobile /qa/d-shell-landlord-home /qa/c-inbox-landlord
```

Look at every image. The JSON report lists console errors per route. A `[qa] no fixture for query <name> <args> (stays loading)` line means the screen asked for data no fixture provides: add it. A missing mutation or action only logs a warning and resolves to `null` (usually telemetry such as `listingPerformance:observe`).

Expected noise in the report: the root `ConvexClientProvider` still tries `wss://placeholder.convex.cloud` and `/api/auth/get-session` returns 500. Neither affects the screen, which uses the QA client. Map tiles (OpenStreetMap) and remote photo hosts are blocked in the sandbox, so maps render grey.

## How it works

- `lib/qa/fake-convex.ts`: `QaConvexClient` implements the part of `ConvexReactClient` that convex 1.48's React hooks use (`watchQuery`, `query`, `mutation`, `action`, `setAuth`, `clearAuth`, `connectionState`, `logger`). `useQuery`, `usePaginatedQuery`, `useQueries`, `useMutation`, `useAction` and `useConvex().query` run unchanged. Answers are keyed by `getFunctionName(ref)`, for example `inbox:summary`.
- `lib/qa/root.tsx`: wraps the screen in `ConvexProviderWithAuth` with that client, so `useConvexAuth()` reports signed in when the fixture has an `auth` user. It also seeds Better Auth's client session store, so `authClient.useSession()` (`useAuthState`) sees the same user.
- `lib/qa/navigation.tsx`: provides Next's own navigation contexts so `usePathname`, `useSearchParams`, `useParams` and `useRouter` answer as if the page were at the screen's `path`. The dashboard shell checks the route, so without this it would redirect. Router calls are logged and ignored. These are Next 16.5 internals; if an upgrade moves them, only QA screens break, and only in development.
- The screen renders client-side only (nothing during SSR), so fixture data never meets a hydration check.

## Add a screen

Each area edits only its own file, `lib/qa/screens/<area>.tsx` (A, B, C, D, E, F, F2, G, I, V), and its own fixtures under `tests/fixtures/qa/<area>/`. `lib/qa/screens/index.ts` already imports every area file.

```tsx
import DashboardLayout from "@/app/dashboard/layout";
import CalendarPage from "@/app/dashboard/landlord/calendar/page";
import landlord from "@/tests/fixtures/qa/QA/account-landlord.json";
import calendar from "@/tests/fixtures/qa/B/calendar.json";

export const screens: QaScreen[] = [
  {
    id: "b-landlord-calendar",          // URL slug, unique across areas
    title: "Host calendar",
    path: "/dashboard/landlord/calendar", // what usePathname() returns
    fixtures: [landlord, calendar],      // merged in order, later wins per key
    render: () => (
      <DashboardLayout>
        <CalendarPage />
      </DashboardLayout>
    ),
  },
];
```

Render the real layout chain and page, not isolated widgets: dashboard pages inside `app/dashboard/layout`, public pages inside their own layout (`app/listings/layout`, `app/search/layout`). A page that takes `params` as a promise needs one stable promise per screen (`const params = Promise.resolve({ id })` at module level; see `F2.tsx`), and `params` on the screen for `useParams()`.

Shared accounts live in `tests/fixtures/qa/QA/`: `account-landlord.json`, `account-tenant.json`, `account-admin.json` (signed-in user, `users:current`, `inbox:summary`) and `signed-out.json`.

## Fixture format

```json
{
  "auth": { "user": { "id": "auth-user-id", "name": "Maya Chen", "email": "maya.chen@example.test" } },
  "results": {
    "ownerDirectory:list": { "page": [], "isDone": true, "continueCursor": "" },
    "inbox:list": [ { "...": "an array becomes one finished page for a paginated call" } ],
    "messages:listMessages": {
      "$cases": [{ "args": { "conversationId": "c1" }, "result": [] }],
      "$default": []
    },
    "support:submit": { "$error": "Choose a category." },
    "analytics:slow": { "$loading": true }
  }
}
```

- `auth`: the signed-in Better Auth user, or `null` for a signed-out visitor. Omit it to keep the account fixture's user.
- `results`: function name to return value. `$cases` answers by arguments (a case matches when every key it lists is equal), `$error` fails like `userError(text)`, `$loading` stays loading.
- Keep ids consistent: the `_id` in `users:current` must be the id other results use for "you".

## Record fixtures from the real backend code

Hand-written JSON can drift from what Convex returns. The seed fixtures are recorded instead: `tests/helpers/qa-world.ts` seeds a small Austin world (an owner with four rentals, two travelers, an admin, conversations, a stay request, saved homes, a housing request) through convex-test and the real mutations, and `tests/qa-fixtures.test.ts` runs the queries each fixture file needs.

- Normal runs (`npx vitest run`) check that every committed fixture still has the **shape** the live functions return. A backend change that would make a screenshot lie fails there.
- `QA_RECORD=1 npx vitest run tests/qa-fixtures.test.ts` rewrites the files.

Photos: publication requires two `https` photos, so the world uses placeholder `https://qa-photos.example.test/` URLs and recording swaps them for local images in `public/` (`localizePhotos`).

To record a new fixture, add an entry to `entries` in `tests/qa-fixtures.test.ts` (QA owns this file; send the entry to the QA owner, or add your own `tests/qa-fixtures-<area>.test.ts` that reuses `seedQaWorld`, `recordResults` and `shapeOf`). Hand-written JSON is also fine for states the world does not have, such as error or empty states.

## Never

- Never report a data screen as verified without an image of it.
- Never enable `QA_FIXTURES` in a deployed environment. The gate refuses production builds regardless.

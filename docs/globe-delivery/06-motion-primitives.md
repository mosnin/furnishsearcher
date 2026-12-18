# 06 - Motion primitives and focus (area V)

These are the shared micro-interactions from 01 section 12. They use only the tokens in `components/ui-system/motion.css` `:root`, which is now the single motion token source. Each one is in the reduced-motion block, and none delays or replaces a state change. Live specimens are on `/dashboard/design-system` under "Micro-interactions".

## CSS only (no code needed)

- **Press scale.** Applies automatically on `:active`, but not to disabled controls.
  - `.ds-button` and the public text pills scale to `--motion-scale` (.98): `.w-owner-link`, `.w-filter-trigger`, `.w-filter-pills button`, `.w-destinations > button`, `.w-account-pill` and `.w-account-card`.
  - Round icon controls scale to .95: `.w-counter-row button`, `.w-filter-counter button` and `.w-property-round-action`.
  - `.w-icon-button`, `.w-black-button`, `.w-search-submit`, `.w-property-pill` and `.w-property-reserve` already had their own press scale and are unchanged.
- **Chip pop.** Applies automatically when `aria-pressed` turns `"true"` on:
  - `.w-filter-pills button`, `.w-segmented button`, `.w-date-flex button`;
  - `.w-property-pill`, `.w-account-pill`, `.w-calendar-days > button`.

  It is a transition on the registered property `--chip-pop`, so it never plays on mount or when a dialog opens with chips already selected. Use a real `aria-pressed` attribute; a class does not trigger it.
- **Focus.** Every field keeps a visible focus indicator.
  - `.ds-input` shows a `--ds-focus` border plus a 1px ring; it has no second outline.
  - Other controls get the 2px `--ds-focus` outline from styles.css.
  - Only `.w-destination-input input` and `.w-price-fields` inputs stay quiet. Their container shows the focus instead.
  - Do not add `outline: none` to a field without giving it, or its container, another visible indicator.
- **Price slider.** A Base UI `Slider` inside `.w-price-slider` gets a grey track, a black range, and white 24px thumbs with an ink focus ring. Keep the default Base UI part structure: `Root > Control > Track > Indicator`, plus the `Thumb`s.

## Components (`components/public-experience/motion.tsx`)

| Export | Use it for | Notes |
|---|---|---|
| `Reveal` | Home `.w-showcase-header`, `.w-home-story > div`, `.w-story-features article`; `.public-content-section`, `.public-content-grid > *`; search results appended by "load more" | `<Reveal as="section" index={i}>`. `index` staggers by 35ms. Not for property sections, dashboards or horizontal strips. |
| `useReveal()` | The same effect on an element you render yourself | Returns a ref. Also add `className="t-reveal"`. |
| `observeReveal(el)` | Non-React elements | Returns a cleanup. |
| `ScrollProgress` | Legal pages (`.w-legal-document`) and long guides | Render once, anywhere on the page. It is fixed under the 72px header (64px at ≤760px). Pass `target={ref}` and render it as the first child of an inner scroll container to follow that container instead. |
| `CardSkeleton`, `CardSkeletonGrid` | Loading states for property card lists. This replaces `animate-pulse` and `bg-slate-200` placeholders. | `<CardSkeletonGrid count={6} columns={3} label="Loading rentals…" />`. It is shaped like the real card, pulses once, and has one `role="status"` label. On ≤760px it uses 2 columns. |
| `NumberPop` | Real counts: the search result count, dashboard nav counts | `<NumberPop value={n} />`. Only the aria-hidden copy animates. |
| `MotionText`, `SuccessCheck`, `SpinningCounter` | Unchanged | |

How `Reveal` behaves:
- The server HTML and visitors without JavaScript see the content.
- After hydration, one shared `IntersectionObserver` checks where each element starts.
  - Only content that starts below the visible area is hidden (`data-revealed="false"`).
  - It plays `t-content-reveal` once (`data-revealed="true"`) when it scrolls into view.
- Content already on screen is never hidden, and neither is anything under reduced motion. Print output always shows everything.

For a one-time entrance on mount (a panel that appears when opened), keep using the `t-content-reveal` class directly.

## Tokens

- **Motion.** Use only the variables in `motion.css` `:root`: `--motion-fast`, `--motion-normal`, `--motion-enter`, `--motion-ease`, `--motion-scale` (.98) and the named durations. `experience.css` no longer re-declares them.
- **Public colours** (`experience.css` `:root`). Use these in new public CSS instead of literals:

  | Variable | Value |
  |---|---|
  | `--w-ink` | `#242424` |
  | `--w-muted` | `#777` |
  | `--w-line` | `#eee` |
  | `--w-fill` | `#f1f1f1` |

  The existing literals in `experience.css` were swapped for these variables. Before and after screenshots of `/`, `/search` and `/contact` are pixel-identical, except for the search page's `animate-pulse` placeholders, which were captured at a different pulse phase.

## Not added (01 section 12 verdicts)

- Magnetic hover, tilt cards and perpetual shimmer.
- Typing dots. These ship only with real Ably presence (area C).

## Adding motion

Every new animated class goes into the `@media (prefers-reduced-motion: reduce)` block in `motion.css`. `tests/motion-primitives.test.ts` checks the primitives listed here.

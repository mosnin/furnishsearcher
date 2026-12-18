# Area F: 05 H and M checklist

Each 05 section 3 H or M item on an area F route, mapped to the screenshot that shows it (1440x900 `desktop-*` and 390x844 `mobile-*`, taken with `scripts/qa/shot.cjs`). Data states use the QA fixture screens in `lib/qa/screens/F.tsx`.

| Route | 05 item | Screenshot | Result |
|---|---|---|---|
| `/list-your-property` | H: `.public-workflow` steps unstyled | `list_your_property` | Pass |
| `/list-your-property` | M: orphan fourth benefit card, Title Case card titles | `list_your_property` | Pass |
| `/pricing` | M: cramped 28px checkout slabs | `pricing` | Pass: full-width black pills |
| `/about`, `/careers`, `/press`, `/affiliates`, `/success-stories` | M: three "Back to Home" treatments | `about`, `careers`, `press`, `affiliates`, `success_stories` | Pass: back links removed |
| same | M: header and content edges misaligned | same | Pass |
| `/affiliates` | M: Title Case labels, blue-tinted form band | `affiliates` | Pass |
| `/contact` | M: three field styles in one form | `contact` | Pass |
| `/contact` | M: placeholder reads as prefilled | `contact` | Pass |
| `/contact` | M: 28px Title Case submit | `contact` | Pass |
| Legal template (`/terms`, `/privacy`, `/cookies`, `/accessibility`) | M: blue links and TOC, navy rule, placeholder icon, amber notes, response-time promises | `terms`, `privacy`, `cookies`, `accessibility` | Pass |
| Legal template | M: blue "Back to Legal", offset container | same | Pass |
| `/guides/*` | M: grey CTAs that look disabled | `guides_moving`, `guides_travel_nurse`, `guides_corporate_housing` | Pass |
| `/guides/*` | M: Title Case headings | same | Pass |
| `/guides/moving` | M: pastel section bars | `guides_moving` | Pass |
| `/housing-request` | M: `#333` hero band, Title Case | `housing_request`, `qa_f_housing_request` | Pass |
| `/referral` | M: `#333` hero, amber accents, Title Case, 28px buttons, blue-grey band | `referral`, `qa_f_referral`, `qa_f_referral_incomplete` | Pass |
| `/market-insights` | M: Inter on slate-50, shadcn Card | `market_insights`, `qa_f_market_insights_data` | Pass |
| `/market-insights` | M: undersized buttons, "All markets" wraps on mobile | same | Pass |
| `/market-insights` | M: two empty-state treatments | same | Pass |
| `/billing/success`, `/billing/cancel` | M: no navbar or footer, Inter, slate card, loading and sign-in shown together | `billing_success`, `billing_cancel`, `qa_f_billing_success` | Pass |
| 404 | M: off-brand, Title Case, `#1B2A6B` button | `does_not_exist` | Pass |
| `/cities` | M: container widths do not match | `cities` | Fail: the TopCities block is area A's component (handoff to A) |
| `/cities` | M: "All States" select size and Title Case | `cities` | Fail: same component, handoff to A |

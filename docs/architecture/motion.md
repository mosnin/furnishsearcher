# Motion system

One vocabulary, defined as CSS custom properties in `app/globals.css` and mapped into Tailwind (`duration-fast|base|slow`, `ease-standard|out-expo|spring`). Tailwind's default `transition-*` timing is the standard curve at 150ms, so every existing `transition-colors` is consistent without per-call classes.

| Token | Value | Use |
|---|---|---|
| `--dur-fast` | 150ms | color, opacity, focus feedback |
| `--dur-base` | 240ms | component state: open, select, lift |
| `--dur-slow` | 600ms | entrances and reveals |
| `--ease-standard` | cubic-bezier(0.2,0,0,1) | UI state |
| `--ease-out-expo` | cubic-bezier(0.16,1,0.3,1) | entrances, lifts, release |
| `--ease-spring` | cubic-bezier(0.34,1.56,0.64,1) | pops: save heart, chips |

Patterns (adapted from the Amicro micro-transition catalog, MIT, reimplemented without a motion library):

| Pattern | Where | Implementation |
|---|---|---|
| Fade-up reveal, 60ms stagger | section headings, card grids | `<Reveal index={i}>` (one shared IntersectionObserver) |
| Word reveal (blur + rise, 45ms) | hero and key page headlines | `<WordReveal text=… />` (CSS only, SSR-safe) |
| Magnetic CTA (0.35 pull, 45px halo) | primary hero and waitlist CTAs | `<Magnetic>` |
| Tilt card (max 5deg) | marketing feature cards only | `<Tilt>` |
| Card lift + media zoom | listing cards, dashboard cards | `.lift`, `.group` + `.zoom-media` |
| Press | buttons, chips, icon buttons | `.press` (scale 0.97) |
| Pop | save heart, toggles | `.pop[data-active]` |
| Chip spring-in, 40ms stagger | intent chips, tag pickers | `.chip-in` with `--i` |
| Shimmer skeleton | all loading skeletons | `.shimmer` (via `components/ui/skeleton`) |
| Text shimmer | "Understanding your search…" | `.text-shimmer` |
| Typing indicator | messaging (Ably presence) | `<TypingIndicator />` |
| Scroll progress | legal and long-form pages | `<ScrollProgress />` |
| Page entrance (360ms, 8px) | every route | `app/template.tsx` |
| Link underline grow | nav and footer links | `.link-underline` |

Rules:
- Animate only `transform`, `opacity` and `filter`. Never animate layout properties.
- No looping motion except loading indicators.
- `prefers-reduced-motion: reduce` collapses all durations to 1ms and disables reveals, shimmer and typing loops.
- Hover effects are gated behind `@media (hover: hover)`; touch devices get press feedback only.

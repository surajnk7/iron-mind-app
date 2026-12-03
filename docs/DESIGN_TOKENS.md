# Iron Mind design tokens

Source of truth: `src/styles/tokens.css` (Tailwind v4 `@theme static`).
Reference: `docs/reference/ui_reference.pdf` (14 screens).

## How the values were obtained
The PDF screens are raster mockups at inconsistent scales (body text works out to ~9px on a 390px frame),
so absolute pixel sizes cannot be read from them. Instead:

| Kind | Method |
|---|---|
| **Colours** | Medians over masked regions of the native images (e.g. all strongly-saturated blue pixels per page, k-means on the Calendar grid for the heat ramp). Single pixels were not trusted (soft gradients, JPEG noise). |
| **Proportions** | Ratios (icon circle : card height ~0.6, pill aspect ~1.3-1.4, page padding ~5.7% of width) were kept. |
| **Absolute sizes** | iOS minimums: 44px targets, >=12px labels (raised from 11px in Phase 12 for legibility), WCAG AA contrast. |

Measured brand blue varied page to page (`#0E5EF2`-`#2769F0`); the overall median `#1961EE` was rounded to `#1B62EE`.

## Colour
| Token | Value | Source | Notes |
|---|---|---|---|
| brand | `#1B62EE` | measured | 5.2:1 on white |
| brand-strong | `#154FC4` | derived | pressed |
| brand-soft | `#E8F0FF` | derived (Phase 0 approved) | reference circles measured darker (`#DCECFF`/`#D3E1FC`) |
| brand-wash | `#F1F6FF` | derived | banner |
| navy | `#0F2557` | measured (`#112756`) | 14.2:1 on canvas |
| muted | `#5B6B92` | **AA-adjusted** | measured `#697BA1` = 4.2:1 (fails); this is 5.3:1 |
| faint | `#98A5BD` | measured | 2.5:1: **decorative only, never text** (enforced by test) |
| canvas / surface / tint / line | `#F7FBFE` / `#FFFFFF` / `#EEF5FE` / `#E3EBF6` | measured | completed habit = tint, open habit = surface |
| heat 1-4 | `#C7DCFB #A7C4F6 #7BA8F4 #245DDD` | measured (k-means) | levels 1-3 navy text, level 4 white |
| streak / gold | `#F88018` / `#E9A21F` | measured / derived | orange = streak + achievements only |
| tint-green / amber / violet | `#CFF4E1 / #FEEECA / #E6E1FF` | measured / measured / derived | stat icons only (3:1 non-text) |
| danger | `#C8323F` | derived | not in reference (reset data) |

## Typography (Plus Jakarta Sans, self-hosted variable woff2, Latin subset, 32 KB, OFL)
display 56/56 800 - numeral 64/64 800 - h1 28/34 800 - h2 20/26 700 - h3 16/22 700 - body 15/22 500 - caption 13/18 500 - micro 11/14 600.

## Shape / elevation / motion
Radius 8 / 12 / 16 / 20 (cards) / 28 (nav) / pill. Shadows: card, float, cta (blue glow under primary buttons).
Motion 120 / 200 / 360 ms, `cubic-bezier(.22,1,.36,1)`; `prefers-reduced-motion` disables all transitions.

## Deliberate deviations from the reference
1. `muted` darkened for AA (above).
2. Sizes follow iOS minimums rather than mockup pixels.
3. Centre flame button dropped; 4 tabs only (decision Q17). Journey tab uses the bar-chart icon (the Journey screen's own).
4. Icons are Lucide, not the mockup tiles (decision D2/D3). Habit circles are blue, not the mockup's green/orange tiles.
5. Stat-tile labels wrap instead of truncating ("Total Completed Days").
6. Week-strip pills are ~40-46px wide x 56px tall (7 across): under 44px in one axis but 2240px^2 area and above the WCAG 2.2 AA 24px minimum.
7. Header text on **Night** is white (decision D1, Option B).

## Mockup inconsistencies noticed (not copied)
Home strip shows 18 = Thursday while Calendar shows Sept 18 2026 = Friday; Journey says "Sep 2025"; Day 30 labelled "Halfway Vibes";
wall shows "24/100 completed" with 23 filled; typos "Compled", "Keeo going".

## Bug log (found by visual verification)
- **tailwind-merge stripped custom type classes.** It read `text-h3`/`text-caption`/`text-micro` as colours and deleted the real
  colour/size class beside them: primary buttons rendered navy-on-blue, nav labels 15px instead of 11px, pills/heat cells 15px instead of 13px.
  Fixed with `extendTailwindMerge` in `src/lib/utils.ts`; guarded by `utils.test.ts` (covers the exact class order Button emits).
- Focus ring faded in from `currentColor` because `transition-colors` animates `outline-color`: fixed with a constant outline colour.
- Grid blow-out at 320px (min-content of the week strip): fixed with `min-w-0`.
- Stat-tile labels truncated at 390px: fixed (see deviation 5).

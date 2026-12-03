# Phase 6 — Challenge screens

Source: spec 3.4 (challenge system), 5.8/5.9 (flows), 7.12 (visuals), 7.15 (empty states); reference pages
"Challenges" and "Current Challenge".

## Screens
**`/challenge` — Challenges (tab)**
- Intro line and mountain art.
- **Current Challenge** card: progress ring, name, tagline, `n / N Days`, bar; opens the detail screen.
- If nothing is active the same slot shows the state: *No challenge selected* (offers Start 100),
  *Ready for the next level* (offers the next tier), or *Every challenge complete*.
- **Completed**: one row per finished tier with its completion date (spec: "Completed Challenges").
- **Next Challenges**: the locked tiers, always visible and never hidden (spec 7.12), each with a motivating
  line: "Unlocks in 76 days" for the tier right after the active one, otherwise "Unlocks after the 200 Day Challenge".

**`/challenge/current` — Current Challenge**
- Title, tagline, gauge `24 / 100 Days`.
- Stats: Current Streak, Perfect Days, Restores Used, Pauses Used (lifetime counts, as in the reference).
- **Day Wall**: one circle per day of the challenge, the first `progress` filled. Today's circle is ringed: the
  last filled one when today already counts, otherwise the next one to earn. Longer tiers page through blocks of
  100 days ("Days 101–200") so the screen never carries more than 100 circles; it opens on today's block.
- **Upcoming Milestones**: the next three, with the spec's titles.
- Continue Journey → Home.
- With nothing active the screen redirects to the list.

## Rules shown here (all derived from the engine, nothing stored)
- Tiers unlock in order 100 → 200 → 365 → 1000; a tier is *completed*, *active*, *available* (can start now) or *locked*.
- Progress is the streak and **carries over between tiers** (Q2): starting 200 right after 100 reads `100 / 200`,
  the wall shows 100 filled circles; it returns to 0 only if the streak breaks (the challenge stays active).
- Starting a challenge is one tap (spec 5.9 "Start Now"); it can only be started when offered.
- Locked tiers cannot be started; the list never shows a button on them.

## Code map
`src/features/challenge/`: `view-model.ts` (rows, wall, stats, unlock hints; pure) · `challenge-screen.tsx` ·
`current-challenge-screen.tsx` · `day-wall.tsx` · `art.tsx` (mountain, tier medallion; original SVG) ·
`src/components/shared/progress-ring.tsx`.

## Decisions to confirm
1. Upcoming-milestone captions use the spec's titles (Momentum Builder, Momentum Master, Century Champion);
   the reference art says "Halfway Vibes" / "Champion".
2. The reference's back arrow and trophy icon on the *list* are left out: it is a tab root with the bottom
   nav, and the trophy has no defined action. The detail screen keeps its back arrow.
3. The "Bigger challenges await you!" banner is decorative (no link).
4. Tier taglines ("Deeper habits. Stronger you." …) are from the reference; the detail hero line "Small steps.
   Big changes." is the reference's for the 100 tier, the list line is reused for the others.
5. The mountain art and tier medallions are drawn in SVG (no source images in the asset set).
6. The wall pages by 100 for tiers above 100 (reference shows only the 100 wall).

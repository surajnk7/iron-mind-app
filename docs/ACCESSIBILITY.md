# Accessibility (Phase 12)

Target: WCAG 2.2 level AA on every screen, on a phone, with a keyboard, with a screen reader, with larger text and with reduced motion.
It is checked automatically (`npm run e2e:a11y`) and the findings below were fixed in Phase 12.

## What is in place
- **Structure.** Every screen has one `<main>`, one `<h1>` and headings that only step down one level. The tab bar is a labelled `<nav>`. Lists are real lists; the calendar is a labelled grid.
- **Names.** Icon-only buttons have a text name (`Close`, `Back`, `Edit DSA`, `Previous month`). A control's name always contains its visible text, so voice control ("tap Update") works. Decorative art and icons are hidden from screen readers.
- **State is never colour alone.** Missed, paused (dashed outline), restored (gold dot) and done days also carry a spoken label (for example "Thursday October 1, 4 of 4 habits, done"). Locked challenges say "Locked".
- **Forms.** Every field has a label, errors are announced (`role="alert"`), hints are tied to their control with `aria-describedby`, disabled primary buttons explain why.
- **Dialogs and sheets** use the native `<dialog>`: the page behind is inert, Tab stays inside, Esc closes (unless a save is running), and focus moves in and comes back. If the control that opened a sheet was replaced while it was open (a row that re-rendered, a habit that moved), focus lands on the page's main area instead of falling to the top of the page. The celebration screens do the same and put focus on their primary button.
- **Focus.** One consistent, visible focus ring on every control. Visually hidden native controls (radios, switch) draw the ring on their visible face.
- **Touch targets.** 44 px minimum for buttons, links, rows and tabs. The one deliberate exception is the date squares in the Journey grid (33 px) and the Calendar (about 40 px): a dense grid of dates cannot be 44 px on a 320 px screen. They meet WCAG 2.2 AA (24 px, criterion 2.5.8) and each date is also reachable by keyboard.
- **Contrast.** Text and controls meet AA. The tokens were measured and adjusted in Phase 1 (`docs/DESIGN_TOKENS.md`), and axe reports no contrast failures on any screen or state.
- **Text size.** Type is in `rem`, so it follows the reader's browser or system text size. Layouts reflow rather than clip or scroll sideways, checked at 200% on a 390 px phone, 175% on 360 px and 150% on 320 px. Buttons grow taller instead of cutting their label; the two stat cards go to one column when two would not fit. The tab bar labels and the Home week-strip labels are capped at about 130% of their normal size, because past that they would overlap their neighbours.
- **Zoom.** Pinch zoom is never disabled.
- **Reduced motion.** With "reduce motion" on, animations and transitions are effectively off, framer-motion honours the setting, and confetti is not drawn.
- **Language.** `lang="en"`.

## Fixed in Phase 12
| Finding | Fix |
|---|---|
| The Current Challenge link's accessible name did not contain its visible text | Removed the custom label; the card's own text is the name |
| "Erase all data" heading skipped a level on Backup & Restore | It is now an `h2` |
| Onboarding had no `<main>` landmark | Added (also for the "can't set up here" notice) |
| Focus dropped to the top of the page after closing Edit habit, and after a celebration | Sheets and celebrations remember where focus was and put it back, or on `<main>` |
| Settings jumped while saved data loaded (layout shift 0.62) | Reserved space for the profile and rows while loading |
| Journey, Calendar, Challenge, Backup, Home overflowed sideways at large text | Grid columns can shrink, buttons wrap, decorative art no longer scales a margin, the day-detail header wraps, the stat grid chooses its columns by available width |
| Tab bar and week-strip labels overlapped at large text | Capped their growth (see above) |
| The internal style-guide page shipped to users | Now development-only (404 in production) |
| Smallest text (11 px) was flagged as hard to read | The smallest size is now 12 px |

## How it is tested
`npm run e2e:a11y` runs three browser suites against the production build:
- `a11y_routes`: axe-core (WCAG 2.0/2.1/2.2 A and AA plus best practices) on all 17 screens at 320, 390 and 768 px with realistic saved data.
- `a11y_states`: axe plus focus handling in each sheet (day details, edit habit, erase, news categories, iOS install) and both celebration screens; also the Restore and Pause forms and a completed Home. Checks the dialog has a name, focus moves in, Tab is trapped, Esc closes, focus returns.
- `a11y_keyboard`: tabs through every screen checking each stop shows a focus ring, measures every control's size, checks reduced motion, and checks for sideways scrolling at the larger text sizes above.

Automated checks find roughly half of real accessibility problems. Before a release, also try the app with a screen reader (VoiceOver on iPhone, TalkBack on Android) and with a hardware keyboard, using the checklist in `docs/RELEASE.md`.

## Known limits
- Date squares are smaller than 44 px (explained above).
- Text on the tab bar and week strip stops growing past about 130%.
- News article titles come from the publisher and are read in their own wording.

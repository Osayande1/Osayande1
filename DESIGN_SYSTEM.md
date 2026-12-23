# ARCHSPHERE — Design System

**Status:** Phase 1 tokens, second-stage visual redesign, 2026-12-23. Navy and
bright cyan are retired; deep teal is the single primary-action colour.
**Source of truth for code:** `client/src/theme.css` (tokens, frame, backgrounds),
`client/src/ui.tsx` (shared kit), `client/src/AppIcons.tsx` (icons), `client/src/Shell.tsx`
(navigation frame), `client/src/data.ts` (divisions, stages).
**Companion documents:** `BACKGROUND_DESIGN.md` (backgrounds, both themes),
`REDESIGN_PLAN.md` (navigation architecture and the Phase 2–8 roadmap).

This document is the approved design direction for the redesign. The identity is
deep graphite and refined charcoal in the dark theme, warm architectural white
in the light theme, sophisticated neutral greys, deep teal as the single
primary-action colour, and restrained bronze for brand moments only. No navy
backgrounds, no bright cyan, no gold everywhere, no gradient or glow behind
content, and no technical grid behind scrolling pages. Colour communicates
meaning, importance and interaction — nothing else.

---

## 1. Brand

- **Name:** ARCHSPHERE. Always one word, always capitals in the interface.
- **Wordmark:** IBM Plex Mono, bold, letter-spacing `0.2em` (`0.28em` on the boot
  splash). Bronze (`--bronze-bright`) on dark, bronze (`--bronze`) on light.
- **Mark:** `BrandMark` (`client/src/AppIcons.tsx`) — a drafting-compass / target
  roundel in deep teal (`--accent`) with a bronze diamond. Used at 36–40 px in the shell
  and 80 px on the boot splash. Never redrawn, never recoloured outside the
  token palette.
- **Voice in the interface:** plain, professional, honest. No invented data,
  no fake success states. An empty workspace says it is empty. AI output is
  labelled as guidance, never as certified engineering or approval
  ("AI GUIDANCE IS NOT PROFESSIONAL APPROVAL", status bar).
- **Tagline (landing / boot):** "ARCHITECTURE · ENGINEERING · CONSTRUCTION".
  **Product line:** "The whole life of a building, in one connected platform."

## 2. Colour palette

### 2.1 Brand colours

| Role | Token | Dark value | Light value | Use |
|---|---|---|---|---|
| Accent — deep teal (primary action, links, focus, selection) | `--accent` | `#14606e` | `#14606e` | Primary buttons, active states, links, focus rings, pressed tools |
| Accent text on filled accent | `--on-accent` | `#ffffff` | `#ffffff` | Text on a filled accent button |
| Accent soft (text/icons) | `--accent-soft` | `#2a7d8c` | `#0f4c57` | Icons, secondary links, chart lines |
| Bronze (brand metal, brand moments only) | `--bronze` | `#b08d57` | `#8a6d3f` | Wordmark, "New project", premium markers |
| Bronze bright | `--bronze-bright` | `#c09a68` | `#b08d57` | Wordmark on dark, brand highlights |
| Amber (attention / warning) | `--amber` | `#d99a2b` | `#b45309` | Warnings, pending states, progress |
| Success | `--success` | `#3aa981` | `#047857` | Passed checks, healthy, delivered |
| Danger | `--danger` | `#d64545` | `#b91c1c` | Failed checks, overdue, destructive actions |
| Warning text | `--warning-text` | `#e0a63c` | `#92400e` | Warning copy on a surface |
| Text on bronze | `--on-bronze` | `#ffffff` | `#ffffff` | Text on a filled bronze button |

Teal is the one interactive colour: primary actions, links, focus-visible,
selection and pressed tool states are all teal. Bronze is for brand moments
only (wordmark, New project, premium markers) — never a pressed/active state,
never side by side with teal as a competing fill. There is no `--cyan` token;
it was deleted with the navy identity.

### 2.2 Neutrals — dark theme (explicit choice)

Deep graphite and refined charcoal, plain canvas (`background: var(--bg)` —
no navy gradient, no radial glows):

| Token | Value | Use |
|---|---|---|
| `--bg` | `#17191d` | App canvas |
| `--surface` | `#1e2126` | Panels, cards, menus |
| `--surface-2` | `#23272d` | Alternate surface, ribbons, model viewport |
| `--surface-3` | `#26292f` | Raised surface, hover |
| `--text` | `#f2efe9` | Primary text |
| `--dim` | `#9aa0a6` | Secondary text, labels |
| `--faint` | `#6f747a` | Placeholders, tertiary text |
| `--border` | `#33373d` | Hairline borders |
| `--border-strong` | `#4a4f55` | Strong borders, input borders, scrollbar thumb |
| `--ink` | `#17191d` | Blueprint paper (dark) |
| `--ink-2` | `#1e2126` | Blueprint paper, deeper |
| `--graphite` | `#17191d` | Graphite neutral |
| `--graphite-2` | `#23272d` | Graphite neutral, raised |

### 2.3 Neutrals — light theme

Warm architectural white; the same tokens, flipped. The light theme is
complete on shell surfaces — shell, rail, project browser, command bar,
status bar and phone tab bar all read these tokens and flip together:

| Token | Value | Use |
|---|---|---|
| `--bg` | `#faf8f4` | App canvas |
| `--surface` | `#ffffff` | Panels, cards, menus |
| `--surface-2` | `#f4f1ea` | Alternate surface, ribbons, model viewport |
| `--surface-3` | `#ece8df` | Raised surface, hover |
| `--text` | `#17191d` | Primary text |
| `--dim` | `#5b6066` | Secondary text, labels |
| `--faint` | `#8a8f94` | Placeholders, tertiary text |
| `--border` | `#e3ddd2` | Hairline borders |
| `--border-strong` | `#c9c2b4` | Strong borders, input borders, scrollbar thumb |
| `--ink` | `#ece8df` | Blueprint paper (light) |
| `--ink-2` | `#e3ddd2` | Blueprint paper, deeper |
| `--graphite` | `#23272d` | Graphite neutral |
| `--graphite-2` | `#33373d` | Graphite neutral, raised |

Light is a working theme, not a washed-out dark theme: text contrast meets
4.5:1 for body text in both themes; teal stays `#14606e` in both, and
`--accent-soft` darkens to `#0f4c57` on light so links and icons stay
readable. Success and danger use light-safe values (`#047857` / `#b91c1c`).

### 2.4 Status language (one language, both themes)

One status vocabulary everywhere — draft / in review / approved / superseded
for records; on track / at risk / critical / complete / getting started for
health (`RAG` in `ui.tsx`); overdue / soon / upcoming for attention.
Status is shown with a mono uppercase label plus a colour dot, never colour
alone.

## 3. Typography

- **Sans:** Archivo (variable, 400–800), self-hosted. Headings and body.
  `font-sans: "Archivo", system-ui, sans-serif`.
- **Mono:** IBM Plex Mono (400/500/600), self-hosted. Codes and figures
  only: project/division codes, dates, money, quantities, the wordmark.
  `font-mono: "IBM Plex Mono", ui-monospace, monospace`.
- **Scale** (`@theme` in `theme.css`, Phase 6): xs 12/17 (meta/chips floor),
  sm 15/22 (workhorse body), base 16/25 (reading), lg 18/28, xl 20/28,
  2xl 24/32, 3xl 30/36, 4xl 36/40, 5xl 48/52.
- **Rules:**
  - Page titles (`.page-title`): 24 px phone, 30 px desktop, bold, tight
    tracking. Division titles 24/28 px. Panel titles 16 px bold.
  - Labels are sentence case, sans, 12.5–13 px semibold (`.section-label`,
    `labelCls`). No uppercase mono eyebrows; the only capitals left are
    the ARCHSPHERE wordmark/tagline, acronyms (BOQ, BIM, AI…) and
    drawing-sheet stamps/annotations (NOT FOR CONSTRUCTION, PARAPET).
  - Status/health chips: sentence case, 11.5 px semibold, colour dot plus
    text — never colour alone.
  - Table headers: 12 px semibold, sentence case. Table cells: 14 px,
    `font-variant-numeric: tabular-nums`.
  - Body copy: 15–16 px, relaxed leading. Nothing actionable below 12 px;
    11 px is reserved for codes, figures and badges. No 8–10 px text.
  - Long explanations fold into expandable `.explain` panels (one calm
    summary line, detail on demand). Safety caveats — AI is not approval,
    concept is not construction-ready — always stay visible.
  - Reading views cap at ~1280 px (`max-w-6xl`); working canvases (the
    project workspace: Studio, Build tables, Site) use `.workspace-wide`
    and take the full shell width.
  - Saved views are labelled by where they live: Build table views and
    the Studio view are kept on this device only (localStorage); BIM
    Explorer views are saved to the project record on the server.
  - Money and quantities are tabular numerals, never proportional.

## 4. Iconography

- **Set:** `AppIcons.tsx` — single-colour stroke icons (`AppIcon`,
  `BrandMark`, `divisionIcon`). No emoji in the interface.
- **Sizes:** rail 21 px, phone tab bar 24 px, tree 18 px, inline tools 16 px,
  panel headers 18 px.
- **Colour:** icons inherit text colour; active icons use `--accent-soft`
  (`#2a7d8c` dark / `#0f4c57` light); brand moments use bronze.
- **Division icons:** one icon per division, stable across rail, tree, phone
  sheet and dashboard (`divisionIcon` in `AppIcons.tsx`). Do not invent a
  second icon for the same division.
- **Meaning:** icons always pair with a text label in navigation (rail labels,
  tab labels, tree labels). Icon-only buttons carry an `aria-label`.

## 5. Navigation

Full architecture in `REDESIGN_PLAN.md` §1. Summary of the standard:

- **One shell** (`Shell.tsx`): module rail (78 px, ≥1024 px), project
  browser / model tree (254 px, ≥1536 px), command bar, scrolling workspace,
  permanent status bar, phone tab bar (5 items, <1024 px), "All modules"
  bottom sheet (phone "More").
- **Project switching** preserves the current tab; the project switcher sits
  in the command bar.
- **Global search:** Ctrl/⌘K, debounced 220 ms, deep-links to the record it
  found; results as a dropdown on desktop, a bottom sheet on phone.
- **Notifications:** derived attention list (overdue / soon / upcoming),
  never invented; bell badge counts overdue only.
- **Profile / help menus:** dropdown on desktop, full-width bottom sheet on
  phone; Escape closes; overlays never move the scroll underneath.
- **Theme:** Settings → Appearance (Light / Dark / System), plus quick switches in the profile menu, header, More sheet, landing and sign-in — all writing the same saved choice. Light is the default (see §13).
- **Deep links:** hash routing (`#/project/12/studio`, `#/home`, `#/billing`…);
  refresh and back/forward restore the exact view.

## 6. Buttons and controls

- **Primary:** deep-teal fill (`--accent`), `--on-accent` text, 11 px min-height
  (`min-h-11`), radius 6 px, bold 14 px. One primary action per form/panel.
- **Bronze:** bronze fill, `--on-bronze` text — reserved for "New project" and
  founder/commercial brand moments only.
- **Ghost/secondary:** transparent, `--border-strong` border, `--text` text;
  hover border accent.
- **Danger:** red border/text, red tint on hover; used for sign-out and delete.
- **Tool buttons** (`.app-tool`): 40 px min-height, `--surface` fill, hairline
  `--border`, 12 px bold; hover border teal; `aria-pressed="true"` state is a
  teal border and teal tint (not bronze — bronze is brand-only).
- **Ribbon** (`.app-ribbon`): grouped tools in a `--surface-2` bar with a
  hairline border.
- **Sizing:** every interactive element is at least 44 px tall on touch
  (`min-h-11`); base rule in `theme.css` gives buttons/inputs/selects a
  32 px minimum everywhere.
- **States:** hover (border accent), active (translateY 1 px), focus-visible
  (2 px accent outline, 2 px offset), disabled (`cursor: not-allowed`,
  60% opacity). No button without a working action — a button that cannot
  act yet is not rendered, or is disabled with a reason next to it.
- **Touch:** `-webkit-tap-highlight-color: transparent`; no hover-only
  information on phone.

## 7. Cards and panels

- **`.app-panel`:** flat stepped surface — `background: var(--surface)`,
  1 px hairline `var(--border)`, radius 8 px (`--radius`). No gradient, no
  shadow stack, no accent tick. Header (`.app-panel-head`) is a plain
  hairline divider; no accent→bronze wash, in either theme.
- **`.model-viewport`:** the 3D/model surface — neutral hairline border,
  plain tonal `var(--surface-2)` ground. No glow, no grid lines, no
  drop-shadow on the SVG.
- **`.app-ribbon`:** toolbar bar, radius 8 px, `--surface-2`, hairline border.
- **Spacing:** panel padding 16 px (20 px ≥640 px); panel gaps 12 px;
  page max width 1680 px (`max-w-6xl` remapped in the app).
- **Elevation:** panels sit on the app canvas; menus/sheets sit above with
  `shadow-2xl` and a scrim (`bg-black/60` on phone).

## 8. Tables and grids

- Headers mono 10 px uppercase, `tracking 0.08em`, `--dim`.
- Cells 13 px, tabular numerals; money right-aligned.
- Row hover: surface-3 tint. Selected row: accent tint + bronze left bar.
- Dense data (BOQ, quantities, registers): 12–13 px rows, dividers
  `border-white/10` (dark) / `border` (light); no zebra striping except
  `.app-panel` stat grids (`gap-px` over a border colour).
- Grids of cards: 1 column on phone, 2 on tablet, 3–4 on desktop; gaps 8–12 px.

## 9. Charts

- Recharts. Chart lines/bars use `--accent`, `--bronze`, `--amber`,
  success and danger only; grid lines use `--border` at low opacity;
  axis labels mono 10 px `--dim`.
- Every chart has a text alternative: the same numbers in a table or a
  one-line summary underneath. A chart never carries a number that does not
  also exist as a record.
- No invented series, no smoothed "projection" without a labelled
  assumption and a confidence note.

## 10. Forms

- **Kit:** `Field` (label + control), `inputCls`, `labelCls`, `primaryBtn`,
  `ghostBtn`, `ErrorLine`, `FIELDS` (server-derived field metadata) in `ui.tsx`.
- **Labels:** mono 10 px bold uppercase, `--dim`, above the control.
- **Inputs:** radius 6 px, `--border-strong` border, surface-2 background,
  44 px min-height, focus border accent + 3 px accent ring at 14% opacity.
- **Validation:** client-side checks first (required, ranges), then the
  server error shown verbatim in `ErrorLine`. Errors are red text, never
  colour alone — the message names the field and the fix.
- **Required data is required:** source and date on prices, location on
  projects, name on records. A form never submits silently with a missing
  required field.
- **Dates:** `YYYY-MM-DD` inputs; displayed as e.g. "12 Dec 2026".

## 11. Dropdowns and menus

- Desktop: absolute dropdown under the trigger, `min(92vw, 24rem)` wide,
  radius 8 px, border, surface background, `shadow-2xl`.
- Phone: full-width bottom sheet (`fixed inset-x-0 bottom-0`), grab handle,
  `max-h-[88dvh]`, internal scroll, `pb-safe`.
- Menu items: 44 px min-height, left-aligned, bold 14 px; destructive item
  last, red.
- Menus close on Escape, on scrim tap, and after a successful action.
- The search dropdown follows the same rules (bottom sheet on phone).

## 12. Dialogues and modals

- Sheets and dialogs are `role="dialog" aria-modal="true"` with a labelled
  heading and a visible close button (44 px).
- Overlays never re-anchor content: sheets are `fixed` to the viewport, never
  to a wrapped header row (the earlier half-off-screen bug).
- Focus stays inside while open; Escape closes and returns focus.
- Confirmations name the consequence ("Deletes the entry. Catalogue lines
  stay, unlinked.") before the destructive button.

## 13. Theme switching

- **One rule everywhere (founder instruction, 23 Dec 2026): LIGHT is
  the default** for every new visitor and every new account. The theme
  changes only on an explicit tap in Settings (Light / Dark / System)
  or on a quick Light/Dark switch, which writes the same saved choice.
  It never follows the phone's dark setting by default ("System" is an
  explicit choice), and drag/swipe/pull-to-refresh can never flip it
  (`overscroll-behavior-y: none`; a refresh re-reads the saved choice).
  The landing preview, sign-in, Home, Projects and every division show
  the same theme. The choice is stored on the device in
  `localStorage["archsphere-theme-choice"]` and, for signed-in
  accounts, on the account (`app_users.theme_preference`, migration
  0032), applied on boot and at sign-in. The pre-Settings
  `archsphere-theme` key is retired, not migrated.
- **Scope:** the attribute `data-theme="dark" | "light"` on the
  `.archsphere-app` root (workspace, sign-in, boot splash) and the
  `.archsphere-theme` root (public landing page), both reading the
  same token blocks in `theme.css`.
- **Toggle:** a visible Dark/Light switch in the landing header, the
  sign-in header, the workspace header (desktop), the phone More sheet
  and the profile menu, showing the current theme and switching
  immediately with no reload. Changing it anywhere changes it
  everywhere and is remembered.
- **`dark:` variants:** Tailwind `dark:` utilities apply inside
  `.archsphere-app` only when the theme is dark
  (`:not([data-theme="light"])`); in light mode the base (light) classes
  win. New code must not rely on `dark:` to fix light-mode contrast —
  use tokens.
- **Rule — tokens, not hexes:** new and edited code uses CSS variables
  (`var(--surface)`, `var(--text)`, `var(--border)`, `var(--accent)`,
  `var(--bronze)`, …) or the shared kit classes. Hardcoded hex colours
  are not added. Phase 1 (tokens) migrated the shell surfaces and the
  listed component files: shell surfaces carry zero hardcoded hexes, and
  the retired navy/cyan values appear nowhere in client code. Hexes that
  remain are content colours — building-material and discipline palettes,
  printed drawing sheets, and chart/room ramps whose values are the token
  values above (hex strings, because shading and alpha-suffix code needs
  hex).

## 14. Notifications and alerts

- **Notifications panel:** the derived attention list — dated tasks,
  programme finishes, materials needed, servicing, warranties, downstream
  reviews. Empty means nothing is dated or pending; the panel says so.
- **Severity:** overdue (red), soon ≤7 days (amber), upcoming ≤30 days
  (teal). Badge on the bell counts overdue only.
- **Inline alerts:** red tint panel for failed checks / errors, amber for
  warnings, accent for information. Every alert names what to do and where.
- **Toasts:** short confirmations ("Price recorded with its source and
  date.") in `role="status"`; errors stay visible until dismissed.

## 15. Loading and progress

- **Boot splash:** brand mark, wordmark, division ticks, "OPENING
  WORKSPACE…" — the app itself, never a website spinner.
- **View loading:** `ViewLoading` — panel, mono eyebrow, title, pulsing
  progress bar.
- **Progress bars:** `ProgressBar` in `ui.tsx`, amber by default, labelled
  with the percentage.
- **Skeletons:** panels render their shell with a progress bar while data
  loads; no fake content, no shimmering placeholder rows pretending to be
  records.
- **Long operations** (AI answers, weather fetch): an honest "working"
  state with a timeout (AI 25 s, weather 15 s) and a plain error if it fails.

## 16. Empty and error states

- **Empty:** dashed-border panel, bold title, one plain sentence saying
  what is missing and what to do next ("Create one real project and every
  division gets something to work on."). Never a fake sample row.
- **Error:** `ErrorLine` — red text with the server's message; retry button
  where a retry can help ("Search couldn't run. Try again in a moment.").
- **Not found / no project:** the shell asks rather than opening an empty
  imitation ("{Division} works on a project — pick one").
- **Offline / failed load:** the dashboard shows its error state with a
  retry; the shell itself never goes blank.

## 17. Tooltips

- `title` attributes on icon-only buttons and truncated values; full value
  in `title` wherever text is truncated.
- Tooltips are a supplement, never the only place a meaning lives: a control
  that needs explanation gets a visible label or a help line, not only a
  hover tip (hover does not exist on phone).

## 18. Animation and motion

- **Timing:** 140 ms ease for hover/border/colour; 420 ms
  `cubic-bezier(0.2, 0.8, 0.2, 1)` for the splash-in.
- **Live indicator:** 2.2 s pulse on the green dot (status bar, browser
  footer); 7 s slow spin on the splash ring.
- **Backgrounds:** static. No animated grids, no parallax, no moving
  contours (see `BACKGROUND_DESIGN.md`).
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` disables
  splash, spin and pulse animations and forces transition durations to
  0.01 ms. Motion is never required to understand a state.

## 19. Backgrounds

See `BACKGROUND_DESIGN.md`. Summary: plain tonal surfaces by default — the
app canvas and the scrolling workspace are flat `var(--bg)` in both themes,
with no navy gradient, no radial glows and no grid behind scrolling
content. Architectural treatments are selective and token-based: the
drafting grid belongs on the Studio canvas only (`.bg-drafting`), contours
on the Site map header only (`.bg-contour`), and the blueprint grid on a
division header (`.bg-blueprint`); `.blueprint-grid` is now a plain
graphite dark section with no grid. Never behind tables, forms or body
text, and never at the cost of readability.

## 20. Token table (complete)

Light is the default (`.archsphere-app` with no attribute, or
`data-theme="light"`); dark is `.archsphere-app[data-theme="dark"]`
only. Both sets live in `theme.css`.

| Token | Dark | Light |
|---|---|---|
| `--bg` | `#17191d` | `#faf8f4` |
| `--surface` | `#1e2126` | `#ffffff` |
| `--surface-2` | `#23272d` | `#f4f1ea` |
| `--surface-3` | `#26292f` | `#ece8df` |
| `--text` | `#f2efe9` | `#17191d` |
| `--dim` | `#9aa0a6` | `#5b6066` |
| `--faint` | `#6f747a` | `#8a8f94` |
| `--border` | `#33373d` | `#e3ddd2` |
| `--border-strong` | `#4a4f55` | `#c9c2b4` |
| `--accent` | `#14606e` | `#14606e` |
| `--on-accent` | `#ffffff` | `#ffffff` |
| `--accent-soft` | `#2a7d8c` | `#0f4c57` |
| `--bronze` | `#b08d57` | `#8a6d3f` |
| `--bronze-bright` | `#c09a68` | `#b08d57` |
| `--amber` | `#d99a2b` | `#b45309` |
| `--ink` | `#17191d` | `#ece8df` |
| `--ink-2` | `#1e2126` | `#e3ddd2` |
| `--graphite` | `#17191d` | `#23272d` |
| `--graphite-2` | `#23272d` | `#33373d` |
| `--success` / `--success-soft` | `#3aa981` | `#047857` |
| `--danger` / `--danger-soft` | `#d64545` | `#b91c1c` |
| `--warning-text` | `#e0a63c` | `#92400e` |
| `--on-bronze` | `#ffffff` | `#ffffff` |
| `--radius` | `8px` | `8px` |
| `--space-surface` | `var(--surface)` | `var(--surface)` |
| `--space-surface-alt` | `var(--surface-2)` | `var(--surface-2)` |
| `--space-muted` | `var(--dim)` | `var(--dim)` |
| `--space-border` | `var(--border)` | `var(--border)` |
| `--space-accent` | `var(--accent)` | `var(--accent)` |

The public `:root` set is the light set and never follows
`prefers-color-scheme`; `.on-dark` / `.blueprint-grid` carry the
dark set for deliberately dark landing sections. There is no `--cyan`
token.

### The rule

> **New code uses tokens, not hardcoded hexes.** If a colour is needed,
> it is a token in `theme.css` (or a documented addition to the token
> table above). A hardcoded hex in new code is a review failure. The
> exceptions are content colours that are genuinely material/discipline
> data or printed-sheet colours, and hex-string ramps (charts, rooms,
> scores) whose values are the token values in the table above.

---

## 21. What the next phase must do with this document

Phase 1 (tokens) is done: navy/cyan retired, teal primary, bronze
brand-only, flat shell surfaces, light theme complete on the shell.
Later phases build on these tokens without reintroducing hardcoded
chrome colours, gradients or grids behind content, and re-verify
contrast (4.5:1 body text) and the 390 px phone layout in both themes.

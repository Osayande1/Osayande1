# ARCHSPHERE — Background Design System

**Status:** Phase 1 foundation, new directive (23 sections, Phases 1–8), 2026-12-23.
**Code:** `client/src/theme.css` — `.archsphere-app` background,
`.app-scroll` grid, `.blueprint-grid`, `.model-viewport`, and the utilities
`.bg-blueprint`, `.bg-drafting`, `.bg-contour`.
**Companion:** `DESIGN_SYSTEM.md` (tokens, components), `REDESIGN_PLAN.md`
(Phase 2–8 roadmap).

ARCHSPHERE's backgrounds are architectural drawings, not decoration. A
background should make the user feel they are standing over a drawing board:
a blueprint grid, a drafting sheet, a contour survey, a wireframe model.
Nothing photographic, nothing gradient-for-gradient's-sake, nothing that
competes with the record on top of it.

---

## 1. Principles

1. **Backgrounds are the quietest layer.** Content contrast comes first.
   A background that makes text harder to read is a defect, not a style.
2. **Architectural elements only.** Blueprint grid, drafting lines,
   topographic contours, wireframes, silhouettes. No blobs, no aurora
   gradients, no stock imagery as a background.
3. **One background per surface.** The app canvas has one treatment; a
   panel may add one more; a hero may add one more. Never stack three.
4. **Theme-aware by construction.** Every background utility reads the
   theme tokens (`--accent`, `--bg`, `--surface`) and works in dark and
   light. A utility that only looks right in dark is unfinished.
5. **Static.** Backgrounds never animate, never parallax, never scroll
   at a different speed from content.
6. **Honest.** A contour pattern is a pattern, not a survey. A wireframe
   is drawn from the real model where one exists; where no model exists,
   no wireframe is faked.

## 2. The architectural vocabulary

### 2.1 Blueprint grid

Fine grid + major grid, accent lines at very low opacity.

- **Dark:** fine lines `rgba(47, 182, 217, 0.07)` at 28 px, major lines
  `rgba(47, 182, 217, 0.14)` at 140 px, on `--ink` (`#0c1a2e`).
- **Light:** same geometry, accent `#0e7ea3` at 0.06 / 0.12, on `--ink`
  (`#e8eef4`).
- **Where:** app canvas (`.app-scroll`, 32 px, 2.5% opacity), landing hero,
  Intelligence and Connect panels, Site views. This is the default
  ARCHSPHERE background.
- **Utility:** `.bg-blueprint`.

### 2.2 Drafting lines

A drafting sheet: fine grid, major grid, and a centre rule with tick marks
— the sheet a plan is drawn on, before anything is drawn.

- **Geometry:** fine 24 px, major 120 px, one horizontal and one vertical
  centre rule at 1.5× the major-line opacity, plus corner ticks.
- **Opacity:** fine 5–7%, major 12–14%, centre rule 18%. Same in both
  themes; only the accent hue changes (dark `#2fb6d9`, light `#0e7ea3`).
- **Where:** Studio drawing surfaces, document viewers, Design Studio
  concept sheets, empty states that invite drawing ("No model yet").
- **Utility:** `.bg-drafting`.

### 2.3 Topographic contours

Concentric, gently irregular contour rings, as on a site survey.

- **Technique:** layered `repeating-radial-gradient` ellipses at low
  opacity (5–8%), rings roughly 34–40 px apart, two offset centres so the
  rings read as terrain rather than a target.
- **Where:** Site division (terrain, boundaries, levels), project cards
  for land/infrastructure projects, the Site empty state.
- **Never** under dense tables or forms — contours are for open surfaces
  (headers, heroes, map panels).
- **Utility:** `.bg-contour`.

### 2.4 Wireframes

The model itself, drawn as lines: the interactive 3D model in
`.model-viewport` (built from the project's real rooms), Studio 2D
drawings, the graph view in Connected/Impact.

- A wireframe is **data**, not decoration: it is only drawn from a real
  model, real rooms, or real graph nodes. No decorative wireframe of a
  generic building.
- **Style:** 1 px lines, accent at 55% for the active element, 25% for
  the rest; bronze for the selected element. Drop shadow only on the
  model viewport SVG (`drop-shadow(0 0 7px rgba(47,182,217,0.28))` dark;
  lighter in light theme).

### 2.5 Silhouettes

Flat, single-colour building/landscape silhouettes at 4–8% opacity, used
only on the landing page hero and the boot splash, behind the wordmark.
They are the one place a pictorial background is allowed, and they never
appear inside the workspace.

## 3. Main app backgrounds

### 3.1 Dark theme (default)

- **Canvas** (`.archsphere-app`): layered radial glows — cyan 13% at
  72% / −10%, bronze 8% at −10% / 105% — over a vertical gradient
  `#08111d → #060c14 → #050a11`. The glows are the only non-grid colour
  on the canvas, and they are faint.
- **Scrolling workspace** (`.app-scroll`): blueprint grid, 32 px,
  2.5% opacity, over the canvas gradient. Scrollbar: thumb `#263d55`,
  track `#08111d`, thin.
- **Shell surfaces** (rail, browser, command bar, status bar, phone tab
  bar): solid dark surfaces (`#08111d`, `#0a1421`, `#0b1624`, `#07101b`)
  with `border-white/10` dividers. In Phase 2 these become token surfaces;
  in Phase 1 they are unchanged (see §8).
- **Panels** (`.app-panel`): gradient `#101c2b → #0c1623` with a white
  3.5% top sheen and a 2 px accent tick at the top-left.
- **Model viewport** (`.model-viewport`): radial cyan glow 18% at
  50% / 38%, blueprint grid 5.5%, gradient `#0a1728 → #07111e → #050b13`,
  floor shadow ellipse, inset vignette.

### 3.2 Light theme

Same structure, light values (`.archsphere-app[data-theme="light"]`):

- **Canvas:** radial glows — cyan 10% at 72% / −10%, bronze 7% at
  −10% / 105% — over a vertical gradient `#f2f5f8 → #e9edf2 → #e2e7ee`.
- **Scrolling workspace:** blueprint grid, 32 px, accent `#0e7ea3` at
  4% opacity, over the canvas. Scrollbar: thumb `#b3c0cf`, track `#e9edf2`.
- **Panels:** `#ffffff` with a `#e6ebf1` base gradient, border
  `rgba(16, 32, 47, 0.12)`, soft shadow `0 14px 34px rgba(16, 32, 47, 0.10)`,
  same 2 px accent tick.
- **Model viewport:** radial cyan glow 12%, blueprint grid 6%, gradient
  `#eef3f7 → #e6ebf1 → #dde5ee`, floor shadow at 10% opacity.
- **Shell surfaces in light:** token surfaces (`--surface`,
  `--surface-2`) with `--border` dividers. The hardcoded dark shell
  surfaces are a known Phase 1 gap (§8) and are migrated in Phase 2.

### 3.3 What changes between themes, and what does not

Changes: canvas gradient, surface fills, grid-line hue/opacity, scrollbar,
selection colour, input `color-scheme`, panel shadows.
Does not change: grid geometry (28/32/140 px), panel radius (8 px),
accent tick, layout, spacing, typography. A user switching themes sees the
same app in a different light, not a different app.

## 4. Landing backgrounds

The public launch page is a front door, not the workspace, and it follows
the visitor's system setting (`:root` tokens + `prefers-color-scheme`).

- **Hero:** blueprint grid on `--ink` with the cover imagery
  (`hero-blueprint`, `cover-*` webp) and a silhouette layer at low opacity.
  The hero image is a picture, not a background pattern — it is content.
- **Sections:** plain surface with a faint top grid rule; no contour or
  drafting treatments on marketing copy.
- **Dark landing:** `:root` dark overrides (`--bg #0a141f`,
  `--surface #111f2f`, `--text #e8eef5`).
- **Light landing:** `:root` light values (`--bg #f4f6f9`,
  `--surface #ffffff`, `--text #10202f`).
- The landing is out of scope for the workspace theme toggle.

## 5. Division-specific backgrounds

Each division keeps the app canvas and adds one treatment of its own.
The treatment is a background, not a second navigation or a second visual
language.

| Division | Background | Notes |
|---|---|---|
| **01 Intelligence** | `.bg-blueprint` on panels; chat surface plain `--surface` | The conversation is the content. Grid only on the header/panel chrome, never behind long answers. |
| **02 Site** | `.bg-contour` on the map/terrain panel; `.bg-blueprint` elsewhere | Contours read as a survey. The real weather/climate card stays plain so numbers stay legible. Live GIS is roadmap, honestly labelled — no fake map tiles. |
| **03 Studio** | `.bg-drafting` on the drawing surface and 2D editor | The drafting sheet is the work surface. Model viewport keeps `.model-viewport`. |
| **04 Engineering** | `.bg-blueprint`, denser (28 px) on calc-sheet and clash panels | Engineering reads like a drawing. Clash markers and check results sit on plain surface chips. |
| **05 Build** | `.bg-blueprint` at the lowest opacity (2.5%) on the workspace; BOQ/tables plain | Cost tables must be scannable: grid only on the page canvas, never behind the BOQ itself. |
| **06 Connect** | `.bg-blueprint` on directory/marketplace headers | People and prices are the content; the grid frames, never fills, the lists. |
| **07 Twin** | `.bg-contour` at very low opacity on the asset overview header; readings/tables plain | Contours hint at the building in its landscape. Maintenance and meter readings stay plain for legibility. |

**Cross-division views** (Connected ecosystem, Impact & Graph, Timeline):
`.bg-blueprint` canvas with the graph/wireframe as data on top. The graph
is drawn from real records; its nodes and edges are the content.

## 6. Utility classes

Defined in `theme.css`, usable in both themes, on any surface:

```css
.bg-blueprint  /* blueprint grid over var(--surface) */
.bg-drafting   /* drafting sheet: fine + major grid + centre rules */
.bg-contour    /* topographic contour rings over var(--surface) */
```

Rules for using them:

- Apply to a section, panel or hero — never to a table, a form, or a
  paragraph of body text.
- One utility per element. Layering `.bg-blueprint` on an element that
  already has `.model-viewport` or `.app-panel` backgrounds is not needed;
  those components carry their own.
- Utilities use `color-mix(in srgb, var(--accent) …, transparent)` so
  they follow the theme automatically. Do not override them with
  hardcoded colours.
- If a utility hurts readability in a specific view, remove the utility
  from that view — do not raise text opacity or add a scrim to compensate.

## 7. Behaviour and performance rules

1. **Never hurt readability.** Minimum body-text contrast 4.5:1 in both
   themes. Grid lines stay at or below 14% opacity (major) and 7% (fine).
   If a background and a text colour collide, the background loses.
2. **Reduced motion.** Backgrounds are static, so there is nothing to
   disable — but any future animated background must be gated behind
   `@media (prefers-reduced-motion: no-preference)` and off by default.
   The existing reduced-motion block in `theme.css` (splash/spin/pulse off,
   transitions 0.01 ms) stays.
3. **No visual noise.** No more than one patterned layer per viewport
   region. No animated gradients, no noise textures, no repeating
   photographic tiles.
4. **Performance.** Backgrounds are pure CSS gradients — no image
   requests, no extra paint cost beyond a background layer. No
   `backdrop-filter` on scrolling containers (it breaks `position: fixed`
   sheets — the earlier half-off-screen bug). Cover/hero images are
   pre-sized webp with 640/1024/1600 variants.
5. **Phone.** Grids keep their geometry at 390 px; nothing widens the
   page (`overflow-x: clip` on `html, body`). Bottom sheets and the tab
   bar sit on solid surfaces, never on a patterned background.
6. **Print/PDF.** Document packs and PDF exports use plain white
   backgrounds; architectural backgrounds do not print.

## 8. Known gaps (Phase 1 → Phase 2)

1. **Shell surfaces are still hardcoded dark hexes** (rail `#08111d`,
   browser `#0a1421`, command bar `#0b1624`, status bar `#07101b`,
   phone tab bar `#08111d`). In light theme the frame tokens flip but
   these surfaces stay dark until Phase 2 migrates them to
   `var(--surface)` / `var(--surface-2)`. This is the largest visible
   light-theme gap and is tracked in `REDESIGN_PLAN.md` §3.
2. **Contours and wireframes are patterns, not live data**, except the
   model viewport (real rooms) and the graph (real records). Live GIS
   contours and true 3D wireframes remain roadmap.
3. **Division-specific backgrounds are specified here, not yet applied
   per division.** Applying them is Phase 3 work; Phase 1 ships the
   utilities and the app-canvas treatment only.
4. **`.blueprint-grid` still uses `var(--ink)`** as its base; in light
   theme that is the light paper colour, which is correct — but the class
   is only used in a few places. Phase 2 consolidates it into
   `.bg-blueprint`.

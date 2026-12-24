# Design System — "Electric Dark" around The Workstation

Two token sets, deliberately separate:

- **Electric Dark** — the site's own UI (the static floor, loader, buttons,
  chips). Black/charcoal/graphite surfaces, **one electric-blue accent**, Geist
  everywhere. Retained from ADR-005.
- **Win98 chrome** — the *diegetic* palette of the thing on screen: grey
  chrome, bevels, teal desktop, period pixel faces. It is an **effect palette**,
  not the site's UI language, and the two never mix on the same surface.

The experience is **The Workstation**
([ADR-012](decisions/ADR-012-win98-workstation-cinematic-redesign.md)): a
procedurally-built Windows 98 machine at dusk with the portfolio inside its CRT.
ADR-012 **supersedes ADR-005…ADR-011 as the experience layer**; the Lens is
retired. See [ADR-001](decisions/ADR-001-next-js-static-export.md) for the
static-export constraint everything must respect. ADR-002/003/004 are historical.

All tokens live in `src/app/globals.css` under Tailwind v4 `@theme` and are
used as semantic utilities: `bg-bg`, `bg-surface`, `text-ink`, `text-ink-muted`,
`text-accent-bright`, `border-line`, `shadow-[…var(--color-glow)]` — never raw
hex in components.

---

## Color tokens

| Token | Value | Usage |
|---|---|---|
| `bg` | `#050507` | Page base — near black |
| `surface` | `#0d0d12` | Charcoal — raised panels / cards |
| `surface-2` | `#15151c` | Graphite — hover / elevated |
| `ink` | `#f2f4f8` | Primary text |
| `ink-muted` | `#a2a8b4` | Secondary text |
| `ink-subtle` | `#6a7080` | Captions / meta |
| `accent` | `#3d74ff` | CTAs, key nodes, caustics, active states |
| `accent-soft` | `#5c8aff` | Hover on accent surfaces |
| `accent-bright` | `#8fb3ff` | Accent-colored text on dark (AA) |
| `line` / `line-strong` | ink-muted @ 12% / 26% | Borders |
| `glow` | `rgba(61,116,255,0.5)` | Box-shadow glow |

**Single-accent rule:** the only hue in the site's own UI is electric blue.
Hierarchy is carried by weight, size, opacity, and borders — never extra colors.
The Win98 set below is the sanctioned exception, and only *inside the screen*.

`.text-electric` — the electric gradient display helper (accent-bright → accent
→ accent-bright, `background-clip: text`) for hero emphasis and stat figures.

### Win98 chrome tokens (the diegetic set)

Effect palette for the shell only — ADR-012 §10 pastiche, no Microsoft assets.

| Token | Value | Usage |
|---|---|---|
| `w98-desktop` | `#2f7f78` | Teal desktop field |
| `w98-chrome` | `#c0c0c0` | Window/taskbar body |
| `w98-chrome-light` / `-dark` / `-darker` | `#e8e8e8` / `#7a7a7a` / `#3c3c3c` | The four-edge bevel language |
| `w98-title-a` → `w98-title-b` | `#1a2e6e` → `#3a6ea5` | Active title-bar gradient |
| `w98-title-inactive-a` / `-b` | `#6e6e6e` / `#9a9a9a` | Unfocused title bar |
| `w98-ink` / `w98-ink-invert` | `#111111` / `#f4f4f4` | Chrome text on grey / on dark |
| `w98-field` | `#ffffff` | Sunken content wells |
| `w98-select` | `#1a2e6e` | Selection highlight |
| `w98-amber` | `#ffb347` | Shutdown "safe to turn off" glow |
| `w98-crash` | `#0000aa` | The BSOD gag's field |

The bevel language itself lives in `win98/shell/chrome.css` as `.w98-raised`,
`.w98-sunken`, `.w98-btn`, `.w98-field`, `.w98-titlebar`, `.w98-grip`. The
painter mirrors the same values as canvas constants (`win98/painter.ts`) —
**if you change one, change both**, or the docked and cinematic renderers drift.

---

## Typography

- **Everything is Geist** — display and body via `--font-sans` (`next/font`,
  self-hosted; CSP `font-src 'self'` forbids CDN fonts). Headings are weight
  600, tracking −0.02em, `text-wrap: balance`.
- **Geist Mono** (`--font-mono`) for eyebrows, meta, act numbering (`01 / 04`),
  and capability chips — uppercase, wide tracking.
- Scale in practice: hero `text-5xl`–`text-7xl`; section titles `text-3xl`–
  `text-4xl`; stat figures `text-5xl`–`text-6xl` tabular-nums; body `text-base`
  to `text-lg` with relaxed leading.

**Period faces inside the screen** — both openly licensed (OFL), self-hosted in
`public/fonts/` with provenance in `public/fonts/LICENSES.md`. Microsoft's faces
are never used (ADR-012 §10):

- `--font-w98` (**Silkscreen**) — the pixel UI face: title bars, menus, icon
  labels, button text. Sized in *virtual units*, typically 8px on desktop and
  11–12px on touch, where the shell scales the whole 640×480 space.
- `--font-w98-mono` (**VT323**) — the terminal face: BIOS POST, the shutdown
  line, the BSOD, Minesweeper's readouts.

---

## The Workstation — scene contract

One persistent WebGL `<canvas>` holds a procedurally-built room: every mesh
comes from a **pure seeded builder** in `workstation/builders/`, so geometry is
reproducible and unit-testable without a canvas (ADR-012 §3). The figure and the
cats wear Blender bodies over that geometry's joints
([ADR-018](decisions/ADR-018-blender-models-for-the-cats.md),
[ADR-019](decisions/ADR-019-one-bending-body-for-the-figure.md)). Surface textures are seeded canvas bakes too; the **only** rasters
the scene samples are the framed wall photographs, which reuse Gallery
thumbnails ([ADR-015](decisions/ADR-015-photographs-on-the-wall-and-the-loading-screen.md),
amending ADR-012 §3). `workstation/choreography/` is the **sole owner** of scroll input;
frame loops read mutable module state, never React state.

| # | Chapter | Camera | Beat |
|---|---|---|---|
| 0 | POWER ON | Black → power-button close-up | Visitor presses power; audio unlocks; BIOS POST counts the owner's real stats as hardware; splash; desktop settles. Auto-plays, skippable |
| 1 | THE REVEAL | Round to a three-quarter view of his face; three stops near one framing | He introduces himself: lines 4, 5, 6 |
| 2 | THE DETAILS | Keyboard, then mug, then cat | Lines 7, 8, 9 |
| 3 | OVER THE SHOULDER | Behind him, head in the left third, screen clear | Line 10 |
| 4 | THE DOCK | Push in until the screen fills frame | Texture→DOM cross-fade; **scroll suspends**; the visitor explores Windows |
| 5 | SIGN-OFF | Pull back to the closing wide; full night | Contact links and a Shut down button |

**Upright screens have their own film** (ADR-016 §3): the same stops at the same progress with
separate camera positions, picked by `setViewportAspect` when the viewport is taller than wide. Only
there does the ending hold a different frame from the opening, because a phone cannot show him large
and the door and cats at once.

A chapter is a stretch of scroll; a **stop** is a composed frame where the page may
rest, with at most one bubble ([ADR-016](decisions/ADR-016-the-figure-speaks-and-the-room-empties.md)
§2). The camera eases only at stops and passes steering keys without slowing.

**The ending is not a chapter.** Shut Down, from the Start menu or the closing wide,
plays it on a clock: the screen dies, the camera returns to the opening wide and holds,
he says line 11 and walks out switching off the lamp, the cats follow, the empty room
sits in moonlight, and the contact card appears. Any click or key goes straight to the
card.

### The dock contract (ADR-012 §4)

The single most load-bearing rule: **`src/lib/win98State.ts` is one store read by
both renderers**, so docking is a *view* change, not a state handoff.

- **Cinematic:** `win98/painter.ts` paints the store into a 2D canvas →
  `CanvasTexture` → the CRT shader in `workstation/crt/CrtScreen.tsx` (barrel
  curvature, scanlines, phosphor mask, flicker). **Event-driven only** — the
  painter must never be called per frame.
- **Docked:** `win98/shell/` renders the same store as live DOM, pixel-aligned
  over the CRT quad by `crt/dockAlignment.ts`. Text is real text; focus, tab
  order and screen-reader semantics are real.
- `DockSwap.tsx` runs a phase machine (`idle→in→shown→out`); **`docked` is
  released on undock intent, never by a timer**.
- The shell lives in a **640×480 virtual space** (`DESKTOP_W/H`); `Window.tsx`
  divides client pixels by a `scale` prop. On touch, `src/lib/shellLayout.ts`
  keeps scale near 1 and makes the *virtual space* portrait instead of shrinking
  the 640×480 box — at 0.56 scale, 8px chrome type renders at ~4.5 css px and is
  simply illegible.

### Brightness contract (gate 2.3)

The CRT's content drives the room: `CrtScreen` downsamples whatever is painted
to an average tint + luminance (`scene/screenLight.ts`), which feeds the cast
light, the bloom and the audio hum. **Luminance is capped at 0.7 in `CrtScreen`
and `CAST_MAX` is 2.6 in `Lighting`** — preserve both in every screen change, or
a bright window blows out the room.

**Dusk to night (ADR-016 §4).** `scene/nightfall.ts` turns scroll progress into the hour, and
the sky, the moonlight and the light shafts all read it, so scrolling back restores the dusk
exactly. Before power-on the room's fills drop to 45 %: the jump to screen light is made bigger
by lowering the room, never by raising the screen.

**Shadows (ADR-016 §4), `scene/Shadows.tsx`.** Soft contact patches under him, the furniture
and the cats on every tier, in one draw call, each following its object; and one real shadow
from the window light on the high tier only. Fixed furniture casts through a single merged copy,
because this scene is bound by draw calls. Neither is a rung on the shed ladder. Measured at the
opening wide: 306 → 351 draw calls, 66 k → 88 k triangles, no new textures beyond the shadow
map; the pass costs about 2 ms of a 40 ms frame in a dev build.

### Shell surfaces

| Surface | Notes |
|---|---|
| Desktop icons | Original 16×16 pixel art as SVG rect runs (`pixelIcons.tsx`); the painter draws the same glyph vocabulary with canvas ops |
| Windows | Drag, SE-grip resize, z-order/focus, minimize/maximize/close. Touch swaps the × for a swipe-down close and grows controls to a full 44px target — controls inset inside an era-sized bar measure ~38px and fail |
| Taskbar | Must stay a `<div>` — `globals.css` hides `<footer>`s while the experience is mounted |
| Apps | Lazy `registerNN.ts` chunks (ADR-012 §8); an hourglass shows while a chunk is in flight, and appIds with no loader get a deadpan "Insert Disk 2" |
| Boot / BSOD | Phase screens, not overlays — both renderers draw them, copy shared from `src/lib/bootScript.ts` and `src/lib/bsodScript.ts` |

## Fidelity — tiers, DRS, and the shed ladder

Three mechanisms, aimed at three different things. Keeping them separate is the
point: two knobs aimed at the same target oscillate against each other.

| Mechanism | Where | Target | Reversible? |
|---|---|---|---|
| **Tier** (`high`/`low`/`static`/`none`) | `src/lib/gpuTier.ts` | Device capability at load | Per load; an accepted downgrade lasts that visit only (ADR-017 §1) |
| **DRS** (dynamic resolution) | `workstation/` render loop | Chases the **60 fps aspiration** | Yes, up to three steps back after a steady spell. Applied only while the camera rests, because the change itself is a hitch |
| **Shed ladder** | `workstation/fidelity.ts` | Defends the **30 fps floor** | No — one-way ratchet within a session |

### Tiers

Dependency-free detection (CSP forbids CDN GPU benchmarks). **`high` is the
default** for any capable WebGL context; a runtime **FPS watchdog** **asks
first** before any downgrade (ADR-010 §2 survives as a process rule): "Switch to
basic" hot-swaps to `low` in place, "Keep full quality" stays `high`. Floors:
`prefers-reduced-motion → static`, no-WebGL → `none`, software renderers →
`low`. `?tier=high|low|static` overrides everything and switches the watchdog off.

**Every visit starts in 3D** (ADR-017 §1). Nothing is stored when a visitor accepts
the static floor, so a reload returns to the scene. The floor carries a "View in 3D"
button wherever WebGL works; under reduced motion it adds `?view=3d`, which skips
only the reduced-motion check and leaves the watchdog on.

The tier also threads into every builder's `detail` parameter — low-detail bakes
are what the tier actually buys.

### The shed ladder

`fidelity.ts` samples frame time into an EMA and walks `LADDER` one rung at a
time whenever the average sits above the 30 fps floor. **Only the last rung
speaks**: the four garnish rungs shed silently, and only the static-floor offer
asks the visitor anything. Declining ends it for the session.

**The ladder is six rungs.** ADR-014 §5 deleted `dust` with the motes; ADR-017 §5a took
off the two sound rungs and `steam`. Sound is mixed off the frame loop and the steam is
one draw of 56 points, so losing them bought no frames, and the owner noticed both go.

| # | Rung | What goes | Reasoning |
|---|---|---|---|
| 1 | `shafts` | Window light shafts | Pure atmosphere |
| 2 | `castFlicker` | Screen-light flicker (smoothed instead) | The room stays lit, just steadier |
| 3 | `bloomRich` | Full-richness bloom → cheap bloom | Remounts postprocessing |
| 4 | `idleDensity` | Idle animation at half rate — figure **and** cat tails together | Last visual rung — a stiller figure is the first thing that reads as "the scene broke" |
| 5 | `drsFloor` | DRS floor drops | Resolution, not content |
| 6 | `staticFloor` | **Offers** the static floor | The only rung that speaks |

**The corner lamp is not a rung** (ADR-014 §5). No light in `Lighting.tsx` is
one — `castFlicker` sheds the *flicker*, not the light — and a corner going
dark is a conspicuous pop where vanishing motes were not. A garnish rung has
to shed a real cost *invisibly*; the lamp manages one of those two.

Two constants that look like belt-and-braces and are not:

- **`SLOW_RATIO` (1.1)** — a dead band above the floor. Without it a device
  sitting at 29 fps, visually fine, walks the entire ladder and gets offered a
  2D page.
- **`GRACE_FRAMES` / `MOUNT_GRACE_FRAMES`** — the grace window **discards
  samples and reseeds the average**; it does not merely suppress action. Folding
  mount-time shader-compile frames into the EMA leaves it near 200 ms when grace
  expires, which sheds four rungs off a machine that was never slow.

`GRACE_FRAMES` and `EMA_ALPHA` pace the *garnish* rungs, and they still count
frames — that is what makes the mount-time reseed above correct, and changing
them to wall-clock would reintroduce the four-rung false shed.

**The terminal rung does not wait for the walk.** `OFFER_AFTER_MS` (30 000) is a
deadline in milliseconds: at the first shed decision past it, every remaining
rung is applied at once and the visitor is offered the static floor.

| | offer arrives | |
|---|---|---|
| | **before** (walk only) | **now** (deadline) |
| 20 fps | 70.0 s | **32.5 s** |
| 10 fps | 113 s | **34.6 s** |
| 27 fps | 170 s | **38.4 s** |

**This is the owner's number** — gate 10.1 §8.3, *"70 seconds is too long make it
30 seconds"* (2026-07-30). It is a separate deadline rather than a faster ladder
because the walk **cannot** reach 30 s: `MOUNT_GRACE_FRAMES` is 12 s at 20 fps
and the EMA re-crossings are ~1.75 s each, so the walk costs more than 27 s
with `GRACE_FRAMES` at *zero*. Two consequences worth knowing:

- **The slow-hardware inversion is all but closed** as a side effect — a 5.9 s
  spread across 10–27 fps against 57 s before, because a millisecond deadline does
  not care how many frames the device drew. The inversion the owner accepted at
  gate 3.3 is no longer worth the paragraph it used to need.
- **On the slowest hardware the shedding is less gradual, not more.** At 10 and
  27 fps **one** garnish rung walks before the deadline and the rest land
  together (three walk at 20 fps). That is the trade the 30 s asks for.
  ADR-013 §7a says "two" here and was already wrong when written — simulated
  against `main`'s own ten-rung module it is one. The offer times below are
  bit-identical whatever the number of rungs, which is the point: `OFFER_AFTER_MS` is
  a millisecond deadline and does not depend on the ladder's length.

The deadline is consulted **only at a shed decision point** — proof the device is
slow *right now*. A device that recovers stops reaching decision points, so it is
never offered the floor no matter how long it stays open (verified: 15 minutes at
60 fps after a bad start, no offer). The clock alone must never trigger it.
Shedding the remaining rungs *before* asking is what makes a **decline** safe:
`declineFloor` ends the ladder for the session, so a visitor who says no would
otherwise be stranded on a struggling device with the garnish still burning
frames and no path left to shed it.

The canvas is `aria-hidden`; the loader is dismissed with a failsafe timeout so
WebGL failure never locks the page.

---

## Diagrams

Hand-structured animatable SVGs in `public/diagrams/` — see
[diagram-authoring.md](diagram-authoring.md) for the authoring convention
(structure groups, `data-step` build order, explicit arrows, hardcoded dark
palette). Re-authored for **legibility**: node titles resolve to
≥ ~12px at rendered size, dense fill, `stroke-width` 2. They animate **once on
entry** (draw-on, then a single packet pass) via `src/lib/diagramAnimation.ts`
and settle — no scroll-scrub. Inlined by `InlineDiagram.tsx` so GSAP can reach
nodes; the resting state is fully drawn, so reduced-motion and the `<img>`
fallback are complete diagrams.

---

## Spacing, radius, motion

- Spacing: Tailwind's default 0.25rem scale — do not invent off-scale values.
- Radius: `--radius-sm` 4px · `--radius-md` 8px · `--radius-lg` 14px.
- Easing: `--ease-out-soft` `cubic-bezier(0.16,1,0.3,1)` for reveals/fades.
- **Lenis** owns smooth scrolling (`LenisProvider`); CSS `scroll-behavior` stays
  `auto`. GSAP ScrollTrigger drives all scroll choreography.
- Ambient keyframes: `scroll-cue` (hero), `loader-sweep` (loader).
- **Reduced motion is global**: a media query zeroes every CSS
  animation/transition; JS choreography guards on the same query
  (the workstation choreography, count-ups, diagram play) and the scene renders
  resolved end-states. `?tier=static` and `prefers-reduced-motion` both land on
  the complete, crawlable floor.

---

## Components (`src/components/`)

| Component | Purpose |
|---|---|
**The experience** (`workstation/`):

| Component | Purpose |
|---|---|
| `WorkstationRoot` → `WorkstationExperience` → `WorkstationCanvas` | Mount chain: boundary, tier resolution, then the client-only canvas |
| `choreography/` | Scroll → 6-chapter camera scrub (`cameraPath.ts` keyframes) |
| `builders/` | Pure seeded geometry — room, desk, tower, CRT, props; `detail` param driven by tier |
| `character/walk.ts` | He stands, stretches, says line 11, puts out the lamp and leaves. A pure function of the ending's clocks; footprints are laid once and the legs solved down to them, so a planted foot does not slide. The only thing that moves the figure's root |
| `character/buildHeadphones.ts` | His headphones (ADR-017 §5), on the head pivot. `buildHair` asks it where the curls have to give way, and `figureModel.ts` tucks the model's curls under the band |
| `scene/grownModel.ts` | Loads `public/models/*.bin` and grows coats, curls and beard from bare lines (ADR-018, ADR-019 §5). Only the skin casts a shadow (`skinShadow`) |
| `builders/catModel.ts` · `character/figureModel.ts` | Put the Blender skins on the code-built joints: each as one skin that bends (ADR-019 §2, ADR-020); `builders/catSkin.ts` reads and grows the cats'. High tier only; the code-built bodies are the fallback |
| `builders/catTail.ts` | A cat's tail on a chain of bones, so that a wave runs down it as it walks |
| `character/mugGrip.ts` · `character/mugSip.ts` | How the left hand comes to the mug's handle, holds it, and carries it to his lips (ADR-019 §4) |
| `character/tattooArt.ts` | The owner's tattoos as canvas paths, one sheet per forearm |
| `character/` | Parametric figure (the joints, and the low tier's body) + idle-animation driver (faces **−Z**; `DESK_TOP_Y` 0.72) |
| `crt/CrtScreen` | Canvas → `CanvasTexture` → CRT shader; writes `screenLight` per frame |
| `crt/DockSwap` · `crt/dockAlignment` | Texture ⇄ DOM cross-fade and pixel alignment |
| `PowerOn` · `SignOff` | Entry gesture **and the title card** (ADR-014 §9 folded `TitleBeats` into `PowerOn`, so chapter 1 has no overlay), sign-off layer. `PowerOn`'s root no longer carries one fade for the whole overlay — the controls and the title have their own |
| `Ending` · `SignOff` | What Shut Down plays, on a clock (`src/lib/ending.ts` is the order of events; readers ask `endingProgress`, so a skip lands them all at the end), and the contact card it finishes on. Power on returns to the exact first frame |
| `SpeechBubble` · `SkipIntro` | What the figure says, one line per stop (`choreography/HeadAnchor` tells it where his head is and what not to cover), and the one way to skip to the desktop (ADR-016 §1, §7) |
| `RecordCard` | The record he is playing, thrown out of his ear cup, and the notes off his headphones (ADR-017 §5). Pulses with `trackBeat()`. Shown only while `trackAudible()` says so, in the first of six spots that is clear of the bubble, his head and the controls |
| `FidelityWatchdog` · `FidelityPrompt` · `DynamicResolution` | The three fidelity mechanisms above |
| `ViewIn3D` | The static floor's way back to the scene; client-only, absent without WebGL (ADR-017 §1) |
| `AudioTextures` · `MuteToggle` | One frame reader driving every cue off existing rig state; mute at the experience root (boot audio precedes the dock) |
| `PerfCounter` | **Dev-only** frame/draw/texture readout |

**The shell** (`win98/`):

| Component | Purpose |
|---|---|
| `painter.ts` | Event-driven canvas paint of `win98State` (cinematic renderer) |
| `shell/Desktop` · `Window` · `Taskbar` · `StartMenu` · `ContextMenu` | The docked DOM renderer |
| `shell/appDefs.ts` | Launch definitions + the appId → component registry |
| `apps/` | `Explorer`, `WordPad`, `Notepad`, `Outlook`, `DialUp`, `CareerTree`, `RecycleBin`, `Minesweeper`, plus `Boot`/`Bsod` phase screens |
| `pixelIcons.tsx` | Original 16×16 glyph set shared with the painter |

**Site UI + static floor** (unchanged by ADR-012 — they read the same content):

| Component | Purpose |
|---|---|
| `acts/Hero` · `Approach` · `Work`→`ProjectPin` · `ReadTheBuild` · `Trajectory` · `Skills` | The crawlable floor: full semantic DOM for every heading, figure and string |
| `InlineDiagram` | Fetches + inlines a diagram SVG for animation (CSP-safe, own asset) |
| `SectionHeader` · `Button`/`ButtonLink` · `Tag`/`CapabilityTag` | Shared UI in the Electric Dark set |
| `ui/Cursor`, `ui/Magnetic` | The label beside the pointer ("Reveal") + magnetic CTAs. The pointers are native CSS cursors: `app/cursors.css`, drawn in `scripts/build-cursors.mjs` (ADR-017 §3) |
| `LenisProvider` | Smooth scroll + ScrollTrigger sync |
| `Reveal` | Generic scroll-reveal wrapper |

Content lives in `src/lib/*.ts` (`projects.ts`, `resume.ts`, `stats.ts`,
`capabilities.ts`, `nav.ts`) — components render it, never hardcode it.

---

## Accessibility

- Prerendered HTML carries the **full semantic DOM** — every heading, figure,
  and body string exists as real elements (the canvas is decoration,
  `aria-hidden`).
- Focus ring: 2px accent outline via `:focus-visible` on all interactive
  elements; Trajectory/ReadTheBuild disclosures are real `<button>`s with
  `aria-expanded`/`aria-controls`.
- `color-scheme: dark`; `::selection` styled on-brand.
- Contrast: `ink` and `ink-muted` clear AA on `bg`/`surface`;
  `accent-bright` is the accent text color for exactly that reason.
- `prefers-reduced-motion`: CSS + JS + scene all resolve to static end-states;
  count-ups render final values; nothing is hidden behind motion.

## Responsive breakpoints

Mobile-first Tailwind defaults: `sm` 640 · `md` 768 · `lg` 1024 · `xl` 1280.
Test at 320 / 768 / 1024 / 1440. The Work act pins only at `lg+`; below that
panels stack naturally.

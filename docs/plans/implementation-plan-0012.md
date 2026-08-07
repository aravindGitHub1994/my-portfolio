# Implementation plan 0012 — The entry, the room, and the record (`entry-room-and-record`)

Implements [ADR-015](../decisions/ADR-015-photographs-on-the-wall-and-the-loading-screen.md)
and delivers the owner's fourteen-item improvement list from session 28.

**Branch:** `entry-room-and-record`, cut from `main` at `e51db04`.

## Slice shape

Every slice is a **tracer bullet**: a thin vertical cut, demoable on its own, through
whatever layers it touches (content → builder → driver → frame loop → DOM → docs).
No slice leaves the scene in a state the owner cannot look at.

- **AFK** — self-contained. The AFK gate is always **lint + build green**
  (`npm run lint`, `npm run build`). There is no test script in this repo.
- **HITL** — needs the owner's eyes or a decision. Work does not continue past one
  on the affected track.

**Harnesses that already exist and should be used, not rebuilt:** `?scene=full`,
`?scene=room`, `?scene=character`, `?scene=shell`, `?tier=high|low|static`, and in dev
builds `window.__experienceState`, `window.__fidelity`, `window.__armPose`,
`window.__sipNow(holdS)`.

**Read `docs/qa/headless-qa-notes.md` before writing any probe.**

---

## The owner's fourteen items, mapped to slices

| # | Ask | Slice |
|---|---|---|
| 1 | Loading screen instead of the static-version flash | 1 |
| 2 | Start-screen font matches the name's font | 2 |
| 3 | Résumé link on the start screen | 3 |
| 4 | Replace "Data Analytics Manager · Builds with AI" | 4 |
| 5 | A witty line inviting the power press | 3 |
| 6 | Bigger, more obvious scroll indicator, same font | 2 |
| 7 | Character touches the mug and mouse early | 5 |
| 8 | Two guitars and an amp | 7 |
| 9 | A plant on the desk | 8 |
| 10 | Framed photographs of the owner and the cats | 9 |
| 11 | Typing and the green LEDs survive shutdown | 6 |
| 12 | End-screen font matches the name's font | 2 |
| 13 | A project entry for this portfolio | 10 |
| 14 | A "How I built this website?" link and essay | 10 |

### Two findings that reshaped the list

**Item 11 is already the shipped behaviour.** Verified in source, not assumed:
`TowerPower.tsx:82` sets the LED target from `phase === "off" ? 0 : 1`, so `shutdown`
keeps both lamps lit (the tower and CRT lamps share one `materials.led` instance).
`character/typing.ts` never reads `win98State.phase`, so typing continues, and clacks
follow taps 1:1. What actually fails is *visibility*: the CRT is the room's main light
(`scene/screenLight.ts` → `Lighting.tsx:57-72`), so when the painter goes near-black
the figure disappears. **Slice 6 is a lighting fix, not an animation fix.**

**Item 10 breaks ADR-012 §3.** Real photographs on the wall end the "100 %
runtime-procedural, zero rasters" claim. (§10, the zero-Microsoft-IP rule, is a
different section and is untouched.) That is what ADR-015 is for; slice 0 corrects
every place the old claim is asserted.

---

## Dependency graph

```
0 ADR + doc corrections  ────────────────┬──► 9 framed photographs (HITL)
                                         │
1 loading screen                         │
2 fonts (HITL) ──► 3 résumé + witty line │
4 tagline (HITL)                         │
5 early mug + mouse                      │
6 shutdown legibility                    │
7 guitars + amp (HITL) ──► 8 desk plant  │
10 portfolio project + essay (HITL) ─────┘
```

Slices 1–6 are the entry and the character; 7–9 are the room; 10 is content. They
touch disjoint file sets, so the three tracks can run in any order or in parallel.
Only two hard dependencies exist: slice 3 needs slice 2's typography settled, and
slice 8 needs slice 7's corner placed so the desk and the corner do not fight.

---

## Slice 0 — ADR and the doc corrections · AFK

### What to build

Write ADR-015 (done) and correct the procedural claim everywhere it is asserted.

### Acceptance criteria

- [ ] `docs/decisions/ADR-015-photographs-on-the-wall-and-the-loading-screen.md` exists.
- [ ] `CLAUDE.md` and `AGENTS.md` no longer claim zero rasters in the 3D scene, and both carry ADR-015's replacement rule.
- [ ] `docs/design-system.md` corrected if it repeats the claim.
- [ ] `builders/materials.ts:1-4`'s header comment corrected.
- [ ] Nothing stale left: grep for `runtime-procedural`, `no image files`, `zero raster`.
- [ ] The three reference images move from `public/` to gitignored `assets-src/workstation/`.

### Blocked by
None.

---

## Slice 1 — Loading screen · AFK · item 1

### What to build

A near-black panel carrying the owner's name in VT323, one line of copy, and a
Win98-style segmented progress bar. It ships in the prerendered HTML so it covers the
static floor from the first paint, and it fades out when the canvas draws its first
frame.

The bar tracks three real milestones, eased between them so it never snaps:

| Milestone | Fires when | Bar reaches |
|---|---|---|
| `chunk` | `WorkstationExperience` mounts | 0.35 |
| `scene` | `RoomScene` and `Figure` finish their `useMemo` builds | 0.75 |
| `frame` | first `useFrame` tick after `onCreated` | 1.00 |

### Files

- New `src/lib/loadProgress.ts` — mutable module, same shape as `src/lib/experienceState.ts`. Pure: no DOM, no three.js imports. **Shipped without the `subscribe` pair:** the only consumer is a rAF loop that reads the module every frame, which is the house "frame loops read mutable module state" rule; a notify path with no subscriber reads as load-bearing and is not. Also, `scene` is two marks (`room`, `figure`) rather than one — they build independently and in either order, so one 0.75 mark would have to either jump on the first or stall on the second.
- New `src/components/workstation/BootLoader.tsx` — the panel. Rendered by `WorkstationRoot` **outside** the `ssr:false` dynamic import, so it lands in the prerender.
- `src/components/workstation/WorkstationRoot.tsx` — render `BootLoader`.
- `src/components/workstation/WorkstationExperience.tsx` — mark `chunk`; dismiss when `mounts` is false (static/none tier, or `failed`).
- `builders/RoomScene.tsx`, `character/Figure.tsx` — mark `scene`.
- `src/components/workstation/WorkstationCanvas.tsx` — mark `frame`.
- `src/app/globals.css` — panel and bar styles, beside the existing `.power-ring` block.
- `src/app/layout.tsx` — the synchronous escape script, and the `<noscript>` rule.

### Acceptance criteria

- [ ] The loader markup is in `out/index.html`, above `[data-floor]`.
- [ ] On a normal load the static floor is never visible before the scene. Confirm at Slow 3G with cache disabled.
- [ ] `?tier=static` — the loader hides synchronously; the floor is usable; the bar never appears.
- [ ] `prefers-reduced-motion: reduce` — same, and the bar does not animate if shown at all.
- [ ] JS disabled — the floor renders and the loader does not. **Built opt-IN rather
      than via `<noscript><style>`:** the panel is `display:none` in the stylesheet and
      the inline script *adds* `data-loader` to `<html>` to reveal it. One mechanism
      instead of two, and it also covers "JS on but the inline script threw" and "the
      bundle never arrived", which a `<noscript>` rule does not. The failure direction
      is what decided it — an opt-out default fails to a black rectangle over the whole
      site, which is much worse than the flash this replaces.
- [ ] A remembered floor choice (`localStorage["w98-fidelity-floor"]`) skips the loader synchronously.
- [ ] WebGL unavailable — the loader dismisses when `WorkstationExperience` returns null, and the floor appears.
- [ ] A hard 8 s timeout dismisses the loader regardless of milestone state.
- [ ] Minimum visible time ~700 ms, so a fast machine gets a deliberate beat, not a flicker.
- [ ] The loader is `aria-hidden` and contains no focusable element.

### Blocked by
None.

---

## Slice 2 — One typeface on the entry and the exit · HITL · items 2, 6, 12

### What to build

The owner's name already renders in **VT323** (`font-w98-mono`); everything around it
renders in Geist Mono. Move the rest to VT323, and make the scroll cue bigger.

| File | Line | Change |
|---|---|---|
| `PowerOn.tsx` | 385 | role line `font-mono` → `font-w98-mono`; `text-ink-muted` → `text-ink` |
| `PowerOn.tsx` | 422, 430 | "press power" and the skip line → `font-w98-mono` |
| `ScrollHint.tsx` | 114 | label `font-mono text-[10px]` → `font-w98-mono text-lg`, keeping `tracking-[0.3em] uppercase` |
| `ScrollHint.tsx` | 117 | rail `h-12` → `h-16`, `w-px` → `w-0.5` |
| `globals.css` | 116-135 | widen `.scroll-cue-scrim` to match the bigger mark |
| `SignOff.tsx` | 78 | tagline → `font-w98-mono`, one size step up |
| `SignOff.tsx` | 93-113 | contact link labels → `font-w98-mono` |

Two things need care.

**VT323 metrics — MEASURED, off the shipped `public/fonts/VT323-Regular.ttf`:**

| | VT323 | Geist Mono | ratio |
|---|---|---|---|
| advance | **0.40 em** | 0.60 em | 0.667× |
| x-height | 0.40 em | ~0.53 em | 0.755× |
| cap-height | 0.56 em | ~0.70 em | 0.80× |

The estimate above ("about 40 % smaller") was pessimistic: parity is **1.25×** for
lower-case and **1.25×** for upper-case, not 1.7×. Sizes shipped: role line
`text-sm sm:text-lg`, "press power" and the skip line `text-base`, sign-off tagline
`text-base`, contact links `text-lg`. The scroll cue went to `text-lg` (18 px from
10 px), which is a deliberate *increase* for item 6, not parity — parity would be
~13 px.

**The `text-[11px]` step-down at `PowerOn.tsx:379-384` is deleted, not retuned.** It
existed solely because Geist Mono's 0.60 em advance put 39 characters at 328 px against
312 px available. At 0.40 em the same line is 273 px at 14 px, so the overflow the hack
solved cannot occur — for the old string or the new 29-character one.

**FOUT.** VT323 loads via a plain `@font-face` with `font-display: swap`
(`globals.css:82-87`), so the name already briefly renders in Courier New. Once the
whole entry screen is VT323 — and once the loading screen uses it too — that swap
becomes very visible. Preload the file in `src/app/layout.tsx` and change VT323's
`font-display` to `block`.

### Acceptance criteria

- [ ] Name, tagline, "press power", skip line, loading-screen copy, scroll cue, and the sign-off card all render in VT323.
- [ ] No visible Courier New frame on a cold load (disable cache, Slow 3G).
- [ ] The scroll cue is legible over chapter 1's bright teal desktop — the shot it was invisible against before (ADR-013 §10).
- [x] Contrast measured on the role line. **4.06:1 → 8.80:1** at the same worst-case
      pixel: solving the recorded 4.06:1 against `--color-ink-muted` (#a2a8b4, relative
      luminance 0.3898) fixes the bloom backdrop at 0.0583; `--color-ink` (#f2f4f8,
      0.9036) against that same backdrop gives 8.80:1. Over the card's usual
      `--color-bg` backdrop it is 18.49:1, up from 8.53:1. **This closes the WCAG AA
      dip `HANDOFF.md` carried as an open item** — the lever nobody had listed was the
      text colour, alongside the lamp's brightness and the card's position. Two
      caveats: it is arithmetic on the recorded backdrop, not a fresh screen reading,
      and VT323's thinner strokes are a perceptual factor WCAG's ratio does not model.
      The owner should still look.
- [ ] Owner looks at it. This is a taste call, not a checklist.

### Blocked by
None.

---

## Slice 3 — Résumé link and the invitation · AFK · items 3, 5

### What to build

On the start screen: a résumé download a recruiter can take without riding the scene,
and one line of copy that makes pressing the power button sound worth doing.

**DECIDED (owner, 2026-08-06, session 29): option 1 —** `The machine has been off since
1998.`, sitting above "press power". The options below are kept as the record of what
was offered; don't re-litigate them.

Copy options for the witty line — house voice is ADR-012 §1's deadpan machine:

1. `The machine has been off since 1998.`
2. `It boots faster than it looks.`
3. `One button. It has waited a long time for you.`
4. `Nothing happens until you press it. That is the whole interaction.`
5. `Press it. The rest of the site is inside.`

Recommendation: **1**, sitting above "press power". It explains the ring, sets the
year, and does not oversell.

### Files

`PowerOn.tsx`'s bottom block (lines 415-434). Reuse `RESUME_LINK` from
`src/lib/nav.ts:16` — do not hardcode `/resume.pdf`.

**The one trap — already disarmed, verified in source.** `PowerOn.tsx:341` registers a
`window` `pointerdown` listener that skips the intro on any tap for coarse pointers.
The anchor still needs `pointer-events-auto` (the overlay root is
`pointer-events-none`), but the listener needs **no change**: line 338 already reads

```ts
if (target?.closest("button, a, [role='button']")) return;
```

which covers anchors, and the keydown skip at line 309 already exempts Enter/Space on
`button, a` for the same reason. Nothing was edited there.

### Acceptance criteria

- [ ] A "Résumé" link is visible on the start screen and downloads `/resume.pdf`.
- [ ] On a touch device it downloads the file and does **not** skip the intro.
- [ ] Tab order: power button, then résumé. `autoFocus` still lands on the power button.
- [ ] The link fades with the rest of the controls on the 700 ms boot fade; it does not linger.
- [ ] The witty line is in VT323 and does not push the layout past the 360 px check documented at `PowerOn.tsx:379-384`.

### Blocked by
Slice 2.

---

## Slice 4 — The tagline · HITL · item 4

### What to build

Replace `SITE.role` in `src/lib/nav.ts:20`. It renders in three places: the
start-screen title card (`PowerOn.tsx:386`), the footer (`Footer.tsx:13`), and
`resume.doc` inside the CRT (`WordPad.tsx:56`).

Current: `Data Analytics Manager · Builds with AI` — 39 characters.

**Length budget.** `PowerOn.tsx:379-384` documents the arithmetic: at
`tracking-widest`, 39 characters is 328 px at 12 px, against the 312 px a 360 px
viewport leaves after `px-6`; hence the `text-[11px]` step-down to 300 px. **Stay at
or under 40 characters** and the measurement holds. It needs a fresh check regardless,
because slice 2 changes the face and VT323 has a different advance width.

**DECIDED (owner, 2026-08-06, session 29):** none of the seven. The line is

> `DATA ANALYTICS · AI · SYSTEMS`

— **29 characters**, a keyword triad rather than a title-plus-claim. It is already
upper-case, so `PowerOn.tsx`'s `uppercase` is now a no-op on it rather than a
transform. At 29 chars the `text-[11px]` step-down documented at `PowerOn.tsx:379-384`
may no longer be needed; **re-measure in VT323 before removing it** — the face changes
in slice 2 and VT323's advance width is not Geist Mono's. Do not restore the old
string anywhere. The seven options below are the record of what was offered.

Options as offered — the direction was a recognisable title first, sharper second
half:

| | Line | Chars |
|---|---|---|
| A | `Analytics Manager · Ships with AI agents` | 40 |
| B | `Data Analytics Manager · Ships software` | 39 |
| C | `Analytics Manager · Directs coding agents` | 41 |
| D | `Data Analytics Manager · Builds the tools` | 41 |
| E | `Analytics Manager · Spec first, then code` | 41 |
| F | `Data Analytics Manager · Ships with AI` | 38 |
| G | `Analytics Manager · Measures, then builds` | 41 |

Recommendation: **A**. It keeps "Analytics Manager" as the first token a recruiter
scans, and "Ships with AI agents" is a concrete claim the site then proves — where
"Builds with AI" is the vaguer version of the same idea. 40 characters, so the layout
note holds.

If none of these land, the fallback is to split the string: `SITE.role` stays the
formal title for the footer and `resume.doc`, and a new `SITE.tagline` carries the
film line on the title card only.

### Acceptance criteria

- [ ] Owner picks a line.
- [ ] All three render sites show it; none hardcodes the old string.
- [x] The title card holds one line at 360 px wide, measured in VT323. **203 px** —
      29 chars × 14 px × (0.40 em advance + 0.10 em `tracking-widest`) — against 312 px
      available. The whole entry stack clears it too: the invitation 230 px, "press
      power" 88 px, the skip line 147 px, "Resume" 38 px.
- [x] `src/app/layout.tsx:24`'s meta description still matches the claim — it names
      analytics, AI agents and shipped software, so all three tokens hold. Left as
      prose deliberately: it is the SEO surface, where a keyword triad would read worse
      than a sentence. It never hardcoded `SITE.role`.

### Blocked by
None.

---

## Slice 5 — The mug and the mouse, early · AFK · item 7

### What to build

Today the first behaviour lands 18–38 s after the desktop settles
(`character/typing.ts:89`, `FIRST_GAP`), and which behaviour it is comes from a
weighted random pick (mouse 5 : mug 3 : lean 2). Most visitors leave first.

Script the first two, then hand back to the existing scheduler untouched:

```ts
/** The two behaviours a visitor is most likely to be around for. After
 *  these the weighted scheduler takes over from `elapsed` as usual. */
const OPENING = [
  { pose: "mouse", hold: 4.0, at: 5 },
  { pose: "mug",   hold: 2.4, at: 12 },
] as const;
```

**Why not tie it to scroll.** `typing.ts` imports only `prng`, `powerPress`,
`armPose`, and `mugSip` — it never reads `experienceState`. That decoupling is
deliberate: the character is clock-driven and the camera is scroll-driven, and joining
them would make the figure's behaviour scrub-dependent. The existing freeze while the
power press holds the arms (`typing.ts:185-191`) is the only clock coupling and should
stay the only one.

### Files

`character/typing.ts` only — the `OPENING` table, an index cursor, and a branch in the
scheduler block at lines 203-234. `nextBehaviourAt` resumes from
`elapsed + duration + GAP` after the last scripted beat, so nothing downstream changes.

### Acceptance criteria

All four below **verified by driving the live `typing.ts` through `jiti`** at a
simulated 60 fps (16/16 assertions). Per `headless-qa-notes.md`, that asserts the
*schedule*, not the on-screen cadence — real-time pacing stays owner-verified.

- [x] Mouse reach fires ~5 s after the desktop settles (**5.02 s**); mug sip ~12 s (**12.00 s**).
- [x] Both are frozen, not skipped, while the power press holds the arms. Under a 9 s
      hold the beats move to **13.98 s and 20.98 s** and nothing fires during the hold —
      `heldTotal` accumulates the frozen time and scripted `at` values ride it.
- [x] After the two scripted beats the weighted scheduler resumes normally (beat 3 at
      45.67 s, inside the `GAP` window), and `lastBehaviour` is set on the scripted path
      too, so beat 3 is **not** another sip.
- [x] The seeded ride is still deterministic — same seed gives an identical timeline; a
      different seed changes the tail but **not** the scripted opening. The `FIRST_GAP`
      draw is deliberately still consumed at creation so every downstream `rnd()` stays
      aligned with `main`'s stream: this slice changes the behaviour schedule only, not
      the tap rhythm or the burst cycle.
- [ ] Checked against the camera: confirm both beats are in frame during chapters 0–2. If the mug at `(-0.62, 0.72, -0.46)` sits outside chapter 1's framing, move the beat later rather than moving the mug.
- [ ] `window.__sipNow()` still works.

### Blocked by
None.

---

## Slice 6 — Shutdown stays legible · AFK · item 11

### What to build

Nothing about the animation. Typing, clacks, and both green LEDs already survive
`shutdown`. What fails is visibility: the CRT is the room's main light, so when the
painter goes near-black the figure disappears into it.

Lift the corner lamp and the ambient term when the machine is in `shutdown`, ramped
over ~1.2 s so it reads as eyes adjusting rather than a switch.

### Files

`scene/Lighting.tsx` — subscribe to `win98State` (event-driven, matching
`TowerPower.tsx:80-86`), hold a `shutdownLift` value, ramp it in the existing frame
loop, and fold it into the lamp and ambient terms alongside the `dusk` factor at
lines 74-83.

### Acceptance criteria

- [ ] Start → Shut Down at chapter 4: the figure is still clearly visible typing, and the CRT is amber-on-black.
- [ ] Both LEDs stay lit. *(Regression guard — this already works.)*
- [ ] Key clacks continue. *(Same.)*
- [ ] The CRT's own cast is **not** raised. The brightness contract — luminance cap 0.7 in `CrtScreen`, `CAST_MAX 2.6` in `Lighting` — is untouched; this slice moves only the lamp and ambient terms.
- [ ] The lift does not fight `duskDeepen`. Check chapter 5's pull-back both after a
      shutdown and after none. **How it was resolved:** the lift is gated on
      `1 - duskDeepen`, so dusk wins outright — full strength through chapters 0–4 where
      a shutdown actually happens, and exactly zero at `duskDeepen === 1`. That is not
      only taste: `LAMP_BASE`'s doc bounds the lamp so `LAMP_BASE * 0.45 < CAST_BASE`
      keeps the screen the last light standing at chapter 5, and an ungated lift would
      break that inequality. Gated, the endpoint holds **exactly as written** (0.45 <
      0.5), and `f(d) = (1 + 0.8(1−d))(1 − 0.55d)` is monotonically decreasing, so the
      lamp never bumps on the way there. Stated honestly: mid-scrub the lamp already
      exceeded the cast's floor in shipped code (0.725 vs 0.5 at `duskDeepen` 0.5); the
      lift makes that larger while it lasts, and only after a shutdown. That is the part
      the owner's eyes are for.
- [ ] No visible pop when scrubbing back and forth across the dock.

### Blocked by
None.

---

## Slice 7 — Two guitars and an amp · HITL · item 8

### What to build

A guitar corner against the left (−X) wall: the amp on the floor, the classical guitar
on a stand beside it, the electric hung on the wall above.

> **CORRECTED, session 29 — the corner reads in chapter 5's pull-back, NOT chapter 3's
> wide.** This section assumed both. Projecting candidate sites through the real
> `cameraPath` poses at the real `journeyFov` says otherwise:
>
> | pose | guitar corner (x −1.9, z −0.8 … +1.6) |
> |---|---|
> | ch2→3 crane `(-1.55,1.6,0.95)` | **out of frame or behind** the camera (ndcX −1.7 … −3.6) |
> | ch3 wide `(-1.45,1.95,1.7)` | **out of frame at every z** (ndcX −1.2 … −6.0) |
> | ch5 pull-back `(1.9,2.05,2.1)` | **in frame, well placed** (ndcX −0.28 … −0.95) |
>
> The cause is ADR-014 §3: it recomposed chapter 3 onto the **+X window wall** so the
> cat tree reads, which turns that shot away from the −X wall. Placement is still
> forced — +X carries the window and the cat tree, the back wall carries the desk, the
> poster and slice 9's frames — so the −X wall is the only home, exactly as this slice
> specifies. What changes is which shot the owner should judge it in.

From the owner's reference images. Slice 0 moved all three out of `public/` into
gitignored **`assets-src/workstation/`**, filenames unchanged — they are modelling
reference and must never ship:

| Reference | Reads as |
|---|---|
| `classic-guitar-…webp` | Nylon-string classical. Natural spruce top, rosewood back and sides, slotted headstock, decorative rosette, tie-block bridge. |
| `esp-…ax-50-…webp` | ESP LTD AX-50, silver satin. Angular body of straight edges and sharp horns, two black humbuckers, rosewood board with dot inlays, chrome hardware. |
| `images.jpg` | Black combo amp. Tolex cabinet, silver weave grille cloth, top-mounted control panel with a knob row, chrome corner protectors, a small standby lamp. |

The AX-50's body is the easy one — a `Shape` of line segments, extruded. The
classical's waist needs bezier curves in the `Shape`, then `ExtrudeGeometry` with a
bevel for the soft edge.

### New builders

House pattern per `AGENTS.md`, precedent in `builders/lamp.ts` and `builders/catTree.ts`:

- `builders/guitarAcoustic.ts` — `buildGuitarAcoustic(opts): Group`, exports `GUITAR_ACOUSTIC_X/Z`
- `builders/guitarElectric.ts` — `buildGuitarElectric(opts): Group`, exports `GUITAR_ELECTRIC_POSITION`
- `builders/guitarStand.ts` — `buildGuitarStand(opts): Group`, an A-frame tube stand
- `builders/amp.ts` — `buildAmp(opts): Group`, exports `AMP_X/Z`

Every placement constant is derived from `ROOM.leftX` and `BASEBOARD.proud`
(`builders/room.ts:9-15, 30-38`) **inside the builder**, never typed into `RoomScene`.
Segment counts branch on `detail === "high" ? N : M`.

### Materials

New slots in `builders/materials.ts`: `guitarTop`, `guitarBody`, `fretboard`,
`guitarSilver`, `ampTolex`, `ampGrille`, `ampPanel`, `ampLamp`. Reuse `metal` for
chrome hardware. Two canvas bakes: the rosette, and the grille weave. **Every new slot
must be added to the hand-maintained `dispose()` array at `materials.ts:360-391`** —
that array does not check itself.

**The amp's standby lamp is red, not green.** Do not reuse `materials.led`: it is one
shared instance driving both the tower and CRT lamps, and writing it would light the
machine's LEDs. Give the amp its own emissive material, and no `pointLight` — no
builder in this codebase returns a light (`lamp.ts:19-22`).

**Placement.** Read `lamp.ts:50-65` first; `LAMP_X`/`LAMP_Z` put the corner lamp on the
back-left. The amp goes **forward** of it along the −X wall so they do not intersect.

### Acceptance criteria

Measured by building the real set through `jiti` (four builders, both detail levels):

- [ ] Three props visible in `?scene=room`, orbitable, correctly proportioned against the 1.7 m desk. *(Owner's eyes.)*
- [x] Nothing intersects the corner lamp, the baseboard, or the chair. Nine pairwise
      box tests clear; every prop clears its binding surface (floor-standing props the
      baseboard face at −2.079, the wall-hung electric the wall plane at −2.100, which
      it clears by 20 mm). The desk cannot be reached at all — the corner's `max.x` is
      −1.636 against the desk's −0.85.
- [x] The chapter 2→3 crane through `(-1.55, 1.6, 0.95)` does not clip the amp or the
      guitar neck. Nearest approach **0.639 m** (the classical), against a 0.1 m near
      plane. Scrubbing the whole ride is still the owner's check.
- [x] Room total still under 150 k tris. **13,418** at high (the corner adds **3,362**,
      of which 2,360 is the classical's bevelled extrusion); **5,542** at low.
- [x] `detail: "low"` renders a coherent lower-poly version — all four builders branch
      their segment counts, and the corner drops to 894 tris. No prop is left at high
      detail beside low ones.
- [x] All new materials appear in `dispose()`. Verified by wrapping every slot's own
      `dispose` and running the room's: **36/36 slots disposed, none missed.** Worth
      keeping — the array is hand-maintained and, as `materials.ts` says, does not check
      itself. The ten mount/unmount cycles against `experienceState.perf` are still the
      browser-side confirmation.
- [ ] **Owner looks at chapter 5's pull-back** (not chapter 3's wide — see the
      correction above) and says the corner reads right.

**One defect found and fixed by the measurement:** the first build pivoted the lean at
floor level, which swung the classical's bottom corner to `min.y −0.02` — 2 cm under
the floorboards. It now sits in the stand's cradle at `STAND_CRADLE_Y`, exported from
`guitarStand.ts` so the instrument and the thing holding it cannot drift apart.

### Blocked by
None.

---

## Slice 8 — A plant on the desk · AFK · item 9

### What to build

`builders/plant.ts` — a small pot (lathe), a soil disc, and 6–9 leaves as thin
extruded shapes on seeded, slightly randomised angles.

**Placement.** `y = DESK_TOP_Y` (0.72). The desk spans x ±0.85, z −0.995 to −0.245.
Occupied: keyboard 0.03, mouse 0.42, speaker 0.28, CD stack 0.6, mug −0.62, notebook
−0.42. Target the back-right corner around **x 0.74, z −0.86** — near the window wall,
out of the mug's sip arc, and clear of the chapter 4 dock camera, which sits on the
screen's x of −0.22.

> **Shipped at x 0.757, z −0.902, and neither number is typed.** A prop wedged into
> a corner has two edges to fall off, so `plant.ts` exports `PLANT_REACH` — an upper
> bound over the whole seeded range of leaf lengths and lean angles, 72.8 mm — and
> derives both coordinates from `DESK_SIZE`/`DESK_CENTER_Z` less that reach and a
> 20 mm clearance. Widening the leaves now backs the pot off the edges by itself.
> `DESK_CENTER_Z` is new: `RoomScene` carried the desk's z as a literal, and a corner
> derived from a retyped copy of it is a corner that stays put when the desk moves.

### Acceptance criteria

Measured by building the real set through `jiti` at both detail levels, from
`RoomScene`'s placement literals (harness not committed; recipe in
`docs/qa/headless-qa-notes.md`).

- [x] Does not intersect the CD stack or the desk edge. Box tests clear at both detail
      levels: **26 mm** of plan-view gap to the CD stack — which also tops out at
      y 0.764, below every leaf — and **31 mm / 41 mm** to the desk's +x and back
      edges. Pairwise against all 20 other props: no intersection.
- [x] Clear of the mouse grip `(0.42, 0.757, -0.46)` and the whole mug-sip path.
      **486 mm** to the grip; the sip path's nearest approach is **1040 mm**, still
      973 mm once the carried mug's own body is allowed for. `armPose.ts:118-124`:
      a pose slerp has no arc control, so anything near a pose path is a hazard —
      this is a third of the room away from both.
- [ ] Visible in the chapter 3 wide; not blocking the CRT on the chapter 4 dock
      approach. **Half of this is wrong and the tick is withdrawn — see the
      correction below.** The dock half holds: over 201 samples of the ch3→ch4 ride,
      rays from the camera to the CRT's centre and four corners never meet the plant.

> **CORRECTED, session 31 — the plant is NOT properly visible at chapter 3, and the
> measurement that said it was had a hole in it.** The probe assembled the world from
> `RoomScene`'s placements, which is the room **and nothing else**: `FullScene` mounts
> `<Figure/>` as an untransformed sibling, and the probe never added it. So the
> "unoccluded, 41 × 55 px, first hit on the raycast" reading was taken in a room with
> nobody sitting in it.
>
> Re-run with the real `buildBody` rig in the scene: **27 of 49 sampled points on the
> plant (55 %) are blocked by the figure** — and that is the bare body, before hair,
> so the true figure is worse. The screenshot in `public/screens/portfolio.jpg` is
> chapter 3's wide and the plant cannot be picked out in it at all.
>
> Nothing is broken — the plant clears every prop, sits on the desk and never blocks
> the CRT. It is set dressing that landed behind the person. **The lesson is the
> general one: a probe that builds `RoomScene` alone is measuring an empty room.**
> Any future visibility claim has to include the figure.
>
> The fix, if the owner wants one, is the desk's back-LEFT corner (past the mug at
> x −0.62, clear of the tower at −0.22), which the chapter-3 camera sees from the
> left of the figure rather than through it. `PLANT_X`/`PLANT_Z` derive from
> `PLANT_REACH`, so the move is a sign change and a re-measure, not a retune.
- [x] Material slot added to `dispose()`. Three of them, and verified the way slice 7
      verified its own: wrapping every slot's `dispose` and running the room's says
      **39/39 disposed, none missed** (36 before this slice).
- [x] Seeded randomness only — `mulberry32` from `src/lib/prng.ts`, never `Math.random`.
      One stream, `seed ^ 0x504c4e54`, for leaf length, lean, azimuth nudge and roll.

Not an acceptance criterion but worth recording: the plant costs **508 tris at high,
232 at low**, against the room's 150 k budget. Leaf *count* is deliberately not
branched on detail — it is the silhouette — so `detail: "low"` drops segment counts
and keeps the same plant.

### Blocked by
Slice 7.

---

## Slice 9 — Framed photographs · HITL · item 10

### What to build

Three framed photographs on two different walls, using thumbnails already shipping in
`public/pictures/`. See ADR-015 for why this is allowed and what it costs.

- New `builders/frame.ts` — `buildFrame({ src, w, h }, opts): Group`. Moulding from
  four boxes, a mat plane, a photo plane. The photo's material starts at the mat colour
  and gets its `map` set when the texture resolves.
- `builders/RoomScene.tsx` — three rows in `placements`, plus a disposal path for the
  loaded textures. They are **not** in `createRoomMaterials`, so its `dispose()` will
  not catch them.

**Walls.** The back wall (z = −1.05) already carries the poster at x 0.35; hang two
frames to its left at roughly x −0.9 and x −1.4. Hang the third on the left wall
(x = `ROOM.leftX`) above the guitar corner, facing +X. Sit each 6 mm proud of its wall
plane, matching `poster.ts`.

> **CORRECTED, session 30 — twice, and both times for the same reason as slice 7.**
> ADR-014 §3 recomposed chapter 3 onto the +X window wall, and this section was
> written as if it had not been.
>
> 1. **Both frames cannot go left of the poster.** Chapter 3's wide cuts the back wall
>    at about **x −1.05**; a landscape frame swept in 5 cm steps from −1.45 to −1.05 is
>    clipped at every position until the last. So `portrait-01` keeps x −0.9 and
>    `cat-07-both` moved to **x +1.0**, the poster's *right*, where a frame reads in
>    all three shots that see this wall (ch3 wide, ch5 pull-back, the ch2→3 crane). The
>    wall also composes better for it: the poster between two photographs.
> 2. **The left-wall frame is not in chapter 3's wide and cannot be** — the criterion
>    below asked for it there. Five z positions × two heights, all out of frame. It
>    reads in **chapter 5's pull-back**, exactly like the guitar corner it hangs over.
>
> Shipped: `portrait-01` at (−0.9, 1.5), `cat-07-both` at (1.0, 1.5), both on the back
> wall; `ride-03-ladakh` at (`ROOM.leftX`, 1.45, 0.4) facing +X, 80 mm above the
> classical's headstock.

**Which photographs.** The owner's call — `src/lib/pictures.ts`'s header is explicit
that the picture set is the owner's, not an agent's. Proposed starting set, all
already shipping:

| Frame | Candidate | Why |
|---|---|---|
| back wall, left | a `portrait` group photo | the owner, so the room reads as his |
| back wall, right | `cat-07-both` | both cats in one frame |
| left wall | a second `cats` photo | spreads them across two walls, as asked |

**Chosen by the owner, session 30:** `portrait-01`, `cat-07-both`, `ride-03-ladakh`.
The third is a bike photograph rather than a second cat — over the guitars, the corner
becomes the things done away from the desk.

> **`portrait-01` hangs its viewer copy, not its thumbnail.** Every thumbnail is
> cover-cropped to a uniform 4:3 and that photograph is a 457 × 800 portrait, so its
> thumb is a headless torso — fine in the grid, wrong in a frame. Looked at before
> shipping it, which is the only way this was ever going to be caught. The owner chose
> the viewer copy over swapping the photograph or building the `wall/` crop set;
> ADR-015 carries the amendment.

### Acceptance criteria

Measured through `jiti` — geometry and cameras against the real modules, and the async
path driven through a stubbed `<img>` so load, error and teardown are real code paths.

- [x] Three frames on two different walls, each 6 mm proud, facing into the room.
      Back faces land at exactly `ROOM.backZ + 0.006` and `ROOM.leftX + 0.006`; no
      frame reaches into its wall, and none touches the poster, the lamp, the
      classical, its stand or the hung electric.
- [x] Textures load asynchronously. The scene renders complete with empty mats while
      they are in flight and never blocks on them. One request per frame; every frame
      builds with no `map` and the mat's own colour, never black.
- [x] A deliberately broken `src` leaves an empty frame and logs once. No throw, no
      `ExperienceBoundary` trip. Two consecutive failures on one source log **once**.
- [x] `colorSpace = SRGBColorSpace` on every loaded texture, or they render washed out
      beside the canvas bakes. Asserted on the texture the material actually holds.
- [x] Textures disposed on room teardown. 3/3 materials and 1/1 loaded texture freed,
      **and a load arriving after teardown is dropped rather than assigned** — an
      in-flight request cannot be cancelled, so `frame.ts` flags it and disposes the
      late texture instead. The browser-side mount/unmount × 10 against
      `experienceState.perf.textures` is still the owner's confirmation.
- [x] Legible at chapter 3's wide from `(-1.45, 1.95, 1.7)` — for the two frames that
      shot can see: **144 × 164 px** and **82 × 93 px** at 1440×900, both unoccluded on
      a raycast against the whole world. The left-wall frame is **118 × 93 px at
      chapter 5's pull-back**; see the correction above for why it is not in chapter 3.
      No `wall/` crop set needed for softness — the one crop problem was framing, not
      resolution.
- [x] **Not** added to `SHED_ORDER`. The ladder stays at nine rungs.
- [x] Owner picks the three photographs. Done, session 30.
- [ ] The owner looks at all three and says they read right. *(Owner's eyes.)*

`RoomScene` now imports `src/lib/pictures.ts` for the ids and the shipped pixel
dimensions — never a typed aspect ratio, which is a stretched photograph waiting to
happen. That puts the captions in a **16 KB lazy chunk shared with the Gallery, not in
the initial bundle**, checked in `out/`. The standing rule it must not break is
`painter.ts`'s, and `painter.ts` is untouched.

### Blocked by
Slice 0.

---

## Slice 10 — The portfolio project and the essay · HITL · items 13, 14

### What to build

Two cross-linked artifacts.

**(a) A `PROJECTS` entry for this site.** `src/lib/projects.ts`, `slug: "portfolio"`.
This auto-wires with no other code change: `Explorer` builds its list from `PROJECTS`,
`lazyApps.ts:24-26` maps `project-<slug>`, `register51.ts` registers each one, and
`stats.ts:45` reads `PROJECTS.length` — so the "projects documented" stat and the BIOS
POST line update themselves, 5 → 6.

Needs `public/diagrams/portfolio.svg`, hand-structured per `docs/diagram-authoring.md`.
A screenshot is optional and, unusually, allowed to be real — it is this site, not a
client's.

**(b) The essay, at its own URL.** `src/app/how-i-built/page.tsx` → a real
`/how-i-built/` route. Static export handles extra routes fine, and this gives the
essay a shareable, indexable home that works from every surface — including the
sign-off card, where the static floor is `display:none` and an in-page anchor would go
nowhere.

- New `src/lib/howIBuiltThis.ts` — the content as **structured sections**, mirroring
  `resume.ts`'s shape. Not one blob: 800–1200 words in a `<pre>` inside a 640 × 480
  window is unreadable, and `WordPad.tsx` is the precedent for rendering typed sections
  richly.
- New `src/app/how-i-built/page.tsx` — the DOM route.
- New `src/components/win98/apps/HowIBuiltThis.tsx` — the in-CRT view, WordPad-shaped,
  reading the same module.

### Win98 app wiring — seven touchpoints

1. `src/lib/win98State.ts` `DEFAULT_ICONS` — `{ id: "how-i-built", label: "how_i_built_this.doc", glyph: "document" }`. Column 1, rows 3–4 are free.
2. Reuse the existing `document` glyph, so `pixelIcons.tsx` and `painter.ts`'s `drawGlyph` switch both need **no** change. Adding a glyph means editing both, and `painter.ts:177-186` warns that its switch is not compile-forced — a missed case silently draws nothing on the CRT.
3. `shell/appDefs.ts` — `APP_DEFS["how-i-built"]`, title `"how_i_built_this.doc - WordPad"`.
4. `apps/register52.ts` — `registerApp("how-i-built-this", HowIBuiltThis)`.
5. `apps/lazyApps.ts` — `LOADERS["how-i-built-this"] = load52`.
6. `apps/Explorer.tsx` — a row in `VIEWS.c.items` so it is reachable from `C:\`.
7. `shell/StartMenu.tsx` `ENTRIES` — optional.

### The link, in four places

| Surface | Target |
|---|---|
| start screen, next to Résumé (slice 3) | `/how-i-built/` |
| `SignOff.tsx` contact nav | `/how-i-built/` |
| `Footer.tsx` | `/how-i-built/` |
| the CRT desktop | the icon, opening the app |

`SOCIAL_LINKS` is not the right home — `DialUp` resolves those to external URLs by
matching `appId` against `label` (`DialUp.tsx:36-37`), and this is an internal page.
Add it as its own `NavLink` in `src/lib/nav.ts`, beside `RESUME_LINK`.

### What the essay should cover

The owner writes or approves the prose; the site is first-person and the voice is his.

- Where the idea came from: the first computer, and why a Windows 98 machine at dusk.
- The working method — specs first, agents implement, the owner reviews. The same claim the tagline makes, shown rather than asserted.
- The real architecture: static Next.js export; one Win98 store feeding two renderers (a 2D canvas painted onto the CRT, and live DOM when docked); scroll as a camera scrubber.
- What went wrong. Three retired designs sit in the Recycle Bin (`lens.exe`, `glass_cube.scn`); the honest version of this essay says why they were binned.
- What AI was good at, and what it was not.

### Acceptance criteria

- [x] `PROJECTS` has 6 entries; the "projects documented" stat and the BIOS POST line
      both read 6 with no hand edit. Both confirmed: `out/index.html` renders `6`, and
      the POST line resolves to `Loading portfolio: 6 projects, 7 capability areas`.
      (`bootScript.ts`'s `figure(4)` is an **index** into `APPROACH_STATS`, not a
      literal 4 — it looks hardcoded and is not.)
- [x] The portfolio project opens from My Projects in the docked shell — driven in a
      real browser: My Projects → *This Portfolio* opens a window carrying the inlined
      `data-diagram="portfolio"` and `/screens/portfolio.jpg`. **The cinematic CRT half
      of this criterion is not testable and never was**: session 22 established that a
      window body is unreachable on the glass in the shipping journey (undocking needs
      every window closed or minimized, and `paintDesktop` skips minimized ones).
- [x] `public/diagrams/portfolio.svg` exists and draws on, per
      `docs/diagram-authoring.md`. 10 edges all carrying `pathLength="1"`, 10 arrows,
      10 nodes, 3 labels — 33 elements, every one with a `data-step`; 2 `data-key`
      nodes; `pf-` id prefix; same 720 × 560 viewBox as its neighbours; no baked
      `opacity="0"` (rule 10). Confirmed inlined and live in the app.
- [x] `/how-i-built/` builds to `out/how-i-built/index.html` (42 KB) and is reachable
      with JS disabled — the essay's prose is in the prerendered HTML, checked by
      grepping the built file rather than the running page.
- [x] The in-CRT app opens from the desktop icon and from `C:\` in Explorer, reading
      the same `src/lib/howIBuiltThis.ts`. Opened from the desktop icon in a real
      docked shell: the window titles `how_i_built_this.doc - WordPad`, the lazy chunk
      registers (real content, not the "Insert Disk 2" placeholder), and the essay body
      and "Open in browser..." control both render.
- [x] The `register52` chunk still splits out of the initial bundle in `out/`
      (ADR-012 §8). The chunk carrying `HowIBuiltThis` is lazy-only — not referenced
      from `out/index.html`.
- [x] The link is present on the start screen, the sign-off card, and the footer —
      plus `nav.ts` as its own `NavLink`, **not** a `SOCIAL_LINKS` entry (`DialUp`
      resolves those to external URLs by label match).
- [x] **Confidentiality check:** no client name and no client spend figure anywhere in
      the essay, the project entry, or the diagram. Scanned for currency symbols,
      spend/revenue/contract wording and money-shaped figures: the only hit is the file
      header restating the rule itself. Every capitalised token in the essay is a
      technology, a sentence start, or `CD`/`DOM`.
- [ ] Owner reads the essay before it merges. **Still open — the prose is an
      agent-written draft** and `howIBuiltThis.ts`'s header says so.
- [ ] Owner looks at `public/screens/portfolio.jpg` and agrees it is the shot to ship.

**The screenshot is a genuine capture, which no other card's is.** Driven through the
real experience at 1440 × 900 — power pressed, boot watched out, scrolled to
`REST_POINTS[3]` — then encoded to JPEG q84 (49 KB; the PNG was 199 KB and this is a
photographic render, so JPEG is the right container, at the same quality gate 6.2
settled for the photographs). Two things had to be handled and are worth recording:
**the fidelity watchdog had already shed the scene to `low`** before the first capture,
because headless renders this at 2–6 fps — it needs `?tier=high` pinned; and the
**Next.js dev-overlay badge** sits in the bottom-left of a dev-server capture and must
be removed before the shot. `Project.screenshotIsReal` is new, and exists so
`ProjectWindow` does not label a real capture "(recreation)" — the ban on raw client
captures is unchanged and absolute; this flag is true for this one card only.

**One thing to set before deploy:** the URL pill on this card derives from `SITE.url`
via `NEXT_PUBLIC_SITE_URL`, which is unset in the repo, so a local build shows
`example.com`. That env var already governs `metadataBase`, the canonical URL and
every OG URL on the site, so it needs setting regardless — this card just makes it
visible.

### Blocked by
None.

---

## Verification

**Per slice:** `npm run lint` and `npm run build` green.

**Scene work (slices 5–9)** — `npm run dev` on port **3004**:

| Check | How |
|---|---|
| props in isolation | `?scene=room` — orbitable, no choreography |
| character in isolation | `?scene=character` — the mug is null here by design |
| the sip, on demand | `window.__sipNow(2.5)` |
| arm pose state | `window.__armPose` |
| triangle budget | the `[room] ~N tris` log, before and after |
| leaks | `experienceState.perf` across ten mount/unmount cycles |
| headless | the jiti recipe in `docs/qa/headless-qa-notes.md` |

**Entry work (slices 1–4):**

- Slow 3G with cache disabled — no floor flash, no Courier New frame.
- `?tier=static`, `prefers-reduced-motion: reduce`, JS disabled, WebGL disabled — the loader always yields to the floor.
- 360 px viewport — the title card holds one line.
- Tab from load: power button → résumé → how-i-built.

**Whole ride, once at the end:** scrub all six chapters forward and backward on a
production build served from `out/`. Shut down from the Start menu at chapter 4 and
confirm the room stays readable. Then walk
`docs/qa/11.1-opening-and-fit-checklist.md` for regressions.

**New gate doc:** `docs/qa/12.1-entry-room-record-checklist.md`, following the shape of
the 11.1 checklist, recording what was actually looked at and by whom. Per
`HANDOFF.md:97-110`, a gate record outranks an ADR on what actually ships.

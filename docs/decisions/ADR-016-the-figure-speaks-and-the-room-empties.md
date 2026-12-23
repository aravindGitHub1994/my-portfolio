# ADR-016: The figure speaks, the film stops on every line, and the room empties

## Status
Accepted — the owner approved this text and plan-0013 on 2026-12-22. The decisions in it were
made with them one at a time the same day.

**Amends:**

- **ADR-012 §5** — the chapter table, and the soft snap between chapters.
- **ADR-012 §2 and ADR-013 §1** — the figure's legs gain joints. The arm rule is unchanged.
- **ADR-013 §3a and ADR-014 §6/§9** — the entry frame's copy, what may appear during the
  boot, and what "skip" means.
- **ADR-013 §8 and ADR-014 §8** — the cats are rebuilt with legs and gain behaviours.
- **plan-0012 slice 6** — shutting down no longer brightens the room.

**Unchanged:** one store / two renderers and the dock contract (ADR-012 §4), the brightness
contract (gate 2.3), props are driven never re-parented (ADR-013 §6), no eyes or mouth on
the figure (ADR-012 §2; *since amended by ADR-018: he has both*), the nine-rung shed ladder (ADR-014 §5), what the scene may sample
(ADR-015), zero Microsoft IP (ADR-012 §10), and the confidentiality rules.

## Date
2026-12-22

## Context

The owner asked for three things: site content that matches a new resume, a better camera
and scene, and comic-style speech bubbles in which the 3D figure introduces himself. A
written brief (shot list, dialogue, cat direction, ending) followed. Checking it against the
code turned up five facts that shape the design:

1. **The camera halts mid-move.** `sampleCameraPath` applies a smoothstep to every segment
   between two keys, so speed falls to zero at *every* key, including the arc keys that exist
   only to steer around the figure. The path is right and the motion along it stutters.
2. **The page can come to rest between shots.** The snap is `proximity` at 20 %, so a visitor
   can stop halfway through a move. That is tolerable for a camera ride and not for dialogue,
   where a line must belong to a frame.
3. **The figure cannot stand.** `buildBody.ts` says it outright: "the pose IS the model". The
   arms were rigged by ADR-013 §1; the legs are still fixed capsules in a seated pose.
4. **The cats cannot walk.** `cat.ts` builds them as loaves with two tucked front paws, which
   was the right economy for background animals and rules out jumping down.
5. **Nothing in the scene casts a shadow.** A seated figure hides this. A walking one would
   appear to float.

The room also has no door, and the owner's ending needs somebody to leave through one.

## Decision

### 1. The figure speaks in comic bubbles, and the bubbles are page elements

One bubble is on screen at a time, in a hand-lettered, openly licensed font. The tail points
at the beard, since there is no mouth and none is being added. When his head is out of frame
the tail points at the screen edge nearest him.

The bubble is DOM, placed each frame from a projected 3D point, exactly as
`PowerButtonAnchor` places the power ring. The anchor writes to `experienceState`; no React
state changes per frame. DOM text stays sharp at any size and can be announced by a screen
reader, neither of which is true of text drawn into the canvas.

The lines live in `src/lib/introScript.ts`, because they are content. Every claim in them
must be supported by the resume.

The nod and head turn are written through `headOffset` in `idle.ts`. That driver remains the
**only** writer of head rotation.

### 2. A "stop" becomes a first-class idea, separate from a chapter

A **chapter** is a stretch of scroll. A **stop** is a composed frame where the page may rest,
with at most one bubble. Until now each chapter had exactly one and the two were the same
thing. `chapters.ts` gains a `STOPS` list, and the page always settles on one.

There are still six chapters and the dock is still index 4, so `DOCK_REST_INDEX` and every
module that measures from it keep their meaning:

| # | Chapter | Brief's shot | Stops | Lines |
|---|---|---|---|---|
| 0 | Power on | 1, 2 | opening wide; monitor | 1, 2 before the press; 3 during boot |
| 1 | The reveal | 3 | three, near one framing | 4, 5, 6 |
| 2 | The details | 4 | keyboard; mug; cat | 7, 8, 9 |
| 3 | Over the shoulder | 5 | one | 10 |
| 4 | The dock | 5 | the dock pose | none |
| 5 | Sign-off | none | closing wide | none |

The brief's shot 6, the ending, is **not** a chapter. It is not scrubbed (see §5).

`REST_POINTS` stays, as each chapter's final stop. Chapter 1's old "glow" beat now happens
during the boot, when the room changes from lamp light to screen light.

### 3. The camera flows between stops and has two sets of positions

`sampleCameraPath` stays a pure function of progress, so scrolling backwards is exact. What
changes is the motion: it eases at stops and passes through steering keys without slowing.

Landscape and portrait get separate positions for the same stops at the same progress values,
chosen by aspect. Rotating a tablet therefore changes the framing and never the visitor's
place in the story. The dock pose is shared, and `viewport.ts` still owns it.

ADR-014 §3 rejected per-key field of view because it put two knobs on one target. This is not
that: field of view is still set only by `journeyFov`, and the portrait set moves the camera.

### 4. Dusk becomes night as the visitor scrolls

The window and room light move from dusk to moonlit night on scroll progress, and return when
scrolling back. The room before power-on is darker than today, so the change to teal screen
light is large. **That contrast is made by lowering the room, never by raising the screen:**
the 0.7 luminance cap and `CAST_MAX` 2.6 stand.

Soft contact shadows are added under the figure, cats and furniture. The high tier also gets
one real shadow, from the moonlight. Neither is a rung on the shed ladder: a shadow that
vanishes from under a walking figure is a visible pop, which is the test ADR-014 §5 set.

### 5. Shutting down plays an ending, driven by time

Choosing Shut Down, in the Start menu or by a button on the closing wide, plays this: the
screen dies, the camera returns to the opening wide and holds still, he stands and says line
11, walks out switching off the lamp, the cats follow, the empty room sits in moonlight, and
the contact card appears. Power on restarts the film.

- **It is a small state machine in `src/lib/ending.ts`**, pure like `powerPress.ts`. It plays
  on a clock, not on scroll, for the reason the boot does: running it backwards by scrolling
  would feel wrong.
- **It never holds contact details hostage.** The links also sit on the closing wide, and any
  click or key during the ending goes straight to the contact card.
- **It releases the dock first, by intent.** ADR-012 §4's rule that `docked` is never released
  by a timer still holds.
- **The room publishes; the character consumes.** The door, lamp switch and chair go on the
  `propHandles.ts` noticeboard beside the mug. `RoomScene` still never imports from
  `character/`.

### 6. Legs gain joints, and the seated pose must not move

Hips, knees and ankles become pivots, following ADR-013 §1: lengths fixed at build time, only
rotations animate, and at rest every vertex lands where it does today. That last property is
a test, not a hope, and it is what makes the change safe to land before any walking exists.

Standing and walking also move the figure's root. That is new, and it belongs to the ending
alone. Arms continue to move only by rotating their four pivots.

The cats are rebuilt the same way: jointed, with a resting pose that matches today's loaf. They
look at the screen, at him or at a feather toy, and never hold a stare at the camera.

### 7. "Skip" means "take me to the desktop"

A visible Skip intro button stays up from the opening until the over-the-shoulder shot and
goes straight to the docked desktop. Any key does the same, except Tab, modifiers and
function keys, and except the scroll keys once the boot is over, which step between stops.

Today a skip only ends the boot, which was enough when nothing after it asked for time.

Bubbles 1 and 2 replace the "off since 1998" and "press power" captions. Bubble 3 appears
during the boot, which ADR-013 §3a and ADR-014 §9 restricted. The purpose of that rule is
kept: **the bubble must never cover the boot text or the splash.**

## Alternatives Considered

### Bubbles drawn inside the 3D scene
- Pros: they sit in the room's light and depth.
- Cons: blurred text, invisible to screen readers, and bloom would smear white shapes.
- Rejected: ADR-012 §4 moved the desktop to DOM at the dock for the same reasons.

### Bubbles in the opening only, or in one close-up only
- Pros: less to build, less chatter.
- Rejected by the owner in favour of the full script. The risk of feeling chatty is met by one
  short line per stop, and by the skip.

### Keep soft snapping and fade bubbles by scroll distance
- Pros: no change to how scrolling feels.
- Rejected: a visitor could rest between two lines with half a bubble showing. The cost of
  the choice made is a firmer scroll, which the owner must judge on real hardware.

### Ship the ending later, or a version where nobody walks
- Pros: most of the value sooner; the riskiest work cannot delay the rest.
- Offered, and recommended, as a separate release. The owner chose one release with the full
  walk-out. The still version remains a fallback only if the owner asks for it.

### Swap in a second, standing figure for the ending
- Pros: the seated model is untouched.
- Rejected: the swap needs a cut, and the ending is one unbroken still shot. It would also
  mean two bodies to keep matching.

### Import animated models for the walk
- Pros: better motion for less code.
- Rejected: ADR-012 §3 and ADR-015 allow no imported geometry, and the site's own case study
  says there is none.

### One set of camera positions with bubbles in a fixed strip on phones
- Pros: every shot is composed once.
- Rejected by the owner. Many visitors will arrive from a link on a phone, and the figure
  would be small with empty space around him.

## Consequences

- **The page is longer and firmer to scroll.** `RUNWAY_LENGTH_VH` grows. `DockSwap`'s engage
  and re-arm bands are fractions of the runway, so their pixel size changes and must be
  re-derived. ADR-013 §2 records the same trap.
- **Every shot is composed and checked twice**, once per orientation.
- **Line of sight to the power button still binds the opening wide** (ADR-014 §1). So now does
  seeing the door, lamp, cats and figure together, since the ending is held from that angle.
- **Plan-0012 slice 6 is reversed.** That slice kept him visible and typing after a shutdown.
  He now leaves, so the shutdown lift in `Lighting.tsx` goes.
- **The painter still shows the shutdown screen** for anyone who shuts down on the static
  floor or in the `?scene=shell` harness, where no ending exists.
- **More triangles and one more render pass on the high tier.** The figure's and the room's
  existing budgets are re-measured, and frame rate is judged on real hardware.
- **Bubbles are announced to screen readers**, but the canvas stays `aria-hidden` and the
  static floor remains the full text version. Reduced-motion visitors get the static floor as
  they do now, and a bubble shown under a forced `?tier=` appears without typing or pop.
- **Walk quality, scroll feel and the cats' manner cannot be proved by a script.** They are
  owner gates, and the plan places them.
- **Documents that describe the film go stale:** `CLAUDE.md`, `AGENTS.md`,
  `docs/design-system.md`, `README.md`, and the amendment notes at the head of ADR-012 and
  ADR-013. Correcting them is part of this change.

# HANDOFF — `entry-room-and-record`, slices 0–9 committed (2026-08-07, session 30)

## Start here next session

Working tree clean; lint + build green. Branch cut from `main` at `e51db04`.
**Slices 0–9 of [plan-0012](docs/plans/implementation-plan-0012.md) are done and
committed**, one commit per slice. Read the plan's slices; their acceptance criteria
are ticked with the measurements that closed them.

**Next: slice 10, and it is the last one.** It is blocked on the owner for the essay
prose — 800–1200 words that only they can write. Everything around the prose is
buildable: the route, the structured-sections module, the in-CRT WordPad view, and
the seven Win98 wiring touchpoints are all specified in the plan, and the `PROJECTS`
entry auto-wires the stat and the BIOS POST line from 5 to 6.

**One owner decision still open:** the essay prose. The tagline and the power-button
line were settled in session 29; the three photographs were settled in session 30.
All three are recorded in the plan — don't re-offer any of them.

## The owner-eyes queue

Nothing below is known-broken; it is known-unwitnessed. Accumulated across slices 1–9,
and none of it is checkable headlessly:

- the static floor never showing before the scene, at Slow 3G with cache disabled (1)
- no Courier New frame on a cold load (2)
- the scroll cue's legibility over chapter 1's teal desktop (2)
- the typography taste call across the whole entry and exit (2)
- the résumé link downloading, and not skipping the intro, on a real touch device (3)
- **chapter 5's pull-back** — the shutdown lift (6), the guitar corner (7), and the
  left wall's framed photograph (9)
- whether the desk plant *reads* at chapter 3's wide (8). It is provably in frame,
  unoccluded and 41 × 55 px at 1440×900 — which says it is there, not that it looks
  like a plant at that size
- the three framed photographs at their real sizes (9), and whether 192 × 144 is sharp
  enough on the two thumbnails. The measured escape hatch if not is a `wall/` crop
  group in `scripts/build-pictures.mjs` (ADR-015)
- the room's texture count returning to baseline over ten `?scene=room` remounts (9).
  The disposal path is proved mechanically, late arrivals included; the browser is
  where it counts

## What session 30 found

- **ADR-014 §3 keeps catching this plan out, in the same place.** Slice 7 found chapter
  3's wide looks away from the −X wall. Slice 9's frames hit it twice more: the
  left-wall frame is not in that shot either (five z positions × two heights, all
  out), and **two frames cannot both go left of the poster** — that shot cuts the back
  wall at about x −1.05. `cat-07-both` moved to the poster's right, x +1.0, where it
  reads in all three shots that see the wall. **Before placing anything against the −X
  or back-left wall, project it; do not trust a plan written before ADR-014.**
- **Look at the image before you frame it.** `portrait-01`'s thumbnail is a headless
  torso — every thumb is cover-cropped to 4:3 and that photograph is a 457 × 800
  portrait. No measurement would have caught it; opening the JPEG did. That frame
  hangs the viewer copy, and ADR-015 carries the amendment (its "thumbnails" wording
  is now "images", corrected in `CLAUDE.md`/`AGENTS.md` too).
- **The plant lands at 41 × 55 px in the shot it was specified for.** In frame,
  unoccluded, and near the centre — but small. If the owner wants it to read, the
  lever is `LEAF_LEN`/`LEAF_SCALE_*` in `plant.ts`, and the placement follows by
  itself: `PLANT_X`/`PLANT_Z` are derived from `PLANT_REACH`, so a bigger plant backs
  off the desk edges on its own. Do not move it by hand.
- **`DESK_CENTER_Z` is now exported from `desk.ts`** and `RoomScene` uses it for the
  desk row. It was a literal in two places waiting to disagree.

## What session 29 found that the plan had wrong

- **The guitar corner is not in chapter 3's wide.** ADR-014 §3 recomposed chapter 3
  onto the +X window wall, so it looks away from the −X wall the corner stands on. It
  reads in **chapter 5's pull-back**. Measured; numbers in plan-0012 slice 7.
- **ADR-015 cited ADR-012 §10; the procedural claim is §3.** Corrected at the source
  and in the three places it had propagated. §10 (zero Microsoft IP) is untouched.
- **Slice 3's "one trap" was already disarmed** — `PowerOn.tsx:338` already exempts
  anchors. Nothing was edited there.
- **The WCAG AA dip this file used to carry as open is closed.** Slice 2's
  `text-ink` bump took the role line from 4.06:1 to **8.80:1** at the same worst-case
  pixel. The lever nobody had listed was the text colour.

## Where `main` stands

**This file is a pointer, not a narrative.** Git history holds the story; what isn't
written down elsewhere lives in `docs/qa/headless-qa-notes.md`. **Older documents cite
sections of this file that no longer exist** — that records what was true when written.
Don't restore an old version to satisfy a citation.

`main` carries **ADR-012 + ADR-013 + ADR-014**. All gates PASSED except **11.1 §1,
which was not run**: ADR-014 §3/§4 — the entire viewport-adaptation half — shipped
proved by arithmetic and **has never been seen on a tablet**. `FOV_MAX_DEG = 75` is
taste, unconfirmed by eyes. iOS Safari's dynamic viewport is still unhandled (`750vh`
against an `innerHeight` trigger; nothing uses `dvh`/`svh`/`visualViewport`). **If any
of it bites, it is a new slice off `main`, not a regression.**

Gate 3.3 §4 answered "leave it" four times out of five, and gates 2.4/4.3/6.2 settled
the opening's numbers — `WAG_RATE = 1.2`, `PAN_HOLD_MS`, `PAN_DURATION_S` are **chosen
values, not placeholders**. Chapter 0's camera geometry is **forced, not chosen**;
plan-0011's measurements are carried in `docs/qa/11.1-opening-and-fit-checklist.md` §0
in full. Don't re-derive them.

## Standing rules, in precedence order

1. Root `CLAUDE.md` / `AGENTS.md` — the architecture contracts (one store two
   renderers, choreography owns scroll, the arm rig's four pivots, props are driven
   never re-parented, the shed ladder, zero Microsoft IP, confidentiality).
2. **A gate record outranks an ADR on what actually ships.**
   `docs/qa/6.2-picture-review.md` is the authority on the picture set — it cut 29
   photographs to 23, and ADR-013's "all 29 ship" is dead.
3. `docs/decisions/ADR-015-…md`, then `ADR-014-…md`, then `ADR-013-…md`. **ADR-015
   amends ADR-012 §3 and §9.** ADR-013's amendments: **§2a, §3a, §7a, §10a** (plus
   **§9a**). **ADR-013 §7a has one factual error** — it says two garnish rungs walk
   before the 30 s deadline; it is one. Recorded in `fidelity.ts`, not silently fixed.
4. `docs/plans/implementation-plan-0012.md`, then `-0011.md`, then `-0010.md`. The AFK
   gate is always lint + build green.

## Working here

- `docs/qa/headless-qa-notes.md` — how to verify this scene without eyes. **Read it
  before writing a probe.** The `jiti` recipe is the cheapest way in; session 29 added
  its newest trap — **jiti caches by specifier, not resolved path**, so a probe driving
  a module singleton must import it by the same specifier the module under test uses,
  or the writes are invisible and the test silently passes as a no-op.
- Two probes from session 29 are worth rebuilding rather than reinventing: projecting a
  candidate position through the real `cameraPath` at the real `journeyFov` (which
  found the chapter-3 error), and building the real room through `jiti` to count
  triangles, test collisions, and **verify `dispose()` covers every material slot** by
  wrapping each slot's own `dispose`. That array is hand-maintained and does not check
  itself. Harnesses are never committed here.
- **Compare sampled to sampled, never sampled to a literal** — `lerpVectors(a, b, 1)`
  is not bit-exactly `b`.
- Standing lesson: **a viewport matrix is only as wide as its widest entry.**
- **`w98-intro-seen` is write-only** (ADR-014 §6). Checklists open by clearing it; that
  step is a no-op, not a mistake.
- Agent memory worth loading: `noise-signal-redesign-state.md`, `owner-motif-privacy.md`,
  `client-name-leak-accepted.md`, `windows-shell-gotchas.md`.
- Committer identity resolves to the owner's work email. Raised twice, **left
  deliberately** — don't raise it a third time.

# HANDOFF — `entry-room-and-record`, slices 0–8 committed (2026-08-07, session 30)

## Start here next session

Working tree clean; lint + build green. Branch cut from `main` at `e51db04`.
**Slices 0–8 of [plan-0012](docs/plans/implementation-plan-0012.md) are done and
committed**, one commit per slice. Read the plan's slices; their acceptance criteria
are ticked with the measurements that closed them.

**Next: slices 9 and 10 — both blocked on the owner, and only on the owner.** Nothing
AFK is left in this plan.

**Two owner decisions still open:** which three photographs hang on the wall (slice 9)
and the essay prose (slice 10). The tagline and the power-button line were decided in
session 29 and are recorded in the plan — don't re-offer them.

Slice 9 is otherwise buildable today: ADR-015 already settles what the scene may
sample and that the loaded textures need their **own** disposal path, since they do
not come from `createRoomMaterials`. Starting it against the plan's proposed picture
set and swapping the three ids when the owner answers is a reasonable order — the
frames are the work, the photographs are three strings.

## The owner-eyes queue

Nothing below is known-broken; it is known-unwitnessed. Accumulated across slices 1–8,
and none of it is checkable headlessly:

- the static floor never showing before the scene, at Slow 3G with cache disabled (1)
- no Courier New frame on a cold load (2)
- the scroll cue's legibility over chapter 1's teal desktop (2)
- the typography taste call across the whole entry and exit (2)
- the résumé link downloading, and not skipping the intro, on a real touch device (3)
- **chapter 5's pull-back** — both the shutdown lift (6) and the guitar corner (7)
- whether the desk plant *reads* at chapter 3's wide (8). It is provably in frame,
  unoccluded and 41 × 55 px at 1440×900 — which says it is there, not that it looks
  like a plant at that size

## What session 30 found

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

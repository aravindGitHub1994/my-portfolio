# HANDOFF — next up: `figure-speaks` (ADR-016 + plan-0013), designed, nothing built (2026-12-22)

## Start here next session

**State:** on branch `figure-speaks`, cut from `main` at `85cf93b`. No code has changed. The
branch holds one commit, documents only, **not pushed**:

- `docs/decisions/ADR-016-the-figure-speaks-and-the-room-empties.md` — status **Proposed**
- `docs/plans/implementation-plan-0013.md` — 16 slices (0 to 15), status **draft**
- this file

**The owner has not yet approved either document.** They were presented; the next message asked
for this handoff. So, in order:

1. Ask the owner whether ADR-016 and plan-0013 are approved.
2. On a yes: do slice 0 (mark the ADR Accepted, amendment
   notes, `CONTEXT.md`, rule files, `.gitignore`), then slice 1 (resume content and PDF).
3. Slices 3, 4, 6, 7 and 11 depend only on slice 0. The plan has the full graph.

**Do not commit `docs/Aravind Krishna Kumar Resume.pdf`.** It is the owner's original, it is
untracked, and it contains their phone number. Never use `git add -A` until slice 0 has ignored
it. `graphify-out/` is also untracked, holds only an unfinished cache, and the owner said to
leave it alone.

## What is being built

The 3D figure introduces himself in comic speech bubbles across a six-shot film; the camera and
scene are improved; shutting the computer down plays an ending in which he and the cats leave;
and the content is brought in line with a new resume.

**Sources, in order of authority:** the settled answers below, then plan-0013, then ADR-016, then
the owner's creative brief at https://claude.ai/artifact/PndmF8JjTrXRnxkW2S7pnh (a Claude Doc:
read it with the Claude Docs connector, not a web fetch).

## Settled with the owner — do not re-ask

- **Bubbles** run through all shots, one per scroll stop. No mouth is added; the tail points at
  the beard. Hand-lettered comic font, openly licensed, not Comic Sans.
- **The script** is final and is in plan-0013. Lines 6 and 7 replace the brief's versions.
- **One release**, including the full walk-out ending. Shipping the ending later was offered and
  declined. A door goes on a wall the wide shot can see.
- **Sky** goes from dusk to night with the scroll, and back.
- **Phones** and upright tablets get their own camera positions, with the same story and lines.
- **Current job:** Stagwell Media, "Data Manager, Analytics", May 2024 to present. Bubble 4 says
  "Data Manager".
- **Stats:** 200+ consultants, 200+ websites "across my career", 600+ client accounts, 44
  Merchant Center accounts.
- **Merchant Center project:** rewritten around the daily report on the resume. Describe only the
  current report, on the site and in repo docs.
- **Personas project:** "Synthetic Campaign A/B Testing", personal, still in progress. Works end
  to end, no evals run. The tax-display experiment may be told as a sanity check, without
  invented numbers.
- **Resume PDF:** we generate a website version with no phone number.

**Added by the agent, told to the owner, not objected to:** shadows, contact links staying on the
closing wide, and a skippable ending.

## Working with the owner

- **They often answer by voice.** They closed a multiple-choice dialog because it blocked that.
  Ask one question at a time, in plain text, with a recommendation.
- They are not a programmer. Explain choices in everyday words.
- They have said before that they would rather check visuals once a branch is complete. Plan-0013
  stops for them at slices 3, 9, 12 and 15. **Confirm those early stops suit them** when asking
  for approval; slice 3 (scroll feel) and slice 12 (the walk) are the two worth keeping.

## What this session found in the code

- **The camera stutters because every key has a full stop**, including keys that only steer round
  the figure (`cameraPath.ts`, `sampleCameraPath`). The fix is to the motion, not the route.
- **Snapping is `proximity` at 20 %**, so the page can rest between shots. Lenis's snap also has
  `mandatory` and `lock` types.
- **Six chapters survive and the dock is still index 4**, so `DOCK_REST_INDEX` keeps its meaning.
  Stops become a separate list.
- **He cannot stand and the cats cannot walk.** His legs are fixed capsules; the cats are loaves
  with two paws. Both need joints, with the resting pose unchanged.
- **Nothing in the scene casts a shadow**, and the room has **no door and no front wall**.
- **"Any key skips" only ends the boot.** It does work during the opening; after the boot no key
  skips, which is what the brief noticed.
- **Plan-0012 slice 6 gets reversed.** The shutdown lift in `Lighting.tsx` exists so he can be
  seen still typing after a shutdown. In the new ending he leaves.
- **The phone number is also in** `public/resume.pdf`, `docs/resume.pdf` and `docs/resume.md`.
  Slice 1 replaces all three. Clearing git history is out of scope.
- **`stats.ts` disagrees with its own comments.** `bootScript.ts` reads that list by position, so
  keep the order.

## Traps that still apply

- **The opening shot is forced, not chosen.** Behind-right and high is what keeps the figure from
  hiding the power button, and the ring has no depth test, so a hidden button leaves it floating.
  Measurements: `docs/qa/11.1-opening-and-fit-checklist.md` §0. The ending is held from this same
  angle, so door, lamp, cats and figure must all be visible from it.
- **Changing the runway length changes the dock's catch zone in pixels.** Re-derive `ENGAGE_EPS`
  and `REARM_EPS`, and re-check the momentum guard by hand on real hardware.
- **Any visibility check must include the figure.** `RoomScene` alone is an empty room.
- **Project a position before placing anything** against the left or back-left wall. Plans have
  been wrong about what those shots see three times.
- **Pin `?tier=high` for screenshots** and read `__experienceState.fidelityTier` back. Headless
  runs at 2 to 6 fps, so the watchdog quietly strips the scene.
- **`jiti` caches by specifier.** Import a singleton exactly as the module under test does.
- **Lint forbids mutating hook return values.** Write camera values inside `useFrame`.
- **Compare sampled poses to sampled poses**, never to a typed number.
- `materials.ts`'s `dispose()` list is kept by hand. A new material left out of it leaks.

Read `docs/qa/headless-qa-notes.md` before writing any probe. Harnesses are never committed.

## Where `main` stands

`main` carries ADR-012 to ADR-015. **Gate 12.1 passed on 2026-08-10**, closing plan-0012.

Still open, none of it blocking:

- **Set `NEXT_PUBLIC_SITE_URL` before deploying.** Unset, a project card visibly shows
  `example.com`.
- **The essay** (`src/lib/howIBuiltThis.ts`) was accepted as it stands but is agent-written. A
  rewrite in the owner's own voice is theirs to do. Plan-0013 changes some facts it describes.
- **Tablets have never been checked by eye** (gate 11.1 §1 was not run), and iOS Safari's moving
  toolbar is unhandled. Plan-0013 slice 14 is the natural time to look.

## Standing rules, in precedence order

1. Root `CLAUDE.md` / `AGENTS.md`.
2. **A gate record outranks an ADR on what actually ships.** `docs/qa/6.2-picture-review.md` is
   the authority on the picture set.
3. ADR-016 once accepted, then ADR-015, 014, 013, 012.
4. Plan-0013. The unattended gate is always lint and build green; there is no test script.

Commit only when asked. The committer identity resolves to the owner's work email; that is
deliberate, so do not raise it.

**This file is a pointer, not a narrative.** Git history holds the older versions. Some documents
cite sections that no longer exist here; do not restore them.

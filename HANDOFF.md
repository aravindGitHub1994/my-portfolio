# HANDOFF — `figure-speaks` (ADR-016 + plan-0013): merged to `main` 2026-12-23 (2026-12-22)

## Start here next session

**State:** all of plan-0013 is merged to `main` and pushed, on the owner's word (2026-12-23). Check
`git log` before trusting this.

**Waiting on the owner:**

- Reading `public/resume.pdf` (slice 1) and the two project write-ups (slice 2).

Slice 3's scroll feel **passed**: the owner tried it and said it feels good.

**Gate A (slice 9) was never formally answered.** The owner gave notes on the cats, which were
fixed, then said to start on the ending. Their questions still stand in
`docs/qa/13.1-figure-speaks-checklist.md`.

The owner **passed the walk**. **Still open after the merge:** the owner's look on a real phone, two stale passages in the essay
("Dusk, not night" and "Scrolling doesn't scroll": they said later, and the words are theirs), and
whether `NEXT_PUBLIC_SITE_URL` is set in Vercel.

**Do not commit `docs/Aravind Krishna Kumar Resume.pdf`.** It carries the owner's phone number and
is now gitignored. `graphify-out/` is untracked and the owner said to leave it alone.

**Learned while building:**

- **The page settles itself** (`choreography/settle.ts`), not through `lenis/snap`: that picks the
  nearest stop, and never hears a dragged scrollbar or a phone's momentum.
- **Bands around a stop are written in vh** (`vhToProgress`), so changing the runway no longer
  resizes the dock's catch zone.
- **Check a camera position against his moving arms**, not only the seated pose. The first
  keyboard shot had his sleeve through the lens whenever he lifted the mug. Still open: a sip can
  cross the last moment before the dock, as it already does on `main`.
- **One scroll reaches one stop at most** (`gestureLimit` in `settle.ts`), because the owner found
  that a hard scroll skipped lines. A wheel is refused through `attachScrollGate`; touch is clamped.
  Tested headless with real touch events, not yet on a real phone.
- **A new object that moves** needs a line in `CONTACTS` and `MOVING_CASTERS` in `scene/Shadows.tsx`.
  The moonlight shadow redraws every other frame; revisit that if a walking foot looks late.
- **For slice 13:** a cat's body is a capsule lying ACROSS it, which is right for a loaf and wrong
  for walking. Morph `catBody{n}` by scale. Back legs exist, solved and hidden, and are not driven.
- **The door is on the BACK wall** at x -1.355 (`builders/door.ts`), not the left one: see the plan.
  It opens away from the room on `doorLeaf`, hinged on the lamp's side. His lane is between the desk's
  left end (x -0.85) and the amp (x -1.8).
- **A camera change has two films to make it in**: `SHOTS` and `PORTRAIT_SHOTS`. Check clearance with
  `setViewportAspect` below 1 as well.
- **The cats leave in `builders/catLeave.ts`**, pure in time like `walk.ts`, starting as he nears the
  lamp (`CATS_STIR_AT_S`). She is still in the hall when the card
  arrives, out of sight.
- **`walk.ts` is pure in time**: give it the seconds of each beat and it writes the whole body. To
  change the walk, change the route's curves, `STEP_S` or the step counts, then re-measure foot slide,
  sole height and clearances over the whole run.
- **The door stays open** behind him; the second cat needs it.
- **Anything that jumps the scroll across the dock gets caught by it.** `DockSwap` ignores the jump
  that ends the ending; a new jump would need the same.
- **Compare speed inside one page, switching the feature on and off.** Separate runs of the same
  code here have differed by 2x.
- **Where each bubble goes** is `PLACEMENTS` in `SpeechBubble.tsx`. Line 11 waits for the ending.
- **Skipping only moves the page**; `DockSwap` does the docking. `src/lib/openingSkip.ts` ends the boot.
- **The dev server can serve stale CSS** after a new `@theme` token. Judge colour on a build.
- **Serve a copy of `out/`, never the folder itself**: a server holding it open fails the build.
- **Real-GPU headless works here**: Chrome with `--headless=new --use-angle=d3d11
  --ignore-gpu-blocklist`, driven by `playwright-core` from outside the repo, gave 25 to 37 fps.
- The website PDF comes from `docs/resume.md` through `npm run resume`.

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

- *(fixed in slice 3)* **The camera stutters because every key has a full stop**, including keys that only steer round
  the figure (`cameraPath.ts`, `sampleCameraPath`). The fix is to the motion, not the route.
- *(replaced in slice 3)* **Snapping is `proximity` at 20 %**, so the page can rest between shots. Lenis's snap also has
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
  Slice 1 replaced all three. Clearing git history is out of scope.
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

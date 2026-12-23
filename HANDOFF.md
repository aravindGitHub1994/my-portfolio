# HANDOFF — `sound-and-switch` (ADR-017 + plan-0014): finished and merged (2026-12-23)

## Start here next session

**State:** plan-0014 is merged and live. Branch `smooth-camera`, which makes the camera moves smooth, was
tried by the owner and merged into `main` on 2026-12-23.

**What it changed, dearest first:** the composer's default 8 samples became FXAA tuned for a dark room
(`postprocessing.tsx`); pieces that never move apart are joined (`mergeFixed.ts`, where a **new moving
part must be added to `MOVES`**); the record's blurred glow became a gradient; sharpness changes wait
until the camera rests, trigger at 8 % late frames instead of 25 %, and can climb back.

**How to measure it:** late frames through the whole film, old and new builds alternated, plugged in and
not straight after a build. On battery this laptop is several times slower and the numbers mean nothing.
Triangles are not the cost here; pixels and the number of meshes are.

**Local files, gitignored, on this machine only:**

- `assets-src/audio/`: the owner's 14 original sound files.
- `assets-src/reference/headphones.png`: the headphone reference. It shows a real person; use it
  for the headphones only and never ship it.
- `assets-src/personal/cat-0*.jpg`: the cats, for the album cover. `cat-07-both` shows both.

`graphify-out/` is untracked and the owner said to leave it alone. Never commit
`docs/Aravind Krishna Kumar Resume.pdf`: it carries their phone number and is gitignored.

## Settled with the owner — do not re-ask

- **3D on every visit.** The slow-device offer stays but lasts one visit. "View in 3D" on the plain
  page. Reduced motion still starts on the plain page.
- **Power button:** about 80 px, round, beige rim, domed centre, outer edge melting into the scene.
  Amber pulse while off, green once pressed. The camera does not move closer.
- **Pointers:** arrow, hand and hourglass, original pixel art, everywhere.
- **Sounds:** recorded keys, click, power switch, drive, steps, door and cat. The tunes, beep,
  error, window sounds, voice blips, hum and fan stay synthesized.
- **Headphones** replace the earbuds, worn all the time, detailed like the reference, no brand mark.
- **Track:** random start, fades in and out with the camera, muffled far away and clear by his head.
- **Record card:** BROKEN PIPELINE, *Nine Lives*. A cartoon of Ivy (a dilute calico Persian, the
  bigger one) and Nimbus (an orange Persian) fighting. No blood. It pops up with the music and
  collapses with it, with pixel notes from the headphones.
- **From plan-0013, still binding:** the bubble script is final, no mouth on the figure, and the
  resume facts are in that plan.

## About the sound files

Lengths and gaps were measured with ffmpeg. **Nobody but the owner has listened to them**, and an
agent cannot.

| File | Use | Licence |
|---|---|---|
| `766639` | Main key press; the only regular key | CC0 |
| `380144`, `841435`, `867745` | Space bars, for variety | CC0 |
| `166691` | Space bar; optional | Attribution 4.0 |
| `45645`, `45646` | Mouse clicks, several per file | Attribution 3.0 |
| `432147` | Power switch (first 0.17 s, the owner confirmed), then the drive from 0.73 s | CC0 |
| `459970` | Footsteps, 27 s of them | CC0 |
| `418215` | Door | CC0 |
| `863213` | Chair pushed back (from 2.15 s; added by the owner in slice 4) | Attribution 4.0 |
| `177615` | Cat, 9 s | CC0 |
| `866038` | **Does not ship** | NonCommercial |
| `metalTrack-289729` | The track, 4 min; ship about 2 | Pixabay Content License |

- The door's Freesound page calls it a lift door with a spoken voice. The owner says it is a normal
  door, mislabelled. Use it, and have them listen for a voice in the trimmed clip.
- The track is https://pixabay.com/music/metal-metallica-289729/ by Metalica_Senthil, labelled AI
  generated. Never show its title on the card; credit it in the sound credits.

## Found in the code

- **The static floor no longer remembers.** "View in 3D" (`ViewIn3D.tsx`) reloads, adding `?view=3d`
  only under reduced motion. Without Lenis there, the boot pan is skipped and the film jumps
  between stops, as `?tier=high` always did under reduced motion.
- **Clips** come from `scripts/build-sounds.mjs` (`npm run sounds`); levels are in `audio.ts`. The
  cat recording has ticks that look like meows in a level meter: the real ones are at 0.2, 2.7, 4.7,
  6.7 and 8.2 s. The door clip stops at 1.75 s, before a murmur that may be the voice.
- **The pause after the press is the browser opening its sound system** (about 450 of 480 ms,
  headless). It cannot move earlier: ADR-017 allows no audio context before the press.
- **A stale stylesheet on the dev server** survives a restart. Any small edit to `globals.css`
  clears it.
- **The record card** is `RecordCard.tsx`: thrown from the ear cup (`headAnchor.earX`), tilted in 3D,
  pulsing with `trackBeat`. It opens only once his head holds still, or the arriving bubble would cut
  it off and it would start twice. The cover is the owner's own, original in gitignored
  `assets-src/cover/nine-lives.png`; the cartoon drawn first is beside it, unused. At 360x640 there is
  room for the card at the first reveal stop only, and it hides at the other two.
- **The track** is `setTrackLevel` in `audio.ts`, fed every frame by `AudioTextures`. It rests while
  silent and its position is worked out from the clock. The record card follows `trackAudible`. The owner's phone plays it; which model was not said. **`?tier=high` switches the watchdog off, so a test with it
  cannot see what the shed ladder does**: that is how the music being shed on the owner's computer was
  missed. Test at least once without it. Neither sound nor the steam is on the ladder any more (ADR-017 §5a).
- **The headphones** are `buildHeadphones.ts`; `combForHeadphones` moves or flattens the curls round
  them. Measured clearance to his arms, mug and shoulders is 99 mm or more in every movement.
- **The pointers** are generated: edit the grids in `scripts/build-cursors.mjs`, `npm run cursors`.
- **Global `::focus-visible` in `globals.css` is unlayered**, so it beats Tailwind's focus utilities.
- **Key sounds follow `typingState.taps`** in `AudioTextures.tsx`, with a 90 ms minimum gap.
- **Footfalls** come from `STEP_S` (0.58) in `walk.ts`; the door from `DOOR_OPEN` there.
- **The reveal camera sits about 0.7 m from his head**, on his left. The bubble picks its own side,
  so the record card must read where the bubble went.
- **The content security policy** in `vercel.json` allows audio from the site itself, not `blob:`.

## Working with the owner

- **They often answer by voice.** Ask one question at a time, in plain text, with a recommendation.
- They are not a programmer. Explain choices in everyday words.
- They look at the power button, headphones and album cover, and listen to the effects and track,
  as plan-0014 marks.

## Learned building the film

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
- **A cat's body is a capsule lying ACROSS it**, which is right for a loaf and wrong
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

## Still open from earlier work, none of it blocking

- The owner has not said they have read `public/resume.pdf` or the two project write-ups.
- Gate A's questions in `docs/qa/13.1-figure-speaks-checklist.md` were never formally answered.
- The film has been checked on the owner's phone, not on a tablet.
- Two stale essay passages ("Dusk, not night" and "Scrolling doesn't scroll"). The words are theirs.
- Whether `NEXT_PUBLIC_SITE_URL` is set in Vercel. Unset, a project card shows `example.com`.

## Standing rules, in precedence order

1. Root `CLAUDE.md` / `AGENTS.md`.
2. **A gate record outranks an ADR on what actually ships.** `docs/qa/6.2-picture-review.md` is
   the authority on the picture set.
3. ADR-017, then ADR-016, 015, 014, 013, 012.
4. Plan-0014. The unattended gate is always lint and build green; there is no test script.

Commit only when asked. The committer identity resolves to the owner's work email; that is
deliberate, so do not raise it.

**This file is a pointer, not a narrative.** Git history holds the older versions. Some documents
cite sections that no longer exist here; do not restore them.

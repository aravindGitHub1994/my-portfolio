# HANDOFF — the new figure and the new cats are on `blender-skills` (2026-12-25)

## Start here next session

**State:** `blender-skills` holds the figure's new body (ADR-019) and the new cats (ADR-020). It is **local only: not
uploaded, not merged, not live.** `main` is still the live site, with the older pieced figure (ADR-018):
https://my-portfolio-zeta-seven-bayr2r9dl8.vercel.app/. `old-figures` (`831d760`) is the site before any
Blender body. Check `git status` and `git log` before trusting this.

**The cats are rebuilt too (ADR-020), and committed.** From a downloaded base mesh, one bending skin each. The owner has
accepted them, Ivy's colours included: her sheet swaps her grey and peach sides against her photographs, and they are
happy with that, so do not re-ask. "How I built this" credits the base mesh, as they asked.

- `npm run cats` makes the studio models (`assets-src/cats-rigged/`) and then the room's; `-- room` does the second alone.
- Sitting poses, tails and where the hair is thick: `SIT` and the constants above `room()` in `room_cats.py`.
- Checked on the dev server: sitting, the swipe, the wash, the walk-out. Lint, types and build pass. **Not checked:** a phone,
  the low tier.

**Next:** their yes to uploading and merging. They said on 2026-12-25 that they will check on their phone after it is on
`main`, and that this is fine.

**Checked on 2026-12-25:** build, lint and types; the built site at four stops; the low tier's typing and
mug; `npm run figure` from nothing. Typing, the blink, the mouse, the mug, the power press and the walk-out
were filmed before the last tidy-up, which only removed unused code. **Not checked:** a real phone.

**The owner has been told, and has not answered:** "How I built this" now says "we were made in Blender" and
"My body started as MPFB, a free, open-source human model."

**Learned with Blender**

- It is a portable copy in the owner's OneDrive, allowed by their IT; point `BLENDER` at `blender.exe`.
- `npm run figure` takes about five minutes and needs MPFB (installed in that Blender) and
  `assets-src/makehuman/`. `npm run figure -- <path>` writes somewhere else, to look before replacing.
- A rebuilt figure is not byte for byte the same: single hairs of the beard and brows land differently. The file
  in `public/models/` is the one the owner approved. Replace it only when the figure changes.
- `idle.ts` overwrites the chest's built scale on the first breath, so anything fitted to the chest must be
  fitted to a scale of 1.
- Only skins cast shadows (`skinShadow`): every strand doing so was what made it stutter.
- `.claude/skills/blender-*` are for this work: `blender-photo-match` is ours, the other three are borrowed.
- `window.__experienceState`, `__armPose` and `__sipNow` do not exist in a production build. Film
  movements on the dev server, and take stills from the build.

**Local files, gitignored, on this machine only:**

- `assets-src/makehuman/`: the free skin, eyes and lashes the figure is built from.
- `assets-src/mpfb-trial/`: the trial scripts, now replaced by `scripts/blender/man_*.py`, and the browser
  scripts that film the room (`sip`, `end`, `sharp`, `prod`). `usip` and `uend` take the address from `URL`.
- `assets-src/audio/`: the owner's original sound files.
- `assets-src/cover/`: the owner's album cover (`nine-lives.png`, the one that ships, through
  `npm run cover`) and the cartoon drawn first, unused.
- `assets-src/reference/headphones.png`: the headphone reference. It shows a real person; never ship it.
- `assets-src/reference/`, the rest: the owner's headshots, `nim.jpg` (Nimbus from the side) and `tattoos/`,
  their arms. `360ref.webp` is the one the face is measured from, in eye distances: its printed numbers
  disagree with each other. Looked at, never shipped.
- `assets-src/share-card/room-frame.png`: the clean frame under the shared-link picture
  (`src/app/opengraph-image.jpg`), which was composed by hand with the name in VT323.
- `assets-src/personal/cat-0*.jpg`: the cats. `cat-07-both` shows both; `cat-02` shows a person's face.

`graphify-out/` is untracked and the owner said to leave it alone. Never commit
`docs/Aravind Krishna Kumar Resume.pdf`: it carries their phone number and is gitignored.

## Settled with the owner — do not re-ask

- **3D on every visit.** The slow-device offer stays but lasts one visit. "View in 3D" on the plain
  page. Reduced motion still starts on the plain page.
- **The power button, pointers, headphones and every sound** are accepted as they are.
- **Mouse clicks:** every press in the desktop makes the recorded click, and its release a softer one. The
  second press of a double click has its own recording. He clicks his own mouse too, and is heard.
  The window glides play only for the keyboard.
- **The figure and cats** (2026-12-23): Nimbus slim-faced and turned to the camera, Ivy as she sits, tails
  that wave in an S, a combed beard, a little of both lips, tattoos on the arms they are on.
- **The figure's new look** (2026-12-24): red curls that roll into open rings, thin lips with the moustache
  over the upper one, a septum ring, a pin on the left nostril half way to the crease and a little above the
  tip, two fingers through the mug's handle, hands on the middle of the keys.
- **The web address** stays as it is for now. The owner will buy a domain later; it then goes in
  `NEXT_PUBLIC_SITE_URL` on Vercel.
- **Music:** heard in the reveal, and again past his right ear on the way from the cats to the desktop.
  The record pops out only the first time; the second time it is the notes alone.
- **Record:** the owner's realistic cover, thrown out of the ear cup, spinning, moving with the beat.
- **Neither sound nor the steam may be dropped on a slow device** (ADR-017 §5a).
- **The contact card** comes 0.4 s into the empty room, a second sooner than first built.
- **From plan-0013, still binding:** the bubble script is final, and the
  resume facts are in that plan.

## Speed: how it got smooth, and how to measure it

Late frames through the whole film fell from 78 % to between 1 and 3 % (1920×1200, Intel integrated
graphics, plugged in). In order of what it bought:

- FXAA tuned for a dark room, in place of the composer's default 8 samples (`postprocessing.tsx`).
- `scene/mergeFixed.ts` joins pieces that never move apart. **A new part that moves, or gets its
  texture later, must be named in its `MOVES`**, or its motion will not show.
- No CSS `filter: blur` on anything that moves: the record's glow was one, and froze the film.
- Sharpness changes wait until the camera has rested 1.5 s (`DynamicResolution.tsx`).

To measure: alternate the old and new builds, plugged in, not straight after a build, and count late
frames while the page scrolls. On battery this laptop is several times slower. For the cost of one
feature, switch it on and off inside one page.

**`?tier=high` switches the watchdog off.** Use it for screenshots and timing, but also run at least once
without it: that is how the music being dropped on the owner's own computer was missed.

## Found in the code

- **"View in 3D"** (`ViewIn3D.tsx`) reloads, adding `?view=3d` only under reduced motion. Without Lenis
  there, the boot pan is skipped and the film jumps between stops.
- **Clips** come from `scripts/build-sounds.mjs` (`npm run sounds`); levels are in `audio.ts`. The
  cat recording has ticks that look like meows in a level meter: the real ones are at 0.2, 2.7, 4.7,
  6.7 and 8.2 s. The door clip stops at 1.75 s, before a murmur that may be a voice. Licences are in
  `public/audio/LICENSES.md`; the NonCommercial original `866038` must not ship.
- **An agent cannot hear.** The owner judges every sound.
- **The pause after the press is the browser opening its sound system** (about 450 of 480 ms,
  headless). It cannot move earlier: ADR-017 allows no audio context before the press.
- **The track** is `setTrackLevel` in `audio.ts`, fed every frame by `AudioTextures`. It rests while
  silent and its position is worked out from the clock. The record and notes follow `trackAudible`.
- **The record** (`RecordCard.tsx`) opens only once his head holds still, or the arriving bubble would
  cut it off and it would start twice. At 360×640 it fits at the first reveal stop only.
- **The headphones** are `buildHeadphones.ts`; `combForHeadphones` moves or flattens the curls round
  them. Nothing of his comes within 99 mm of them in any movement.
- **The pointers** are generated: edit the grids in `scripts/build-cursors.mjs`, `npm run cursors`.
- **Global `::focus-visible` in `globals.css` is unlayered**, so it beats Tailwind's focus utilities.
- **Key sounds follow `typingState.taps`**, footsteps `footfalls` in `walk.ts`: never a timer.
- **The content security policy** in `vercel.json` allows audio from the site itself, not `blob:`.

## Working with the owner

- **They often answer by voice.** Ask one question at a time, in plain text, with a recommendation.
- They are not a programmer. Explain choices in everyday words.
- They judge looks, sounds and feel themselves: send a picture or a short clip, and wait.

## Learned building the film

- **The page settles itself** (`choreography/settle.ts`), not through `lenis/snap`: that picks the
  nearest stop, and never hears a dragged scrollbar or a phone's momentum.
- **Bands around a stop are written in vh** (`vhToProgress`), so changing the runway no longer
  resizes the dock's catch zone.
- **Check a camera position against his moving arms**, not only the seated pose. Still open: a sip can
  cross the last moment before the dock.
- **One scroll reaches one stop at most** (`gestureLimit` in `settle.ts`), because the owner found
  that a hard scroll skipped lines. A wheel is refused through `attachScrollGate`; touch is clamped.
- **A new object that moves** needs a line in `CONTACTS` and `MOVING_CASTERS` in `scene/Shadows.tsx`,
  and in `MOVES`. The shadow redraws every other frame; it costs almost nothing.
- **A cat's body is a capsule lying ACROSS it**, which is right for a loaf and wrong
  for walking. Morph `catBody{n}` by scale. Back legs exist, solved and hidden.
- **The door is on the BACK wall** at x -1.355 (`builders/door.ts`). It opens away from the room on
  `doorLeaf`, hinged on the lamp's side, and stays open behind him; the second cat needs it. His lane
  is between the desk's left end (x -0.85) and the amp (x -1.8).
- **A camera change has two films to make it in**: `SHOTS` and `PORTRAIT_SHOTS`. Check clearance with
  `setViewportAspect` below 1 as well.
- **The cats leave in `builders/catLeave.ts`**, pure in time like `walk.ts`, starting as he nears the
  lamp (`CATS_STIR_AT_S`). Ivy is still in the hall when the card arrives, out of sight.
- **`walk.ts` is pure in time**: give it the seconds of each beat and it writes the whole body. To
  change the walk, change the route's curves, `STEP_S` or the step counts, then re-measure foot slide,
  sole height and clearances over the whole run.
- **Anything that jumps the scroll across the dock gets caught by it.** `DockSwap` ignores the jump
  that ends the ending; a new jump would need the same.
- **Where each bubble goes** is `PLACEMENTS` in `SpeechBubble.tsx`. Line 11 waits for the ending.
- **Skipping only moves the page**; `DockSwap` does the docking. `src/lib/openingSkip.ts` ends the boot.
- **The dev server can serve a stale stylesheet, even after a restart.** Any small edit to
  `globals.css`, then undoing it, clears it. Judge colour on a build.
- **Serve a copy of `out/`, never the folder itself**: a server holding it open fails the build.
- **Real-GPU headless works here**: Chrome with `--headless=new --use-angle=d3d11
  --ignore-gpu-blocklist`, driven by `playwright-core` from outside the repo. Wait for the power button
  to leave before pressing a key: a key during the boot skips to the desktop.
- The website PDF comes from `docs/resume.md` through `npm run resume`.

## Traps that still apply

- **The opening shot is forced, not chosen.** Behind-right and high is what keeps the figure from
  hiding the power button, and the page's button has no depth test, so a hidden switch leaves it
  floating. Measurements: `docs/qa/11.1-opening-and-fit-checklist.md` §0. The ending is held from this
  same angle, so door, lamp, cats and figure must all be visible from it.
- **Changing the runway length changes the dock's catch zone in pixels.** Re-derive `ENGAGE_EPS`
  and `REARM_EPS`, and re-check the momentum guard by hand on real hardware.
- **Any visibility check must include the figure.** `RoomScene` alone is an empty room.
- **Project a position before placing anything** against the left or back-left wall. Plans have
  been wrong about what those shots see three times.
- **`jiti` caches by specifier.** Import a singleton exactly as the module under test does.
- **Lint forbids mutating hook return values.** Write camera values inside `useFrame`.
- **Compare sampled poses to sampled poses**, never to a typed number.
- `materials.ts`'s `dispose()` list is kept by hand. A new material left out of it leaks.

Read `docs/qa/headless-qa-notes.md` before writing any probe. Harnesses are never committed.

## Still open, none of it blocking

- **The album cover:** the owner was asked to check that their image tool allows its pictures on a public
  website, and whether the red liquid from the pipe is fine, having said "no blood" earlier. No answer
  to either; it ships as they gave it.
- The owner has not said they have read `public/resume.pdf` or the two project write-ups.
- Gate A's questions in `docs/qa/13.1-figure-speaks-checklist.md` were never formally answered.
- The film has been checked on the owner's phone (model not said), not on a tablet.
- Two stale essay passages ("Dusk, not night" and "Scrolling doesn't scroll"). The words are theirs.
- Merged branches are still about, locally and on GitHub. Delete them only if the owner asks.

## Standing rules, in precedence order

1. Root `CLAUDE.md` / `AGENTS.md`.
2. **A gate record outranks an ADR on what actually ships.** `docs/qa/6.2-picture-review.md` is
   the authority on the picture set.
3. ADR-020 and ADR-019, then ADR-018, 017, 016, 015, 014, 013, 012.
4. The unattended gate is always lint and build green; there is no test script.

Commit only when asked. The committer identity resolves to the owner's work email; that is
deliberate, so do not raise it.

**This file is a pointer, not a narrative.** Git history holds the older versions. Some documents
cite sections that no longer exist here; do not restore them.

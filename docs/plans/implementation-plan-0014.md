# Implementation plan 0014 — Real sounds, headphones and always 3D (`sound-and-switch`)

Implements [ADR-017](../decisions/ADR-017-recorded-sounds-headphones-and-always-3d.md).

**Status:** approved by the owner on 2026-12-23. Slices 0 to 7 are built and accepted; slice 8 waits for the owner to try it on a laptop and a phone. The originals are already in
`assets-src/audio/`.
**Branch:** `sound-and-switch`, cut from `main` at `cef51c2`.

Every slice ends with `npm run lint` and `npm run build` green. **HITL** means the owner looks or
listens before it counts as done. Read `docs/qa/headless-qa-notes.md` before writing a probe.

## Slice 0 — Rules catch up · AFK
- [x] ADR-017 Accepted.
- [x] Notes at the head of ADR-012 and ADR-014.
- [x] `CLAUDE.md`, `AGENTS.md`, `docs/design-system.md` no longer say that no sample files ship.

## Slice 1 — 3D on every visit · AFK
`gpuTier.ts`, `layout.tsx`, `FidelityPrompt.tsx`, `WorkstationExperience.tsx`, the static floor.
- [x] With `w98-fidelity-floor` already set, the 3D loads.
- [x] Accepting the offer shows the floor now, and a reload returns to 3D.
- [x] "View in 3D" works after the offer and under reduced motion; hidden without WebGL.
- [x] The loading screen never covers a visitor who is getting the floor.

## Slice 2 — Pointers · AFK
`Cursor.tsx`, `globals.css`, and the parking code in `ReadTheBuild.tsx`, which becomes unnecessary.
- [x] Arrow, hand and hourglass on the floor, in the scene, in the docked desktop and in dialogs.
- [x] The resize corner and text fields keep a suitable pointer. "Reveal" still shows.

## Slice 3 — Power button · HITL
`PowerOn.tsx`, `globals.css`, `builders/tower.ts`, `TowerPower.tsx`.
- [x] Amber pulse, sinks, turns green. Edge melts into the scene.
- [x] Clear of the name, bubbles and links at 1920×1080, 1440×900, 768×1024, 390×844, 360×640.
- [x] Keyboard focus is visible; Enter and Space work. The fingertip still lands on the mesh.
- [x] Owner has seen a screenshot.

## Slice 4 — Recorded effects · HITL
Originals are in `assets-src/audio/`. A build script with an explicit
list makes the clips. `audio.ts` gains a clip player.
- [x] Keys: `766639` leads, others mixed in, small pitch and level changes.
- [x] Power switch and drive cut from `432147`; clicks from `45645`; door from `418215`.
- [x] Steps from `459970` land with his feet; the cat (`177615`) is heard as they leave.
- [x] `866038` does not ship. `LICENSES.md` has a row per file. Credits are reachable on the site.
- [x] No audio request before the power press. Blocking the files leaves the synthesized sounds.
- [x] Owner has listened, including to the door clip: its page mentions a voice.

## Slice 5 — Headphones · HITL
`buildHead.ts`, `Figure.tsx`, clearance against `buildHair.ts`.
- [x] Matches the features of `assets-src/reference/headphones.png`, no brand mark. Hoops visible.
- [x] No clipping at rest, turning, nodding, sipping or walking out.
- [x] Owner has seen a screenshot from the reveal.

## Slice 6 — The metal track · HITL
Replaces `tickEarbudMusic`. Streams, so a long track is not held decoded in memory.
- [x] Muffled, clear, muffled, gone, both scrolling forward and back.
- [x] Random start that avoids silence; moves on while silent; loops without a click.
- [x] Mute, the dock and the ending all silence it. Blips stay audible.

## Slice 7 — Record card and notes · HITL
Needs 5 and 6.
- [x] Owner has approved the cover before it is wired in.
- [x] Pops up and collapses with the sound. Hidden when muted or shed.
- [x] Never overlaps the bubble or Skip button at the slice 3 sizes; hides if there is no room.

## Slice 8 — Whole-film check · HITL
- [x] Full run, frame rate compared inside one page with the additions on and off.
- [ ] Owner has tried it on a laptop and a phone, then gives the word to merge.

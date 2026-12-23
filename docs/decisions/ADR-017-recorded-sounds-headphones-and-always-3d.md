# ADR-017: Recorded sounds, headphones with a record on, and 3D on every visit

## Status
Accepted. The owner approved this and plan-0014 on 2026-12-23. The decisions in it were made with
them one at a time the same day.

**Amends:**

- **ADR-014 §5, the shed ladder**: the two sound rungs and the steam come off it, leaving six (§5a).
- **ADR-012 §7 and §10, and `public/audio/LICENSES.md`**: some sounds become recordings.
- **ADR-012 §8/§9 and ADR-010 §2**: an accepted static-floor offer is no longer remembered.
- **ADR-012 §2**: the figure's earbuds become over-ear headphones.
- **ADR-014 §9**: the power ring becomes a drawn button.

**Unchanged:** zero Microsoft IP, one store / two renderers, the brightness contract (gate 2.3),
what the scene may sample (ADR-015), no audio context before the power
press, and no camera move toward the power button (ADR-014 §1).

## Date
2026-12-23

## Context

1. **A visitor can be stuck on the static floor.** Accepting the slow-device offer writes
   `w98-fidelity-floor` to `localStorage`. Nothing clears it, and the page has no way back. The
   owner saw the floor in normal Chrome and the 3D in incognito, which fits this. It has not been
   confirmed on their machine.
2. **The visible power button is a flat ring.** The 3D one is 3 cm wide and seen from across the
   room, so it is a few pixels.
3. **The pointer is a trailing blue dot and ring**, which belongs to the retired Lens design.
4. **The synthesized key clack does not sound like a keyboard**, and the reveal's music is a
   sparse muffled figure. The ending has no footsteps, door or cat sounds.
5. **The earbuds are too small** to read as the source of anything.

## Decision

### 1. Every visit starts in 3D
The offer to switch to the plain page stays, but lasts for that visit only. The old stored key is
no longer read, which also frees anyone already stuck. The static floor gains a "View in 3D"
button. Reduced motion still gets the floor first, and may use the button. Without WebGL the floor
is all there is, and the button is not shown.

`detectTier` and the inline script in `layout.tsx` change together, since one mirrors the other.

### 2. A power button that looks like one
The DOM button becomes a chunky, round, beige button of about 80 px, with a domed centre and a
power symbol. Its outer edge has no hard outline: it melts into the room through shadow and
spilled light. It glows amber and pulses while the machine is off, turns green when pressed, and
visibly sinks. The mesh `towerPower` becomes round with a matching light. The DOM button still
owns the gesture, for the reason ADR-013 §3 gives.

### 3. Three original pixel pointers, everywhere
Arrow, hand and hourglass, as native CSS cursors on both the experience and the floor. Native
means no trailing, and it works above dialogs. The "Reveal" label stays. No Microsoft cursor is
traced.

### 4. Recordings where realism matters, synthesis where character does
**Recorded:** key presses, mouse click, power switch, hard drive, chair, footsteps, door, cat, and the
metal track. **Still synthesized:** startup, shutdown, BIOS beep, error, window open and close,
voice blips, hum and fan. *(2026-12-23, the owner: every mouse press in the desktop makes the
recorded click, and the window sounds play only when a window is opened or closed by keyboard. Later
that day: the lamp's switch became a recording, the second press of a double click got one of its own, and
the figure clicks the mouse he holds, heard when his finger moves, `typingState.clicks`.)*

- Clips are trimmed copies in `public/audio/`, built from an explicit list. Originals live in
  gitignored `assets-src/audio/`.
- Every shipped file has a row in `LICENSES.md`. Creative Commons 0, Attribution, and the Pixabay
  licence are accepted. NonCommercial is not, so `866038` (computer booting) does not ship.
- Sounds stay tied to events: a key sounds when a finger lands, a step when a foot does.
- Nothing downloads before the power press. A clip that fails to load falls back to the
  synthesized sound where one exists.

### 5. He wears headphones, and they are playing something
White padded band, silver rounded-square cups, dark cushions, and a clear oval cover over visible
parts. Inspired by the owner's reference photo, with no brand mark. The hoop earrings stay visible.

The track is faint and muffled as the camera approaches, clear beside his head, then muffled and
gone. It starts at a random point, and its position keeps moving while silent, so he never seems
to have stopped listening. The level stays comfortable.

*(2026-12-23, the owner: heard once more past his right ear, on the way from the cats to the desktop,
with the notes and without the record.)*

Beside his head, opposite the bubble, a **record card** pops up with the music and collapses with
it: BROKEN PIPELINE, *Nine Lives*, with a cartoon of Ivy (a dilute calico Persian) and Nimbus (an
orange Persian) fighting. Pixel notes drift from the headphones. Both follow what is actually
audible: muted, neither shows.

The card and notes are DOM placed from `headAnchor`, as the bubble is. ADR-015 is not touched.

*(2026-12-23: the owner chose a realistic cover of their own, made with an image generator from
photographs of the cats, over the drawn cartoon. It ships as one file, `public/record/nine-lives.webp`,
which the page shows and the 3D scene never samples. The same day the owner found the flat card too
static: it is now a sleeve with a spinning disc, thrown out of the ear cup and moving with the beat.)*

### 5a. A slow device keeps its sound
*(Added 2026-12-23.)* The music was the first thing the shed ladder dropped, silently and for the rest
of the visit, and the typing sounds were third. On the owner's own computer the record appeared and
vanished two seconds later. Muting everything made no measurable difference to frame time, because the
browser mixes sound off the frame loop, so both rungs are gone.

The mug's steam followed the same day, amending ADR-013 §7: the owner saw it missing on one visit and
back after a refresh. It is one draw of 56 points, and frame time was no better without it.

### 6. The track's real title is not shown
It is an AI-generated track whose title and artist name echo a real band's trademark. The site
shows the invented band and credits the real source in the sound credits. An excerpt of about two
minutes ships, because the licence forbids handing out the track on its own.

## Alternatives Considered

- **Remove the slow-device offer.** Rejected: a visitor with a choppy scene would have no way out.
- **Move the camera close to the 3D button.** Rejected: ADR-014 §1 undid exactly that.
- **Improve the synthesized clack.** Rejected by the owner, who wants real recordings.
- **Keep the earbuds.** Rejected: the notes would seem to come from his ear.
- **Keep the music muffled throughout.** Rejected: metal loses its punch.

## Consequences

- The site ships audio files for the first time, so sourcing becomes something to maintain.
- A slow device is asked again on each visit. That is the price of never being stuck.
- The headband has to pass through instanced curls, and the head turns, nods and leaves the room.
  Clearances are checked in all of those.
- Autoplay rules, seeking and volume differ on iPhones. The track needs a check on a real phone.
- The track's originality cannot be proved. If anyone objects, it is one file to replace.
- How the sounds feel is the owner's call. No script can judge it.

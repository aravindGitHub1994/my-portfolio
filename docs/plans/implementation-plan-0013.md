# Implementation plan 0013 — The figure speaks and the room empties (`figure-speaks`)

Implements [ADR-016](../decisions/ADR-016-the-figure-speaks-and-the-room-empties.md) and
brings the site's content in line with the owner's new resume.

**Status:** approved by the owner on 2026-12-22. In progress. Slices 0 to 8 and 10 to 14 are
built, and slice 15's own checks are done; what is left is the owner's word to merge. They will
look at it on a real phone once it is live, by their own choice. The owner passed the walk ("rest is fine", with the card a second sooner). Ivy looks back just
short of the door, not in it: the desk hides the doorway's foot from the held shot.
The owner tried slice 3's scroll and passed it ("scrolling feels good"), then found that a hard
scroll skipped lines, so one scroll now reaches one stop at most. Slices 1 and 2 still wait
for the owner to read the PDF and the two write-ups.

**Branch:** `figure-speaks`, cut from `main` at `85cf93b`. One release: nothing
merges until slice 15 passes.

## Slice shape

Every slice is a **tracer bullet**: a thin cut through every layer it touches, demoable alone.

- **AFK** — self-contained. The gate is always **lint + build green** (`npm run lint`,
  `npm run build`). There is no test script in this repo.
- **HITL** — needs the owner's eyes or a decision. Work stops there on the affected track.

**Use the harnesses that exist:** `?scene=full|room|character|shell`, `?tier=high|low|static`,
and in dev `window.__experienceState`, `window.__fidelity`, `window.__armPose`,
`window.__sipNow(holdS)`. **Read `docs/qa/headless-qa-notes.md` before writing any probe.**

**Gate viewports:** 1920×1080, 1440×900, 1024×1366, 1366×1024, 1024×768, 768×1024, 390×844,
360×640.

---

## What the owner asked for, mapped to slices

| Ask | Slice |
|---|---|
| Content updated from the new resume | 1, 2 |
| Better camera movement | 3 |
| Comic bubbles in which the figure introduces himself | 4, 5 |
| Better 3D scene: dusk to night, stronger power-on, shadows | 6, 7 |
| Cats that play and do not stare | 8 |
| Full shut-down ending | 10, 11, 12, 13 |
| Phones get their own shots | 14 |

## Dependency graph

```
0 docs + glossary
│
├─► 1 resume content ──► 2 two project write-ups ───────────────────────┐
│                                                                       │
├─► 3 camera + stops (HITL) ─┬─► 5 full script + skip ─┐                │
├─► 4 first bubble ──────────┘                         │                │
├─► 6 dusk to night ───────────────────────────────────┼─► 9 GATE A ─┐  │
├─► 7 shadows ─────────────────────────────────────────┤    (HITL)   │  │
├─► 8 jointed cats + toy (also needs 3) ───────────────┘             │  │
│                                                                    ▼  ▼
└─► 11 leg joints ──► 12 he walks out (HITL) ──► 13 cats follow ──► 14 ──► 15 GATE B
                      ▲                                           phones  release (HITL)
        9 ──► 10 the ending, nobody walking yet
```

Slices 1 and 2 are content and can run beside anything. Slice 11 can start early: it changes
nothing visible.

---

## The script

Content of `src/lib/introScript.ts`. Settled with the owner; do not reword without asking.

| # | When | Line |
|---|---|---|
| 1 | Opening wide, on a timer | Oh. Hey. Didn't hear you come in. |
| 2 | Opening wide, after 1 | This machine's been off since 1998. Press power? |
| 3 | During the boot | Turning it off and on again? I did that professionally for four years. |
| 4 | Reveal, stop 1 | Hi, I'm Aravind. Data Manager, Bengaluru. |
| 5 | Reveal, stop 2 | When the marketing numbers look wrong, I'm the one who finds out why. |
| 6 | Reveal, stop 3 | Five-plus years of GA4 and Tag Manager. I plan the tags, build them, keep them honest. |
| 7 | Details: keyboard | I also build things with AI. It does the typing, I do the worrying. |
| 8 | Details: mug | If I do something twice by hand, the third time it's a script. |
| 9 | Details: cat | I lead a team of analysts. The cats lead me. |
| 10 | Over the shoulder | Enough talking. The work's in here. |
| 11 | The ending | Right. Logging off. You know where to find me. |

---

## Slice 0 — Docs and glossary · AFK

### What to build
Make the written rules match ADR-016 before any code relies on them.

### Acceptance criteria
- [ ] ADR-016's status is Accepted, after the owner has read it.
- [ ] Amendment notes added at the head of ADR-012 and ADR-013, in their existing style.
- [ ] `CONTEXT.md` created at the root, defining: chapter, stop, line, bubble, ending, dock, static floor.
- [ ] `CLAUDE.md`, `AGENTS.md` and `docs/design-system.md` describe the new chapters, stops and ending.
- [ ] `docs/Aravind Krishna Kumar Resume.pdf` is in `.gitignore`. It carries the owner's phone number.

### Blocked by
Owner's approval of ADR-016 and this breakdown.

---

## Slice 1 — The resume, everywhere it appears · AFK, owner checks the PDF

### What to build
The new resume's facts in every place the site shows them, and a website version of the PDF.

- `src/lib/resume.ts`: Stagwell Media; "Data Manager, Analytics"; dates for every job through the
  existing `period` field; new bullets; Power Automate, Power BI and agent simulations as skills.
- `src/lib/stats.ts`: 200+ consultants, 200+ websites "across my career", 600+ client accounts,
  44 Merchant Center accounts. Correct the source comments, which already disagree with the
  values. **`bootScript.ts` reads this list by position, so keep the order.**
- A new PDF for `public/resume.pdf` and `docs/resume.pdf`, and an updated `docs/resume.md`.

### Acceptance criteria
- [ ] No phone number in `src/`, `public/`, `docs/resume.md`, `docs/resume.pdf` or `out/`.
- [ ] The old employer name appears nowhere on the site, including `CareerTree.tsx`'s comment.
- [ ] Dates show in the static floor's timeline, `CareerTree` and `resume.doc` (`WordPad.tsx`).
- [ ] The boot screen shows the new figures and no line overflows.
- [ ] The PDF's text can be selected, its links work, and its title matches the site.
- [ ] Owner has read the PDF.

### Blocked by
Slice 0.

---

## Slice 2 — Two project write-ups · AFK, owner checks wording

### What to build
Rewrite `gmc` and `personas` in `src/lib/projects.ts`. **Keep both slugs**: `lazyApps.ts` and the
diagram filenames key on them.

**`gmc`** becomes the daily governance report, written from the resume.
- *Picture* (`public/screens/gmc.png`): Python calls the Merchant API, processes the data, writes
  the Excel report, then Power Automate and Outlook send it to stakeholders. Authored as HTML in
  `docs/projects/recreations/`, as today.
- *Diagram* (`public/diagrams/gmc.svg`): how the report decides what comes first, from approval
  rates, the disapproval spike radar and product impressions.
- Describe only the current report. Do not write about earlier versions or why they changed.

**`personas`** becomes "Synthetic Campaign A/B Testing", a personal project, still in progress.
- Say what works: profiling, screening, simulated visits from ad to convert-or-drop, and a
  significance test of control against challenger. Say that no evals have been run.
- Include the one experiment: a fictional electronics shop with tax shown on product pages
  against tax added at checkout. Personas preferred it up front, as expected. Present it as a
  sanity check, not as evidence that the method is accurate.
- Redraw `public/diagrams/personas.svg`, which shows the earlier idea.

### Acceptance criteria
- [ ] Both windows open in the docked desktop and both sections render on the static floor.
- [ ] Pictures use invented data and original icons. No Microsoft or Google logos.
- [ ] No sample sizes, percentages or results the owner has not supplied.
- [ ] `personas` keeps `status: "in-progress"` and its unfinished-copy dialog.
- [ ] Diagrams follow `docs/diagram-authoring.md` and play their draw-on once.
- [ ] The stat label "one live dashboard" is replaced.

### Blocked by
Slice 1.

---

## Slice 3 — A camera that flows, and stops that hold · HITL

### What to build
The six chapters of ADR-016 §2 in landscape, with smooth motion and a page that always settles
on a stop.

- `src/lib/chapters.ts`: a `STOPS` list. `REST_POINTS` and `DOCK_REST_INDEX` stay exported and
  are derived from it.
- `choreography/cameraPath.ts`: new positions, and motion that eases only at stops.
- `choreography/Choreography.tsx`: Lenis's `mandatory` snap type is the first candidate. The dock
  stays out of the snap list and keeps its own landing. Arrow keys step stop to stop.
- Recheck every reader of the chapter data: `CrtScreen`, `DockSwap`, `SignOff`, `Lighting`,
  `ScrollHint`, `AudioTextures`, `PowerOn`.

### Acceptance criteria
- [ ] Sampled densely, speed reaches zero at stops and nowhere else.
- [ ] Sampling the same progress forwards and backwards gives the same pose.
- [ ] The path clears the figure, chair, desk and monitor, and nothing crosses the near plane.
- [ ] The power button is the first thing hit by a ray from the opening position.
- [ ] After any scroll, flick or key press, the page rests on a stop.
- [ ] In the over-the-shoulder shot his head is in the left third and hair does not cover the screen.
- [ ] The dock still catches fast flicks both ways and still releases. `ENGAGE_EPS` and
      `REARM_EPS` are re-derived for the longer runway.
- [ ] Owner tries the scroll on real hardware. Firm snapping can feel like losing control.

### Blocked by
Slice 0.

---

## Slice 4 — One bubble, all the way through · AFK

### What to build
Line 4 only, at the reveal, complete in every layer. This proves the approach before ten more
lines depend on it.

- The font in `public/fonts/`, with its licence in `LICENSES.md`.
- `src/lib/introScript.ts` holding the whole script.
- `choreography/HeadAnchor.tsx`, modelled on `PowerButtonAnchor.tsx`.
- `SpeechBubble.tsx`: white, thick black outline, tail to the beard; pop, fast typing, nod.
- A soft synthesized blip in `src/lib/audio.ts`.

### Acceptance criteria
- [ ] The bubble follows his head, stays fully on screen and never covers his face.
- [ ] It flips sides near an edge.
- [ ] Text is at least 16 px and does not reflow while typing.
- [ ] A screen reader announces the full line once, not letter by letter.
- [ ] No React state changes per frame.
- [ ] `idle.ts` is still the only writer of head rotation, and the nod adds to the sway and sip.
- [ ] With reduced motion under `?tier=high`, it appears without pop or typing.
- [ ] Silent when muted.

### Blocked by
Slice 0. Built against today's face shot if slice 3 has not landed.

---

## Slice 5 — The whole script, and a real skip · AFK

### What to build
Lines 1 to 10 at their stops, and Skip intro.

- Lines 1 and 2 play on a timer and replace the two captions in `PowerOn.tsx`. The name, role,
  ring, resume link and essay link stay.
- Line 3 plays during the boot. His head is out of frame, so the tail points at a screen edge.
- Lines 7 to 9 use the same off-screen tail.
- Skip intro goes to the docked desktop from anywhere before the dock.

### Acceptance criteria
- [ ] One bubble at a time. Scrolling back shows the earlier line again.
- [ ] A visitor who presses power before line 2 loses nothing they need.
- [ ] Line 3 never overlaps the boot text or the splash.
- [ ] Line 9 never covers the cat. Line 10 never covers the monitor.
- [ ] Skip works from the opening, mid-boot and every stop, by mouse, touch and keyboard, and
      lands docked with scroll correctly suspended.
- [ ] Tab, modifiers and F-keys never skip. After the boot, scroll keys step rather than skip.
- [ ] The skip still unlocks audio inside the visitor's own click or key press.
- [ ] On touch, one clear way to skip is shown, and taps on links do not trigger it.

### Blocked by
Slices 3 and 4.

---

## Slice 6 — Dusk to night · AFK

### What to build
A night sky blended over the dusk window, moonlight into the room, and a darker room before
power-on. In `builders/materials.ts`, `scene/Lighting.tsx` and `scene/Atmosphere.tsx`.

### Acceptance criteria
- [ ] Dusk at the opening, night by the closing wide, and exact when scrolled back.
- [ ] The change from lamp to teal at power-on is measured and is clearly larger than on `main`.
- [ ] The 0.7 luminance cap and `CAST_MAX` 2.6 are unchanged.
- [ ] His face still reads at the reveal, with no added face light.
- [ ] New materials and textures are in `materials.ts`'s hand-kept `dispose()` list.

### Blocked by
Slice 0. Its timing is retuned if slice 3 lands later.

---

## Slice 7 — Shadows · AFK

### What to build
Soft contact shadows under the figure, chair, desk, cats and cat tree on every 3D tier, and one
real moonlight shadow on the high tier.

### Acceptance criteria
- [ ] Nothing floats in the opening wide or the closing wide.
- [ ] Contact shadows can follow a moving object, which slices 12 and 13 need.
- [ ] The low tier has no shadow-map pass.
- [ ] Draw calls, triangles and texture memory recorded before and after from `PerfCounter`.
- [ ] The shed ladder still has nine rungs.

### Blocked by
Slice 0.

---

## Slice 8 — Cats with legs, and a toy · AFK

### What to build
Rebuild both cats with joints and four legs, resting in today's pose, and hang a feather on a
string from the window latch. Ivy, on the perch, bats at it.

### Acceptance criteria
- [ ] At rest, both silhouettes match today's from the wide shots.
- [ ] Swipes come 4 to 8 seconds apart, varied, with one timed to the cat's stop.
- [ ] The feather moves when hit and settles.
- [ ] Head turns are eased and led by a blink or ear twitch. Breathing never stops.
- [ ] Neither cat holds its gaze on the camera.
- [ ] Tail and ear behaviour from `catIdle.ts` is unchanged at rest.
- [ ] No paw passes through the platform, sill or glass.

### Blocked by
Slice 3, for the cat's stop. The rig itself can start earlier.

---

## Slice 9 — GATE A: the film up to the desktop · HITL

### What to build
Nothing. The owner rides the whole intro on a production build, on their own hardware, against a
checklist at `docs/qa/13.1-figure-speaks-checklist.md`.

### Acceptance criteria
- [ ] Scroll feel, camera moves and shot framing.
- [ ] Bubble look, font, timing, and whether ten lines feel like too many.
- [ ] Power-on contrast, night sky, shadows, cats.
- [ ] Frame rate at `?tier=high`.

### Blocked by
Slices 3 to 8.

---

## Slice 10 — The ending, with nobody walking yet · AFK

### What to build
The full ending from trigger to restart, while he stays seated. This settles the risky plumbing
before the risky animation.

- `src/lib/ending.ts`, pure: `idle → screenDies → cameraReturns → stands → walks → lampOff →
  catOne → catTwo → empty → card`. Unfinished beats pass straight through for now.
- A door on the back wall, between the corner lamp and the desk. *(Planned for the left wall, but
  what the opening wide sees of that wall is full. Here it is in full view, has a clear lane, and
  the lamp is beside it. The portrait moved 17 cm to make room.)*
- Shut Down in the Start menu, and a Shut down button on the closing wide.
- The contact card and a Power on button, reusing `SignOff.tsx`'s links.

### Acceptance criteria
- [ ] Both triggers work, including from a docked desktop with windows open.
- [ ] `docked` is released by the visitor's action, never by a timer.
- [ ] The camera does not move once it has returned to the wide.
- [ ] A click or key at any beat goes to the contact card.
- [ ] Contact links are reachable on the closing wide without playing the ending.
- [ ] Power on restores the first frame: scroll, machine, lamp, sky, windows, bubbles, audio.
      Tested three times in a row.
- [ ] A hidden or slow tab cannot leave the visitor stuck.
- [ ] The static floor and `?scene=shell` still show the old shutdown screen.
- [ ] Plan-0012 slice 6's shutdown lift is removed from `Lighting.tsx`.

### Blocked by
Slice 9.

---

## Slice 11 — Joints in the legs · AFK

### What to build
Hips, knees and ankles as pivots in `buildBody.ts`, with no visible change at all.

### Acceptance criteria
- [ ] Every vertex matches `main` at rest, at both detail levels, using the vertex comparison in
      `headless-qa-notes.md`.
- [ ] Triangle count is unchanged.
- [ ] Rotating each pivot moves only what hangs from it.
- [ ] Typing, the power press and the mug sip are unaffected.

### Blocked by
Slice 0.

---

## Slice 12 — He gets up and leaves · HITL

### What to build
`character/walk.ts`: the chair rolls back, he stands, stretches, says line 11, walks to the door,
switches off the lamp on the way and exits. The door, lamp switch and chair are published through
`propHandles.ts`.

### Acceptance criteria
- [ ] A planted foot moves less than 5 mm. Feet never sink into the floor.
- [ ] Body and arms clear the desk, chair, lamp, guitars, amp and door frame.
- [ ] Knees and elbows never bend backwards, and no gap opens at the waist or hips.
- [ ] Arms move only through their four pivots. `RoomScene` imports nothing from `character/`.
- [ ] He finishes or abandons a sip cleanly before standing, and the mug is back on the desk.
- [ ] The lamp goes dark when his hand is at the switch.
- [ ] Line 11 follows his standing head and stays on screen.
- [ ] Owner watches it on real hardware. If it looks wrong, it is fixed here, not at release.

### Blocked by
Slices 7, 10 and 11.

---

## Slice 13 — The cats follow · AFK, judged at Gate B

### What to build
The first cat hops down and trots out about a second behind him. The second stops in the doorway,
glances back, and leaves. Then the empty, moonlit room.

### Acceptance criteria
- [ ] Hops land on a platform or the floor, never through one.
- [ ] Paws do not slide, and the cats clear each other, him and the furniture.
- [ ] The glance back is brief and eased.
- [ ] The empty room holds for a beat before the contact card.
- [ ] After a restart both cats are back in their places.

### Blocked by
Slices 8 and 12.

---

## Slice 14 — The same film, framed for phones · AFK, judged at Gate B

### What to build
A portrait set of camera positions for every stop and for the ending. He sits in the lower half,
with the bubble above his head.

### Acceptance criteria
- [ ] Every stop composed and captured at all portrait gate viewports.
- [ ] Slice 3's clearance and line-of-sight checks pass for the portrait path too.
- [ ] Rotating a tablet mid-journey keeps the visitor at the same stop with the same line.
- [ ] No bubble covers his face, and no line needs more than four rows at 360 px.
- [ ] The door, him and both cats can be seen in the portrait ending.
- [ ] Landscape positions are unchanged.

### Blocked by
Slices 9 and 13.

---

## Slice 15 — GATE B: release · HITL

### What to build
The final check on a production build, and the documents brought up to date.

### Acceptance criteria
- [ ] Owner walks the whole film and the ending on a computer and on a real phone.
- [ ] Frame rate is acceptable at `?tier=high` and `?tier=low`.
- [ ] Keyboard-only and muted runs reach the desktop and the contact links.
- [ ] `?tier=static` shows the updated content.
- [ ] Lazy app chunks are still split out of the first load.
- [ ] `README.md` and the How I built this essay still tell the truth. The essay is the owner's
      writing, so changes to it are proposed, not made.
- [ ] The portfolio project's own screenshot is retaken if the shot it shows has changed.
- [ ] A final search finds no phone number and no client names or figures.
- [ ] Owner approves the merge to `main`.

### Blocked by
Everything above.

---

## Risks

1. **The walk (12).** Hand-built walking can look stiff or comic. Slice 10 means everything around
   it already works, and the owner sees it before the cats are built on top. Dropping the walk is
   the owner's decision alone.
2. **Firm snapping (3).** The most likely thing to annoy a visitor. It is judged early, in slice 3.
3. **Restarting the film (10).** Nothing in this site has ever had to return to its first frame.
4. **Long branch.** Slices 1 and 2 are independent, so content could ship early if the owner
   changes their mind about one release.

**Not in scope:** removing the phone number from git history, and `graphify-out/`.

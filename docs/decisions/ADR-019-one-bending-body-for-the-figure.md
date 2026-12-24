# ADR-019: One bending body for the figure

## Status
Proposed. Built on the branch `blender-skills`; the owner approved the look at each step, and the phone
check is still to come.

**Amends:**

- **ADR-018 §2, §3, §4, §4a**, for the figure only: how his body is made, how it bends, and what his file
  holds. The cats are unchanged.
- **ADR-013 §1**, the arm rig: each arm gains a wrist, and the elbow and wrist move a little.
- **ADR-013 §6 and ADR-018 §4a**, the mug: he holds it by the handle.

**Unchanged:** props are never re-parented, what the scene may sample (ADR-015), colours on the vertices
with no picture files, the code-built figure as the low tier and the fallback, and ADR-018 §6's limits.

## Date
2026-12-25

## Context

1. ADR-018's figure was some thirty separate pieces, one hung from each joint. They showed a step wherever
   two met, and popped apart when an elbow or finger turned far.
2. His hand could not hold the mug: it had no wrist, and each finger was one stiff piece.
3. The owner judged that the face did not look enough like them, and suggested starting from MPFB, a free
   human model for Blender.

## Decision

### 1. The body starts from MPFB
`man_shape.py` takes MPFB's man and solves his face to proportions measured off the owner's reference, in
units of the distance between the eyes. `man_head.py` adds the skin, brows, beard, scar and piercings.
`man_clothes.py` keeps ADR-018's shirt, jeans, trainers and watch.

MPFB's program is GPL-3.0 and is used as a tool: none of it ships. What it makes, and the MakeHuman skin,
eyes and lashes used here, are CC0.

### 2. One skin over the joints the code already moves
The head is one skin and each arm another, down to the fingertips. three.js's `SkinnedMesh` bends them, and
its "bones" are the site's own joints, so typing, the mouse, the walk and the ending drive him as before.
Joints only this skin has are listed in its file (`joints`): three to each finger and thumb, and three along
each forearm, which share out the hand's roll as a real forearm does. `figureModel.ts` makes them, and is
the only thing that turns them. A blink is a second shape for the lids (`shut`), not a turning lid.

### 3. A wrist in each arm
`wristPivot{R,L}` sits between forearm and hand. `armPose.ts` still moves the arms by **rotation only**:
shoulders, elbows and wrists, solved once, with no pivot moved. `ARM_JOINTS` in `buildBody.ts` and `JOINTS_`
in `man_room.py` **are the same numbers and must match.** So are the mug's handle in `builders/mug.ts` and
`man_grip.py`.

### 4. The hold on the mug is solved when the model is built
`man_grip.py` searches for a hold with two fingers through the handle and nothing passing through the mug, and stores it
as one turn for each finger joint (`grip`). In the room the fingers only ease between typing and holding.

### 5. Hair is grown in the browser
The file holds the middle line of each curl and beard lock, and `growLocks` grows the strands beside it.
Brows, stubble and short sides are one stored hair for each small tuft. Points are stored as steps from the
one before, which packs smaller. The whole figure is 653 KB, against a limit of 750 KB.

### 6. The low tier is left as it was
It keeps the code-built figure and never downloads this one.

## Alternatives Considered

- **Smooth the old pieces' joins.** Tried first. The step went, but a joint still opened when it turned far.
- **MPFB's own skeleton.** Rejected: every movement in the room is written for the site's joints.
- **A GLB file.** Rejected for ADR-018 §4's reasons.

## Consequences

- `npm run figure` needs the MPFB extension in Blender and MakeHuman's asset pack, and takes about five
  minutes. Building and publishing the site needs neither.
- On the owner's laptop it ran as smoothly as the live site, about 60 frames a second. The view over his
  shoulder was drawn a little less sharp in one of the runs.
- The likeness is still the owner's call.

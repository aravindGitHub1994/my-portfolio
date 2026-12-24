# ADR-018: Blender models for the cats and the figure

## Status
Accepted. The owner approved it on 2026-12-23, and asked for the figure as well as the cats.

**Amends:**

- **ADR-012 §3**, "No GLB imports": named models may be made in Blender. The rest of the room stays
  built in code.
- **ADR-012, Constraints**, "Blender is not installed and will not be": it is now, as a portable copy
  on the owner's laptop, with their IT's approval.
- **ADR-012 §2 and ADR-013 §8**, the shapes of the figure and the cats. The figure gains eyes and lips, and
  Nimbus is turned toward his own shot.

**Unchanged:** what the scene may sample (ADR-015), the arm rig (ADR-013 §1), the brightness contract
(gate 2.3), and how the cats move and leave (ADR-016 §5 and §6), but for the tails (§2).

> **AMENDED IN PART by [ADR-019](ADR-019-one-bending-body-for-the-figure.md)
> (2026-12-25, branch `blender-skills`), for the figure only.** The content below is not rewritten:
>
> - **§2, §4a:** his body is one skin that bends, made from MPFB, not a piece on each joint. The blink is a
>   second shape for the lids, and the mug is held by its handle.
> - **§3:** `man_*.py` replace `build_owner.py`.
> - **§4:** his curls and beard are grown from one line a lock.

> **AMENDED by [ADR-020](ADR-020-the-cats-from-a-base-mesh.md) (2026-12-25), for the cats:** they start from a
> downloaded base mesh, and each is one skin with a sitting and a standing shape. `build_cats.py` is gone.

## Date
2026-12-23

## Context

1. The owner asked for more detailed models, the cats first, then the figure's face and hands.
2. Each cat is about ten rounded lumps. That reads from across the room, but not at the cats' own
   stop, where the camera is close. Neither has eyes, a nose or fur, and Ivy's calico is one patch.
3. ADR-012 rejected Blender because it was not available, not because of how it would look.

## Decision

### 1. Only named models come from Blender
Nimbus, Ivy and the figure. The cats come first, because they are smaller and prove the method.

### 2. Blender makes the shapes; the code still moves them
The models keep the joints the code finds by name (`catNeck`, `catHip`, `catKnee`, `catEar`, `tail`
and `tailTip`) in the same places. `catIdle.ts`, `catPlay.ts` and `catLeave.ts` go on driving them. No
animation is imported. The figure's joints are kept the same way, the arm rig's four pivots above all.

The risk is the body: `catLeave.ts` turns the resting shape into a walking one by stretching it, which
a detailed body may not survive. A test of that comes before any finishing work. *(2026-12-23: it does. Each
cat has its own stretch, in `SITTING` in `catModel.ts`, and so do Nimbus's legs, because he sits up. **Those
leg and tail numbers are repeated in `build_cats.py` and must match.**)*

*(2026-12-23, the owner:)* a tail in two stiff pieces swung like a wiper, so a model's tail is one skin over six
bones (`catTail.ts`). It lies curled while the cat sits, and trails in a slow travelling wave as it walks.

### 3. The model is made by a script in the repo
`scripts/blender/build_cats.py` builds the cats and `build_owner.py` the figure (`BLENDER=… npm run cats`,
`npm run figure`), so a change can be read and repeated. The owner's
photographs of the cats and of themselves are looked at, never shipped or sampled.

### 4. Colour is stored on the model, with no picture files
Coat markings are vertex colours. That keeps ADR-015 as it is, and it is also what the site allows:
the security policy in `vercel.json` refuses the `blob:` images a model with pictures inside would
need. Compression that needs WebAssembly is out for the same reason.

**The file is our own small format, not GLB.** `public/models/nimbus.bin` and `ivy.bin` hold each skin and
the coat as bare strands (root, three bends, normal, colour); `grownModel.ts` grows the coat from those.
Grown, it would be several times the size. The room gets about one strand in eleven, each wider.

### 4a. What the figure takes from the owner's photographs
*(Added 2026-12-23.)* The face is measured from their headshots, with the curls of the older pictures. **A
little of both lips shows**, which replaces plan-0013's "no mouth on the figure"; the bubbles are unchanged
and the lips do not move. The tattoos are redrawn on the arms they are really on, right and left, as canvas
paths in `tattooArt.ts`: nothing is sampled (ADR-012 §3, ADR-015).

`figureModel.ts` hangs each piece from the joint that already moved it, so typing, the mouse, the walk and
the arm rig are untouched. Three things follow from his real proportions: the mug is carried to a lower
mouth (`MODEL_SIP_GRIP`), the blink turns real lids, and the headphones, still the code's, are drawn in a
little. The low tier keeps the code-built figure.

### 5. If the model does not arrive, today's cats show
The code-built cats stay as the fallback, and serve the low tier.

### 6. Limits
- Both cats together: at most 500 KB to download. The figure: at most 750 KB.
- No more separate meshes than today. Meshes and pixels are what cost time here; triangles are cheap.
- Late frames through the film stay within what the current build measures, on the same laptop.

*(Measured 2026-12-23, three alternated pairs at 1920×1080, plugged in: 1.9, 3.2 and 11.1 % late with the
models, 2.5, 1.4 and 11.2 % without. The files are 497 KB together. With the figure as well, the owner judged it
smooth on a cool laptop the same day, and the live site worked properly on their phone. A coat casts no
shadow: every strand being drawn twice was most of what a model cost.)*

## Order of work

1. Nimbus alone, as pictures from Blender. The owner judges the likeness.
2. Nimbus in the room, sitting, grooming and walking out. The owner judges it again.
3. Ivy, the same way.
4. The figure: first as pictures, then in the room with the typing, the sip and the walk.
5. Speed and phone checks, then release.

## Alternatives Considered

- **More detail in code, no Blender.** Possible, as the headphones showed, but fur and faces are slow
  to shape that way and the ceiling is lower.
- **A ready-made cat model.** Quicker, but it would not be these two cats, and brings a licence.
- **Import animation too.** Rejected: the movements are accepted and tied to the room.

## Consequences

- Changing a cat's shape needs Blender. Building and publishing the site does not.
- The site ships a model file for the first time.
- The likeness is the owner's call. No script can judge it.

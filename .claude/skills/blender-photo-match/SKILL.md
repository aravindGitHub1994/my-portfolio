---
name: blender-photo-match
description: Make a Blender model look like a real person, animal or object in a photo, by script and without the Blender MCP. Use when asked to match a photo, improve a likeness, or judge how close the figure, Nimbus or Ivy is to their photographs.
---

# Matching a model to a photo

Work from the photo to the model, largest difference first. Every look at the model is
a rendered picture; there is no open Blender window and no MCP.

## Before starting

- Read `docs/decisions/ADR-018-blender-models-for-the-cats.md`, for the figure also
  `ADR-019-one-bending-body-for-the-figure.md`, and the build script's own header. Choices the owner has already made there beat the photo.
- Photos live in gitignored `assets-src/`. Never copy one into `public/`, a commit or this
  skill, and never upload one.
- Work on a copy outside the repo. The build scripts take an output folder, so point it at
  a scratch folder: `blender --background --factory-startup --python
  scripts/blender/rigged_cats.py -- nimbus assets-src/reference/Cat.obj <scratch-dir> shape` (then `all`,
  and `shots` for pictures), or for the figure
  `npm run figure -- <scratch-dir>/figure.bin`. `npm run cats` and
  `npm run figure` overwrite the live files in `public/models/`: run them only once the
  owner has approved the look.

## 1. Write down what the photo shows

Do this before touching the model. Use more than one photo when there are several.

| Look at | Note |
|---|---|
| Subject | Age and pose. A kitten photo is not evidence for an adult's proportions |
| Outline | The big masses, and what makes this one recognisable |
| Proportions | Ratios, not guesses: eye spacing to head width, ear height to head height |
| Camera | Angle, height, and how close. A near phone lens swells whatever is nearest |
| Light | Direction and colour. Warm room light is not fur colour |
| Colours | A few main ones, and where each begins and ends |
| Unsure | What the photo hides or blurs. Say so; do not invent it |

## 2. Match the camera

Render the model from the photo's angle, height and closeness first. Without this, every
later difference may only be the view. If no photo shares an angle with the model's pose,
compare features one at a time and say the match is partial.

## 3. Outline, then proportions, then detail

Do not touch fur, colour or small features while the outline is wrong. The joint numbers
are shared with the TypeScript and must not move to suit a photo.

## 4. Compare, fix, repeat

1. Put the photo and the render next to each other and look at both.
2. List at most five differences, in this order: camera, outline, proportions, colour and
   markings, light, small features.
3. Fix the first ones, in the build script.
4. Render the same view again. Stop after three rounds, or sooner if nothing large is left.

Then run `blender-asset-qa` on a saved `.blend` of the result. Its runner reads
`BLENDER_EXE`, not our `BLENDER`:

```bash
python .claude/skills/blender-core/scripts/run_in_blender.py --blend copy.blend \
  --tool qa_check -- --objects <skins, not coat_*> --no-uv --eps 0.0001
```

Its default 1 mm overlap distance is too coarse for a cat. Limbs that overlap at a joint,
and hairs or whiskers with a small gap at the root are how these models are built, not faults. Look at anything else
it names in a close-up.

## 5. Hand over

Send the owner the render and wait: the owner judges likeness, not you. Say what changed,
what still differs, and what the photos could not settle.

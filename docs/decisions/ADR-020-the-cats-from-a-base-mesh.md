# ADR-020: The cats, from a base mesh

## Status
Accepted. The owner saw the cats in the room and had them committed on 2026-12-25, on `blender-skills`. **Amends ADR-018**, for the cats only: §2 (a piece on each joint), §3
(`build_cats.py`), §4 (what the file holds), and "A ready-made cat model", which it had rejected.

## Date
2026-12-25

## Context
The owner supplied a base mesh, a sheet for each cat, and a guide: Nimbus long and lean under a long coat, Ivy
short and flat-faced, both with full fur and a Rigify skeleton. They approved Ivy's studio pictures and asked for changes to Nimbus,
then for light versions of both in the room.

## Decision

1. **The base** is "Base mesh Cat" by Studio-King
   (https://www.cgtrader.com/free-3d-models/animal/mammal/base-mesh-cat), Royalty Free License (no AI). Its page
   allows use in one's own projects, changing it, and commercial use; it forbids passing the file on and training AI
   on it. So `Cat.obj` stays in gitignored `assets-src/`. **Never commit it, nor the studio `.blend` files.** "How I built this" credits it.
2. **Two steps** (`npm run cats`; `-- room` for the second alone). `rigged_cats.py` makes the studio model:
   reshaped, furred, on a Rigify skeleton. `room_cats.py` makes the light one from it.
3. **One skin with two shapes**, sitting and standing, on the joints `cat.ts` builds. `catPlay.ts` is unchanged.
   `catLeave.ts` only lets a model say where its neck goes, and its stretching is not used for a model.
4. **The file says where the joints are**, so those numbers are no longer typed in both Python and TypeScript.
5. **A hair is kept as its triangle and three bends**, and `catSkin.ts` grows it on both shapes.

## Consequences
- Three meshes a cat. The two files are 328 KB together, from 498 KB.
- Speed: two alternated pairs, measured straight after a build, gave 26 and 15 % late frames before, 28 and 19 % after. Too
  few to tell apart; the owner chose to judge it by eye.
- The sheets disagree with themselves: 41 cm long in the numbers, about 28 as drawn. The models lie between.
- Ivy's sheet mirrors her face: in the photographs her right side is grey. The model follows the sheet, and the owner is happy with it so.

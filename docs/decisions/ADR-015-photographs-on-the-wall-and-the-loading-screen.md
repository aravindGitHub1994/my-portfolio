# ADR-015: Photographs on the wall, and a loading screen instead of a flash

## Status
Accepted — **amends ADR-012 §3 (the "100 % runtime-procedural" pipeline claim, as it
applies to the room's wall art) and ADR-012 §9 (what a capable visitor sees before the
canvas mounts)**. Everything else stands: one store / two renderers (ADR-012 §4), the
brightness contract (gate 2.3), the arm rig (ADR-013 §1), props are driven never
re-parented (ADR-013 §6), the Gallery's asset pipeline (ADR-013 §9/§9a), the
zero-Microsoft-IP rule (**ADR-012 §10, untouched** — these are the owner's own
photographs), and the confidentiality rules.

## Date
2026-08-06

## Context

Two changes on the `entry-room-and-record` branch each break something an earlier ADR
promised. Both are worth writing down.

### 1. The room has no photographs

ADR-012 §3 says the scene is 100 % runtime-procedural: every texture is drawn by
seeded canvas code at load, and three.js never samples an image file.
`builders/materials.ts:1-4` states it as law. That rule bought three real things — a
small bundle, a clean IP story, and a scene that cannot 404.

The owner wants framed photographs of himself and his two cats on the walls. The room
is meant to read as *his* room, and it is the one thing in it that is currently
generic: there is exactly one piece of wall art, a procedural poster
(`builders/poster.ts`, 29 lines), and no frame mechanism at all.

Procedural silhouettes would read as "framed pictures" but never as "me and my cats",
which is the entire point of the request.

The photographs already exist and already ship. `public/pictures/` carries 23
photographs as viewer + thumbnail pairs (ADR-013 §9), and the thumbnails are
192 × 144 — small enough that a frame seen from two metres does not want anything
larger, and they have already been through the pipeline's EXIF strip and its
`FORBIDDEN` belt.

### 2. The static floor flashes on load

The prerendered HTML always contains the 2D static floor. It is the SEO surface, the
no-JS fallback, and the destination for reduced-motion and low-power visitors
(ADR-012 §9). On a capable machine the browser paints that floor, then the client
chunk loads, `detectTier` probes a GL context, `WorkstationExperience` stamps
`data-experience` on `<html>`, and `globals.css:187-190` hides the floor.

So the first thing a visitor sees is a different website, for a few hundred
milliseconds. `WorkstationRoot`'s dynamic import passes no `loading:` fallback, and
there is no `<Suspense>` anywhere in `src/` — nothing was ever put in that gap.

## Decision

**Load three or four of the existing `public/pictures/*-thumb.jpg` files as textures
on procedurally-built picture frames.** The frame — moulding, mat, glass sheen —
stays procedural. Only the photograph itself is a raster.

**Ship a loading screen in the prerendered HTML that covers the floor from the first
paint**, and dismiss it when the scene draws its first frame, or when we know the
scene is not coming.

The loading screen is a near-black field with the owner's name, one line of copy, and
a Win98-style segmented progress bar. The bar tracks three real milestones — chunk
loaded, scene built, first frame drawn — eased between them so it never snaps.

## Alternatives considered

### For the photographs

**Procedural silhouettes.** Canvas-bake abstract figures in a warm palette. Keeps the
contract exactly, costs nothing, needs no async path. Rejected: it does not achieve
the goal. A visitor would see decoration, not the owner's cats.

**A new small raster set built for wall use.** Add a `wall/` group to
`scripts/build-pictures.mjs` with crops chosen for a 30 cm frame at two metres.
Cleanest asset story. Rejected as unnecessary work *for now* — the thumbnails are
already cropped, already stripped, already shipping, and already carry owner-written
captions in `src/lib/pictures.ts`. If the crops read badly on the wall, this is the
fallback, and the pipeline already supports it.

### For the loading screen

**Hide the floor by default and reveal it only for static-tier visitors.** Rejected:
a no-JS visitor, or one whose JS errors before tier detection, would get a blank
page. That sacrifices the fallback to fix a cosmetic flash.

**A timed bar of fixed duration.** Simplest, always smooth. Rejected: it is a lie,
and on a slow device it parks at 100 % while nothing happens — which is worse than no
bar, because it tells the visitor the wait is over when it is not.

**No loading screen; show the title card immediately.** The start screen's name,
tagline, and power ring on a black field, ring disabled until ready. Rejected: the
owner asked for a bar, and a disabled ring gives no sense of progress.

## Consequences

**The 100 % procedural claim is now false and must stop being asserted.** `CLAUDE.md`,
`AGENTS.md`, `docs/design-system.md`, and `builders/materials.ts:1-4` all repeat it.
The replacement rule:

> The 3D scene builds all its geometry and all its *surface* textures procedurally.
> The only raster images it samples are the framed photographs on the wall, which
> reuse images already shipped for the Gallery. No new image file is added to
> `public/` for the scene, and nothing under `assets-src/` is ever read at runtime.

> **Amended at slice 9 (2026-08-07): "thumbnails" is now "images".** This ADR assumed
> every frame could hang a `*-thumb.jpg`. Two of the three can. The third cannot:
> `scripts/build-pictures.mjs` cover-crops every thumbnail to a uniform 4:3, and
> `portrait-01` is a 457 × 800 portrait, so its thumbnail is a headless torso — fine
> as a grid teaser, and unmistakably wrong at 30 cm on a wall. That frame samples the
> **viewer** copy instead (36 KB against the thumb's 5 KB). The constraint that
> actually mattered is untouched: the viewer copies already ship, so **no new image
> file is added to `public/` for the scene**. The owner chose this over swapping the
> photograph or building the `wall/` crop set below; that set remains the fallback if
> more frames hit the same wall.

Other consequences:

- Frames load asynchronously and render with the mat visible until the texture
  arrives. A failed load leaves an empty frame — the scene never throws and never
  blocks on an image.
- Loaded textures are **not** created by `createRoomMaterials`, so they are not in its
  hand-maintained `dispose()` array. They need their own disposal path in
  `RoomScene`'s cleanup, or they leak on every room remount.
- Every loaded texture needs `colorSpace = SRGBColorSpace` set explicitly, or it
  renders washed out beside the canvas bakes, which get it from `bake()`.
- **The frames are not a fidelity rung.** Same reasoning that kept the corner lamp off
  the ladder (`Lighting.tsx:80-82`): a garnish rung has to shed invisibly, and a
  photograph vanishing off a wall is a conspicuous pop. Total cost is roughly 40 KB
  and four texture units, which would not earn a rung anyway. **The ladder stays at
  nine rungs.**
- Which photographs hang on the wall is the owner's choice, exactly like the captions.
  `src/lib/pictures.ts`'s header is explicit that the picture set is the owner's and
  not an agent's. Agents propose; the owner decides.
- The loading screen has to be in the prerendered HTML to do its job, which means
  every escape hatch must be explicit rather than assumed: a `<noscript>` style rule,
  a synchronous inline script for the cheap "this visitor gets the floor" checks
  (`?tier=static`, `prefers-reduced-motion`, a remembered floor choice), a dismiss
  when `WorkstationExperience` declines to mount, and a hard timeout. These are
  acceptance criteria in slice 1 of `docs/plans/implementation-plan-0012.md`.
- The loading screen is DOM and the frames are lit rather than emissive, so the
  brightness contract (gate 2.3) is untouched by both halves of this ADR.
- The three reference images the owner supplied for the guitars and amp
  (`public/*.webp`, `public/images.jpg`) are product photography used only for
  modelling. They belong in gitignored `assets-src/workstation/`, not in `public/`,
  where the build would ship them.

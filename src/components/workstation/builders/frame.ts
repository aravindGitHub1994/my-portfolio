// Framed photographs (slice 9, item 10; ADR-015) — the one place this scene
// samples a raster image. Moulding, mat and backing are procedural like
// everything else; only the photograph itself is a file, and it is a file
// that already ships for the Gallery. No new image goes into `public/` for
// the scene, and nothing under `assets-src/` is ever read at runtime.
//
// **These textures are NOT `createRoomMaterials`' problem.** That module's
// `dispose()` array is hand-maintained and only knows about slots it made,
// so the photo material and its map are freed by `disposeFrames` below,
// which `RoomScene` calls alongside it. Anything added here that allocates
// GPU memory has to be reachable from that function.
//
// **Nothing blocks on the network.** The frame is complete the moment it is
// built — an empty mat is a finished object, not a placeholder — and the
// photograph drops into it whenever it arrives. If it never arrives the mat
// stays empty and the room is none the wiser: a wall of frames that throws
// because a JPEG 404'd would take the whole experience down with it.
//
// **Local origin sits on the WALL PLANE, with the frame extending +Z into
// the room** — unlike `poster.ts`, which is a flat plane centred on itself.
// A frame has depth, so "6 mm proud" has to mean its back face, or the
// moulding buries itself in the plaster. Face a different wall by yawing the
// placement row, exactly as the poster does.

import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Object3D,
  type Texture,
  TextureLoader,
} from "three";
import type { RoomBuilderOptions } from "./materials";

export interface FrameSpec {
  /** Public path of the photograph, e.g. `/pictures/cat-07-both-thumb.jpg`. */
  src: string;
  /** The photo opening, metres. The mat and moulding are added around it. */
  w: number;
  h: number;
}

/** Mat border around the photograph, and the moulding around the mat. */
const MAT_BORDER = 0.032;
const MOULDING_W = 0.02;
const MOULDING_D = 0.026;
/** Backing board — the frame's back face, sitting on the wall plane. */
const BACKING_D = 0.006;

/** One loader for every frame: `TextureLoader` is stateless and holds no
 *  per-request state worth separating. */
const loader = new TextureLoader();

/** Sources already complained about. A broken `src` should say so once, not
 *  once per frame that uses it and never once per retry. */
const warned = new Set<string>();

interface FrameLoad {
  /** Set by `disposeFrames`. An in-flight request cannot be cancelled, so
   *  the arrival handler checks this and frees the texture instead of
   *  assigning it to a material the room has already thrown away. */
  cancelled: boolean;
}

export function buildFrame(
  { src, w, h }: FrameSpec,
  { materials }: RoomBuilderOptions,
): Group {
  const group = new Group();
  group.name = "pictureFrame";

  const matW = w + MAT_BORDER * 2;
  const matH = h + MAT_BORDER * 2;
  const outerW = matW + MOULDING_W * 2;
  const outerH = matH + MOULDING_W * 2;

  const backing = new Mesh(
    new BoxGeometry(outerW, outerH, BACKING_D),
    materials.cardboard,
  );
  backing.position.z = BACKING_D / 2;
  group.add(backing);

  // The mat, then the photograph a hair in front of it. Both are planes:
  // they are only ever seen from the room side.
  const mat = new Mesh(new PlaneGeometry(matW, matH), materials.cardboard);
  mat.position.z = BACKING_D + 0.001;
  group.add(mat);

  // Starts at the mat's colour and stays there until — or unless — the
  // photograph arrives, so an empty frame reads as an empty frame rather
  // than as a black hole in the wall.
  const photoMaterial = new MeshStandardMaterial({
    color: materials.cardboard.color,
    roughness: 0.55,
  });
  const photo = new Mesh(new PlaneGeometry(w, h), photoMaterial);
  photo.name = "framePhoto";
  photo.position.z = BACKING_D + 0.002;
  const load: FrameLoad = { cancelled: false };
  photo.userData.frameLoad = load;
  group.add(photo);

  // Four boxes around the opening: two full-width rails, two stiles between
  // them. Mitred corners would need eight triangles nobody can see at this
  // distance.
  for (const [bw, bh, x, y] of [
    [outerW, MOULDING_W, 0, (outerH - MOULDING_W) / 2],
    [outerW, MOULDING_W, 0, -(outerH - MOULDING_W) / 2],
    [MOULDING_W, matH, -(outerW - MOULDING_W) / 2, 0],
    [MOULDING_W, matH, (outerW - MOULDING_W) / 2, 0],
  ]) {
    const bar = new Mesh(
      new BoxGeometry(bw, bh, MOULDING_D),
      materials.plasticDark,
    );
    bar.position.set(x, y, MOULDING_D / 2);
    group.add(bar);
  }

  loader.load(
    src,
    (texture: Texture) => {
      if (load.cancelled) {
        // The room came down while this was in flight. Nothing will ever
        // draw it, so free it here or it leaks a whole texture per remount.
        texture.dispose();
        return;
      }
      // Or it renders washed out beside the canvas bakes, every one of
      // which is tagged this way in `materials.ts`.
      texture.colorSpace = SRGBColorSpace;
      photoMaterial.map = texture;
      // The mat colour was tinting the photograph; white lets it through.
      photoMaterial.color.set("#ffffff");
      photoMaterial.needsUpdate = true;
    },
    undefined,
    () => {
      if (warned.has(src)) return;
      warned.add(src);
      console.warn(`[frame] could not load ${src}; leaving the frame empty`);
    },
  );

  return group;
}

/**
 * Free every framed photograph under `root`.
 *
 * `RoomScene` calls this on teardown next to `materials.dispose()`, which
 * cannot do it: these materials and textures are made here, not by
 * `createRoomMaterials` (ADR-015). Safe to call with loads still in flight —
 * that is what `cancelled` is for.
 */
export function disposeFrames(root: Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh) || object.name !== "framePhoto") return;
    const load = object.userData.frameLoad as FrameLoad | undefined;
    if (load) load.cancelled = true;
    const material = object.material;
    if (material instanceof MeshStandardMaterial) {
      material.map?.dispose();
      material.dispose();
    }
  });
}

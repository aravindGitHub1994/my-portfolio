// Desk plant (slice 8, item 9) — a small potted plant on the desk's
// back-right corner: a lathed terracotta pot, a soil disc, and seven leaves
// on seeded, slightly randomised angles. Local origin at the pot's base
// centre, so the placement row plants it at `DESK_TOP_Y` like every other
// desk prop.
//
// **The corner it stands in is derived, not chosen.** Every other desk prop
// is placed by a literal in `RoomScene`, which is fine for things sitting in
// open desk — but this one is wedged into a corner with two edges to fall
// off, so its x/z come out of the desk's own dimensions and this plant's own
// spread (`PLANT_REACH`). Widening the leaves now pulls the pot away from
// the edges by itself instead of hanging them over the rim.
//
// **The CD stack is the one neighbour this file cannot see**, because
// `RoomScene` places that with a literal and `cdStack.ts` exports nothing.
// Measured rather than derived, at the shipped constants: the nearest corner
// of the stack's swept footprint (0.683, -0.854) sits **88.9 mm** from the
// pot's axis against a 72.8 mm reach — a 16 mm gap in plan view, and the
// leaves are all above y 0.79 while the stack tops out at 0.764 anyway. If
// either prop is resized, re-measure; nothing here will catch it.

import {
  CircleGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  Shape,
  ShapeGeometry,
  Vector2,
} from "three";
import { mulberry32 } from "@/lib/prng";
import type { RoomBuilderOptions } from "./materials";
import { DESK_CENTER_Z, DESK_SIZE } from "./desk";

const POT_BASE_R = 0.03;
const POT_RIM_R = 0.048;
const POT_H = 0.078;
/** The soil sits below the rim, as soil in a pot does. */
const SOIL_Y = POT_H - 0.012;
/** Wider than the pot's inner wall at that height, so the disc's edge is
 *  buried in the wall rather than leaving a ring of gap to see through. */
const SOIL_R = POT_RIM_R - 0.005;

/** Seven — inside the plan's 6–9, and an odd count so the ring of leaves
 *  never reads as two symmetrical halves. **Not** branched on detail: the
 *  leaf count is the silhouette, and a five-leaf version beside the seven-leaf
 *  one is a different plant, not a cheaper one. Segment counts branch instead. */
const LEAF_COUNT = 7;
/** Stem + blade, tip to soil. Each leaf takes a seeded scale in
 *  [MIN, MIN + SPAN] and a seeded lean off vertical in the same shape. */
const LEAF_LEN = 0.1;
const LEAF_SCALE_MIN = 0.85;
const LEAF_SCALE_SPAN = 0.3;
const LEAF_TILT_MIN = 0.3;
const LEAF_TILT_SPAN = 0.32;
/** Leaves sprout off the soil's centre rather than all from one point. */
const LEAF_ROOT_R = 0.006;
/** The stem's share of a leaf's length — the rest is blade. Keeping the two
 *  inside one budget is what makes the reach below a bound and not an
 *  estimate. */
const STEM_FRACTION = 0.22;

/** How far this plant can possibly spread from its own axis: the widest
 *  leaf at the steepest lean, or the pot's rim if the pot is somehow wider.
 *  Both placement constants are set off this, so it has to be an upper
 *  bound over the whole seeded range — not the mean. */
export const PLANT_REACH = Math.max(
  POT_RIM_R,
  LEAF_ROOT_R +
    LEAF_LEN *
      (LEAF_SCALE_MIN + LEAF_SCALE_SPAN) *
      Math.sin(LEAF_TILT_MIN + LEAF_TILT_SPAN),
);

/** Gap between the leaves' outermost possible reach and the desk edge. */
const EDGE_CLEARANCE = 0.02;

/** Back-right corner of the desk top. The desk is centred on x 0 (the
 *  room's axis) and on `DESK_CENTER_Z`, so both edges come straight off
 *  `DESK_SIZE`. Lands at x 0.757, z -0.902 — the plan's "around 0.74,
 *  -0.86", with the clearance made explicit. */
export const PLANT_X = DESK_SIZE.width / 2 - EDGE_CLEARANCE - PLANT_REACH;
export const PLANT_Z =
  DESK_CENTER_Z - DESK_SIZE.depth / 2 + EDGE_CLEARANCE + PLANT_REACH;

/** A lanceolate blade, drawn tip-up the +Y axis and closed back down the
 *  mirrored side so the two halves cannot drift apart. */
function leafOutline(len: number): Shape {
  const hw = len * 0.24;
  const s = new Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(hw * 0.9, len * 0.18, hw, len * 0.5, 0, len);
  s.bezierCurveTo(-hw, len * 0.5, -hw * 0.9, len * 0.18, 0, 0);
  return s;
}

export function buildPlant({
  seed,
  detail,
  materials,
}: RoomBuilderOptions): Group {
  const group = new Group();
  group.name = "plant";
  const rnd = mulberry32(seed ^ 0x504c4e54);
  const high = detail === "high";
  const segs = high ? 18 : 8;
  const curveSegs = high ? 8 : 3;

  // The pot, as one lathe: up the outside, over the rim, and back down the
  // inside. A profile that returns down the inner wall gets its normals
  // flipped for those segments by `LatheGeometry` itself, so the pot reads
  // solid from outside and hollow from above without a second mesh.
  const pot = new Mesh(
    new LatheGeometry(
      [
        new Vector2(0, 0),
        new Vector2(POT_BASE_R, 0),
        new Vector2(POT_BASE_R + 0.006, 0.012),
        new Vector2(POT_RIM_R - 0.004, POT_H - 0.01),
        new Vector2(POT_RIM_R, POT_H - 0.006),
        new Vector2(POT_RIM_R, POT_H),
        new Vector2(POT_RIM_R - 0.006, POT_H),
        new Vector2(POT_RIM_R - 0.008, SOIL_Y - 0.004),
      ],
      segs,
    ),
    materials.plantPot,
  );
  group.add(pot);

  const soil = new Mesh(new CircleGeometry(SOIL_R, segs), materials.plantSoil);
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = SOIL_Y;
  group.add(soil);

  for (let i = 0; i < LEAF_COUNT; i++) {
    const len = LEAF_LEN * (LEAF_SCALE_MIN + rnd() * LEAF_SCALE_SPAN);
    const tilt = LEAF_TILT_MIN + rnd() * LEAF_TILT_SPAN;
    const stemLen = len * STEM_FRACTION;
    const bladeLen = len - stemLen;

    // Evenly spaced round the pot, then nudged: an exact fan reads as a
    // turbine, and pure noise clumps. The nudge is under half a gap, so the
    // leaves cannot cross over each other.
    const sprig = new Group();
    sprig.rotation.y =
      (i / LEAF_COUNT) * Math.PI * 2 + (rnd() - 0.5) * (Math.PI / LEAF_COUNT);
    sprig.position.y = SOIL_Y - 0.004;
    group.add(sprig);

    // +X rotation leans the leaf's +Y axis toward +Z, which the sprig's yaw
    // then points wherever this leaf belongs. Two nested rotations rather
    // than one Euler triple, for the same reason `guitarAcoustic.ts` nests
    // its lean inside its facing.
    const lean = new Group();
    lean.rotation.x = tilt;
    lean.position.z = LEAF_ROOT_R;
    sprig.add(lean);

    const stem = new Mesh(
      new CylinderGeometry(0.0012, 0.0018, stemLen, high ? 5 : 3),
      materials.plantLeaf,
    );
    stem.position.y = stemLen / 2;
    lean.add(stem);

    // A flat `ShapeGeometry`, not an extrusion: a leaf is a surface, and
    // extruding one to give it a 2 mm edge nobody can see at this scale
    // doubles its triangles. `materials.plantLeaf` is `DoubleSide` for
    // exactly this — half of these are seen from underneath.
    const blade = new Mesh(
      new ShapeGeometry(leafOutline(bladeLen), curveSegs),
      materials.plantLeaf,
    );
    blade.position.y = stemLen;
    // Roll about its own length, so the blades do not all present the same
    // face to the same camera.
    blade.rotation.y = (rnd() - 0.5) * 1.2;
    lean.add(blade);
  }

  return group;
}

// The classical guitar (slice 7, item 8) — the nylon-string in the owner's
// reference photography: natural spruce top, rosewood back and sides,
// slotted headstock, decorative rosette, tie-block bridge.
//
// The waist is why this one needs curves. Every other prop in this room is
// hard-surface — boxes, cylinders, lathes — but a guitar with a straight
// waist is a ukulele, so the outline is a `Shape` of beziers and the body is
// `ExtrudeGeometry` with a bevel for the soft edge where the top meets the
// sides.
//
// **Orientation is baked in, not left to the caller.** `RoomScene`'s
// placement rows carry only a Y rotation, and this instrument has to lean
// back onto its stand as well as face into the room. So the builder returns
// it standing on the floor, face toward +X, already leaning — the same
// contract `lamp.ts` uses (local origin at floor level, `rotY` 0 at the
// placement site).

import {
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  RingGeometry,
  Shape,
} from "three";
import type { RoomBuilderOptions } from "./materials";
import { BASEBOARD, ROOM } from "./room";
import {
  STAND_CRADLE_Y,
  STAND_HALF_SPLAY,
  STAND_LEAN,
  STAND_TOE,
} from "./guitarStand";
import { AMP_WIDTH, AMP_Z } from "./amp";

/** Body outline, metres. A 3/4-scale classical: 0.99 m overall. */
const BODY_LEN = 0.49;
const LOWER_HW = 0.185;
const WAIST_HW = 0.113;
const UPPER_HW = 0.14;
const NECK_HW = 0.056;
const BODY_DEPTH = 0.095;

const NECK_LEN = 0.33;
const HEAD_LEN = 0.17;
export const GUITAR_ACOUSTIC_LEN = BODY_LEN + NECK_LEN + HEAD_LEN;

/** Soundhole and its rosette, as a fraction of the body's length from the
 *  bottom — the classical position, just above the waist. */
const HOLE_Y = BODY_LEN * 0.63;
const HOLE_R = 0.043;
const ROSETTE_R = 0.072;

/** Half-width of the body at its widest, plus the lean, is what decides how
 *  far off the wall this has to stand. Derived, never typed at the
 *  placement site: resizing the body moves the guitar off the wall by
 *  itself. */
const CLEARANCE = 0.02;
const STANDOFF =
  BASEBOARD.proud +
  CLEARANCE +
  BODY_DEPTH / 2 +
  // The lean tips the headstock toward the wall; the top of the instrument
  // travels this far in -X and must not reach it.
  GUITAR_ACOUSTIC_LEN * Math.sin(STAND_LEAN);

export const GUITAR_ACOUSTIC_X = ROOM.leftX + STANDOFF;

/** Forward of the amp along the -X wall, clear of its cabinet by the
 *  stand's own splay plus a gap. Derived from `AMP_Z`/`AMP_WIDTH`, which are
 *  themselves derived from `LAMP_Z` — so the whole corner is one chain off
 *  the room, and moving the lamp moves all three props rather than silently
 *  pushing one through another. */
export const GUITAR_ACOUSTIC_Z =
  AMP_Z + AMP_WIDTH / 2 + 0.12 + STAND_HALF_SPLAY;

/** The classical's outline, drawn once as a closed `Shape`. Bezier control
 *  points are mirrored so the two halves cannot drift apart. */
function bodyOutline(): Shape {
  const s = new Shape();
  // Up the right side, bottom to neck join.
  s.moveTo(0, 0);
  s.bezierCurveTo(LOWER_HW * 0.75, 0, LOWER_HW, BODY_LEN * 0.11, LOWER_HW, BODY_LEN * 0.29);
  s.bezierCurveTo(LOWER_HW, BODY_LEN * 0.45, WAIST_HW, BODY_LEN * 0.47, WAIST_HW, BODY_LEN * 0.56);
  s.bezierCurveTo(WAIST_HW, BODY_LEN * 0.66, UPPER_HW, BODY_LEN * 0.7, UPPER_HW, BODY_LEN * 0.82);
  s.bezierCurveTo(UPPER_HW, BODY_LEN * 0.94, NECK_HW * 1.6, BODY_LEN, NECK_HW, BODY_LEN);
  // Across the heel and back down the mirrored left side.
  s.lineTo(-NECK_HW, BODY_LEN);
  s.bezierCurveTo(-NECK_HW * 1.6, BODY_LEN, -UPPER_HW, BODY_LEN * 0.94, -UPPER_HW, BODY_LEN * 0.82);
  s.bezierCurveTo(-UPPER_HW, BODY_LEN * 0.7, -WAIST_HW, BODY_LEN * 0.66, -WAIST_HW, BODY_LEN * 0.56);
  s.bezierCurveTo(-WAIST_HW, BODY_LEN * 0.47, -LOWER_HW, BODY_LEN * 0.45, -LOWER_HW, BODY_LEN * 0.29);
  s.bezierCurveTo(-LOWER_HW, BODY_LEN * 0.11, -LOWER_HW * 0.75, 0, 0, 0);
  return s;
}

export function buildGuitarAcoustic({
  detail,
  materials,
}: RoomBuilderOptions): Group {
  const group = new Group();
  group.name = "guitarAcoustic";
  const high = detail === "high";
  const segs = high ? 14 : 6;
  const curveSegs = high ? 12 : 5;

  // Leaning and facing are two rotations about two different axes, so they
  // are two nested groups rather than one Euler triple nobody can read.
  // `lean` tips about Z (+θ carries the headstock toward -X, the wall);
  // `face` turns the instrument's front from +Z to +X inside it.
  // Lifted into the stand's cradle, not stood on the floor. An A-frame
  // holds a guitar clear of the boards, and pivoting the lean at floor level
  // also swung the body's bottom corner 2 cm UNDER the floor — measured, not
  // guessed: the first build of this reported `min.y -0.02`.
  const lean = new Group();
  lean.rotation.z = STAND_LEAN;
  lean.position.set(0, STAND_CRADLE_Y, STAND_TOE);
  group.add(lean);
  const face = new Group();
  face.rotation.y = Math.PI / 2;
  lean.add(face);

  const body = new Mesh(
    new ExtrudeGeometry(bodyOutline(), {
      depth: BODY_DEPTH,
      bevelEnabled: high,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: high ? 3 : 1,
      curveSegments: curveSegs,
    }),
    materials.guitarBody,
  );
  // Extrusion runs +Z from the shape plane; centre it so the face lands on
  // the instrument's front rather than half a body deep.
  body.position.z = -BODY_DEPTH / 2;
  face.add(body);

  // The soundboard: the same outline, unextruded, sitting on the front.
  const top = new Mesh(
    new ExtrudeGeometry(bodyOutline(), {
      depth: 0.004,
      bevelEnabled: false,
      curveSegments: curveSegs,
    }),
    materials.guitarTop,
  );
  top.position.z = BODY_DEPTH / 2;
  face.add(top);

  // Soundhole, and the rosette ring around it (canvas bake 1).
  const hole = new Mesh(
    new CylinderGeometry(HOLE_R, HOLE_R, 0.004, segs),
    materials.fretboard,
  );
  hole.rotation.x = Math.PI / 2;
  hole.position.set(0, HOLE_Y, BODY_DEPTH / 2 + 0.004);
  face.add(hole);

  const rosette = new Mesh(
    new RingGeometry(HOLE_R, ROSETTE_R, segs * 2),
    materials.guitarRosette,
  );
  rosette.position.set(0, HOLE_Y, BODY_DEPTH / 2 + 0.006);
  face.add(rosette);

  // Bridge — the tie-block, below the hole.
  const bridge = new Mesh(
    new CylinderGeometry(0.012, 0.012, 0.15, high ? 8 : 4),
    materials.fretboard,
  );
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, BODY_LEN * 0.24, BODY_DEPTH / 2 + 0.012);
  face.add(bridge);

  // Neck, then the fretboard laid on its front.
  const neck = new Mesh(
    new CylinderGeometry(0.026, 0.023, NECK_LEN, segs),
    materials.guitarBody,
  );
  neck.position.set(0, BODY_LEN + NECK_LEN / 2, BODY_DEPTH / 2 - 0.03);
  face.add(neck);

  const board = new Mesh(
    new ExtrudeGeometry(
      (() => {
        const s = new Shape();
        s.moveTo(-0.026, 0);
        s.lineTo(0.026, 0);
        s.lineTo(0.021, NECK_LEN);
        s.lineTo(-0.021, NECK_LEN);
        s.lineTo(-0.026, 0);
        return s;
      })(),
      { depth: 0.006, bevelEnabled: false },
    ),
    materials.fretboard,
  );
  board.position.set(0, BODY_LEN, BODY_DEPTH / 2 - 0.006);
  face.add(board);

  // Slotted headstock — the classical tell. Two slots means the head reads
  // as a frame rather than a paddle, so it is three boxes, not one.
  const head = new Group();
  head.position.y = BODY_LEN + NECK_LEN;
  face.add(head);
  const cheekX = 0.024;
  for (const sx of [-1, 1]) {
    const cheek = new Mesh(
      new CylinderGeometry(0.008, 0.008, HEAD_LEN, high ? 6 : 4),
      materials.guitarBody,
    );
    cheek.scale.set(1, 1, 0.9);
    cheek.position.set(sx * cheekX, HEAD_LEN / 2, BODY_DEPTH / 2 - 0.03);
    head.add(cheek);
  }
  const headTop = new Mesh(
    new CylinderGeometry(0.01, 0.01, cheekX * 2 + 0.016, high ? 6 : 4),
    materials.guitarBody,
  );
  headTop.rotation.z = Math.PI / 2;
  headTop.position.set(0, HEAD_LEN - 0.01, BODY_DEPTH / 2 - 0.03);
  head.add(headTop);

  // Tuner barrels — chrome, and the one place `metal` is reused rather than
  // given a slot of its own.
  if (high) {
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const barrel = new Mesh(
          new CylinderGeometry(0.005, 0.005, 0.03, 6),
          materials.metal,
        );
        barrel.rotation.z = Math.PI / 2;
        barrel.position.set(
          sx * cheekX,
          HEAD_LEN * 0.25 + i * 0.042,
          BODY_DEPTH / 2 - 0.03,
        );
        head.add(barrel);
      }
    }
  }

  return group;
}

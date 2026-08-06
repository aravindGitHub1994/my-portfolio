// The electric (slice 7, item 8) — the ESP LTD AX-50 in silver satin from
// the owner's reference: an angular body of straight edges and sharp horns,
// two black humbuckers, rosewood board with dot inlays, chrome hardware.
//
// The easy one of the two guitars. Every edge is a line segment, so the
// outline is a `Shape` of `lineTo` calls and the body extrudes with no
// bevel — the AX's whole character is that its edges are sharp.
//
// It hangs on the -X wall above the amp, so unlike the classical there is no
// lean: the body plane sits parallel to the wall and the face looks into the
// room. `GUITAR_ELECTRIC_POSITION` is the hanger point, exported whole
// because a wall-hung object has no floor to stand on and its Y is as
// derived as its X.

import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  Shape,
} from "three";
import type { RoomBuilderOptions } from "./materials";
import { ROOM } from "./room";
import { AMP_Z } from "./amp";

const BODY_LEN = 0.45;
const BODY_DEPTH = 0.045;
const NECK_LEN = 0.32;
const HEAD_LEN = 0.14;
export const GUITAR_ELECTRIC_LEN = BODY_LEN + NECK_LEN + HEAD_LEN;

/** Clear of the wall by the body's half-depth plus the hanger's reach. */
const CLEARANCE = 0.02;
const HANGER_DEPTH = 0.035;

/** Hung above the amp, sharing its z so the corner reads as one group
 *  rather than three objects that happen to be near each other. Its Y puts
 *  the headstock at ~1.96 m — under the 2.55 m ceiling, above the amp's
 *  0.47 m cabinet, and clear of the classical's stand. */
export const GUITAR_ELECTRIC_POSITION: [number, number, number] = [
  ROOM.leftX + CLEARANCE + BODY_DEPTH / 2 + HANGER_DEPTH,
  1.05,
  AMP_Z,
];

/** Asymmetric on purpose: the AX's lower horn runs much longer than its
 *  upper, and a symmetric version of this body reads as a generic
 *  superstrat. */
function bodyOutline(): Shape {
  const s = new Shape();
  s.moveTo(0, 0);
  s.lineTo(0.14, 0.03);
  s.lineTo(0.17, 0.14);
  s.lineTo(0.1, 0.28);
  s.lineTo(0.16, 0.36);
  s.lineTo(0.055, BODY_LEN);
  s.lineTo(-0.055, BODY_LEN);
  s.lineTo(-0.195, 0.4);
  s.lineTo(-0.11, 0.27);
  s.lineTo(-0.17, 0.13);
  s.lineTo(-0.13, 0.02);
  s.lineTo(0, 0);
  return s;
}

export function buildGuitarElectric({
  detail,
  materials,
}: RoomBuilderOptions): Group {
  const group = new Group();
  group.name = "guitarElectric";
  const high = detail === "high";
  const segs = high ? 8 : 4;

  // Face the room: +Z in the shape's own frame becomes +X.
  const face = new Group();
  face.rotation.y = Math.PI / 2;
  group.add(face);

  const body = new Mesh(
    new ExtrudeGeometry(bodyOutline(), {
      depth: BODY_DEPTH,
      bevelEnabled: false,
    }),
    materials.guitarSilver,
  );
  body.position.z = -BODY_DEPTH / 2;
  face.add(body);

  // Two humbuckers, black against the silver.
  for (let i = 0; i < 2; i++) {
    const pickup = new Mesh(
      new BoxGeometry(0.088, 0.03, 0.012),
      materials.fretboard,
    );
    pickup.position.set(0.01, 0.24 + i * 0.075, BODY_DEPTH / 2 + 0.004);
    face.add(pickup);
  }

  // Bridge and control knobs — chrome reuses `metal`, no new slot.
  const bridge = new Mesh(new BoxGeometry(0.08, 0.02, 0.014), materials.metal);
  bridge.position.set(0.01, 0.155, BODY_DEPTH / 2 + 0.006);
  face.add(bridge);
  if (high) {
    for (let i = 0; i < 2; i++) {
      const knob = new Mesh(
        new CylinderGeometry(0.009, 0.009, 0.012, 6),
        materials.metal,
      );
      knob.rotation.x = Math.PI / 2;
      knob.position.set(0.075 - i * 0.036, 0.1, BODY_DEPTH / 2 + 0.008);
      face.add(knob);
    }
  }

  const neck = new Mesh(
    new BoxGeometry(0.052, NECK_LEN, 0.022),
    materials.guitarBody,
  );
  neck.position.set(0, BODY_LEN + NECK_LEN / 2 - 0.02, BODY_DEPTH / 2 - 0.02);
  face.add(neck);

  const board = new Mesh(
    new BoxGeometry(0.05, NECK_LEN, 0.007),
    materials.fretboard,
  );
  board.position.set(
    0,
    BODY_LEN + NECK_LEN / 2 - 0.02,
    BODY_DEPTH / 2 - 0.005,
  );
  face.add(board);

  // Dot inlays — the detail that says "fretboard" at two metres.
  if (high) {
    for (let i = 0; i < 5; i++) {
      const dot = new Mesh(
        new CylinderGeometry(0.004, 0.004, 0.002, 6),
        materials.guitarTop,
      );
      dot.rotation.x = Math.PI / 2;
      dot.position.set(
        0,
        BODY_LEN + 0.05 + i * 0.055,
        BODY_DEPTH / 2 - 0.001,
      );
      face.add(dot);
    }
  }

  // Pointed headstock, raked back the way a metal guitar's is.
  const head = new Mesh(
    new ExtrudeGeometry(
      (() => {
        const s = new Shape();
        s.moveTo(-0.026, 0);
        s.lineTo(0.026, 0);
        s.lineTo(0.014, HEAD_LEN);
        s.lineTo(-0.03, HEAD_LEN * 0.82);
        s.lineTo(-0.026, 0);
        return s;
      })(),
      { depth: 0.016, bevelEnabled: false },
    ),
    materials.guitarSilver,
  );
  head.position.set(0, BODY_LEN + NECK_LEN - 0.02, BODY_DEPTH / 2 - 0.024);
  head.rotation.x = -0.18;
  face.add(head);

  // The hanger it rests in — a bracket at the wall, behind the neck. What
  // makes it read as hung rather than floating.
  const hanger = new Mesh(
    new CylinderGeometry(0.01, 0.01, HANGER_DEPTH, segs),
    materials.metal,
  );
  hanger.rotation.z = Math.PI / 2;
  hanger.position.set(-HANGER_DEPTH / 2 - BODY_DEPTH / 2, BODY_LEN + 0.02, 0);
  group.add(hanger);

  return group;
}

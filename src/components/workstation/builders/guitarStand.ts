// A-frame guitar stand (slice 7, item 8) — tube legs, a yoke that cradles
// the neck, and a lower rest the body sits on.
//
// This module owns the LEAN, because the lean is the stand's property and
// not the instrument's: `guitarAcoustic.ts` imports `STAND_LEAN` so the
// guitar tips at exactly the angle the yoke holds it at. If they were typed
// separately the guitar would float off its own stand the first time either
// number was touched.

import { CylinderGeometry, Group, Mesh } from "three";
import type { RoomBuilderOptions } from "./materials";

/** Backward tilt, radians. A stand holds a guitar at roughly 12° off
 *  vertical — enough that it is obviously resting, not balancing. */
export const STAND_LEAN = 0.21;

/** How far forward of the stand's origin the instrument's heel sits, so the
 *  body rests in the lower cradle rather than inside the frame. */
export const STAND_TOE = 0.055;

const LEG_R = 0.008;
const LEG_LEN = 0.62;
/** Half the splay of the two front feet. Exported so `guitarAcoustic` can
 *  keep the stand's footprint clear of the amp's cabinet. */
export const STAND_HALF_SPLAY = 0.11;
const SPLAY = STAND_HALF_SPLAY;
/** Height of the lower cradle the body's waist rests in. Exported, because
 *  it is where the instrument actually sits: a guitar on an A-frame is held
 *  clear of the floor, and `guitarAcoustic` lifts itself to this. */
export const STAND_CRADLE_Y = 0.24;
const CRADLE_Y = STAND_CRADLE_Y;
const YOKE_Y = 0.56;

export function buildGuitarStand({ detail, materials }: RoomBuilderOptions): Group {
  const group = new Group();
  group.name = "guitarStand";
  const segs = detail === "high" ? 8 : 4;
  const tube = (len: number) =>
    new CylinderGeometry(LEG_R, LEG_R, len, segs);

  // Two splayed front legs, raked back at the lean so the whole frame
  // agrees with the instrument it carries.
  for (const sx of [-1, 1]) {
    const leg = new Mesh(tube(LEG_LEN), materials.metal);
    leg.rotation.z = STAND_LEAN + sx * 0.14;
    leg.position.set(sx * SPLAY * 0.5, LEG_LEN / 2, STAND_TOE);
    group.add(leg);
  }
  // The back leg — what stops an A-frame folding forward.
  const back = new Mesh(tube(LEG_LEN * 0.8), materials.metal);
  back.rotation.x = -0.34;
  back.position.set(0, LEG_LEN * 0.4, STAND_TOE - 0.11);
  group.add(back);

  // Lower cradle: a short crossbar with two rubber-tipped arms the body
  // rests on.
  const cradle = new Mesh(tube(SPLAY * 2), materials.metal);
  cradle.rotation.z = Math.PI / 2;
  cradle.position.set(0, CRADLE_Y, STAND_TOE + 0.03);
  group.add(cradle);
  for (const sx of [-1, 1]) {
    const arm = new Mesh(
      new CylinderGeometry(LEG_R * 1.4, LEG_R * 1.4, 0.05, segs),
      materials.rubber,
    );
    arm.rotation.x = Math.PI / 2;
    arm.position.set(sx * SPLAY * 0.7, CRADLE_Y + 0.02, STAND_TOE + 0.05);
    group.add(arm);
  }

  // The yoke — two short uprights the neck sits between.
  for (const sx of [-1, 1]) {
    const prong = new Mesh(
      new CylinderGeometry(LEG_R, LEG_R, 0.075, segs),
      materials.rubber,
    );
    prong.rotation.z = sx * 0.5;
    prong.position.set(sx * 0.035, YOKE_Y, STAND_TOE - 0.11 + YOKE_Y * 0.35);
    group.add(prong);
  }

  return group;
}

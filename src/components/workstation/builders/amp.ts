// The combo amp (slice 7, item 8) — the black cabinet in the owner's
// reference: tolex covering, silver weave grille cloth, a top-mounted
// control panel with a knob row, chrome corner protectors, and a small
// standby lamp.
//
// It stands on the floor against the -X wall, FORWARD of the corner lamp.
// That ordering is the constraint `lamp.ts` sets and this module obeys:
// `LAMP_Z` puts the lamp in the back-left corner, so the amp takes the next
// stretch of the same wall and the two never share floor.
//
// **The standby lamp is red, and it is `materials.ampLamp`, not
// `materials.led`.** `led` is ONE material instance shared by the tower's
// power lamp and the CRT's, because they report the same thing; writing it
// here would light the machine from an amplifier. And there is no
// `pointLight` — no builder in this codebase returns a light.

import { BoxGeometry, CylinderGeometry, Group, Mesh, PlaneGeometry } from "three";
import type { RoomBuilderOptions } from "./materials";
import { BASEBOARD, ROOM } from "./room";
import { LAMP_Z } from "./lamp";

/** Cabinet, metres. Depth runs along X (into the room), width along Z. */
const DEPTH = 0.26;
/** Exported: `guitarAcoustic` stands its stand clear of this, and derives
 *  its own Z from it rather than retyping a number that would go stale the
 *  first time the cabinet was resized. */
export const AMP_WIDTH = 0.55;
const WIDTH = AMP_WIDTH;
const HEIGHT = 0.47;
/** Rubber feet, so the cabinet is not sitting flat on the boards. */
const FOOT_H = 0.018;

const CLEARANCE = 0.02;
export const AMP_X = ROOM.leftX + BASEBOARD.proud + CLEARANCE + DEPTH / 2;

/** Forward of the corner lamp along the -X wall, with a real gap. Derived
 *  from `LAMP_Z` rather than typed, so moving the lamp moves the amp. */
const LAMP_FOOTPRINT_R = 0.155;
const GAP = 0.17;
export const AMP_Z = LAMP_Z + LAMP_FOOTPRINT_R + GAP + WIDTH / 2;

/** Top of the cabinet — `guitarElectric` hangs above this. */
export const AMP_TOP_Y = FOOT_H + HEIGHT;

export function buildAmp({ detail, materials }: RoomBuilderOptions): Group {
  const group = new Group();
  group.name = "amp";
  const high = detail === "high";
  const segs = high ? 10 : 5;

  const cabinet = new Mesh(
    new BoxGeometry(DEPTH, HEIGHT, WIDTH),
    materials.ampTolex,
  );
  cabinet.position.y = FOOT_H + HEIGHT / 2;
  group.add(cabinet);

  // Grille cloth on the +X face — a plane rather than a textured box face,
  // so the weave gets clean 0..1 UVs to tile across.
  const grille = new Mesh(
    new PlaneGeometry(WIDTH * 0.82, HEIGHT * 0.62),
    materials.ampGrille,
  );
  grille.rotation.y = Math.PI / 2;
  grille.position.set(DEPTH / 2 + 0.002, FOOT_H + HEIGHT * 0.4, 0);
  group.add(grille);

  // Control panel, inset along the top front edge, with its knob row.
  const panel = new Mesh(
    new BoxGeometry(DEPTH * 0.9, 0.055, WIDTH * 0.88),
    materials.ampPanel,
  );
  panel.position.set(0, FOOT_H + HEIGHT - 0.028, 0);
  group.add(panel);

  const knobs = high ? 6 : 3;
  for (let i = 0; i < knobs; i++) {
    const knob = new Mesh(
      new CylinderGeometry(0.011, 0.011, 0.016, high ? 8 : 5),
      materials.metal,
    );
    knob.position.set(
      DEPTH * 0.16,
      FOOT_H + HEIGHT + 0.005,
      -WIDTH * 0.3 + (i * WIDTH * 0.6) / Math.max(1, knobs - 1),
    );
    group.add(knob);
  }

  // The standby lamp. Small, red, lit at rest — nothing animates it.
  const standby = new Mesh(
    new CylinderGeometry(0.008, 0.008, 0.01, segs),
    materials.ampLamp,
  );
  standby.name = "ampStandby";
  standby.rotation.z = Math.PI / 2;
  standby.position.set(
    DEPTH * 0.45,
    FOOT_H + HEIGHT - 0.028,
    WIDTH * 0.38,
  );
  group.add(standby);

  // Chrome corner protectors — four on the front face is enough to read;
  // the back two are against a wall no camera gets behind.
  if (high) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new Mesh(
          new BoxGeometry(0.03, 0.03, 0.03),
          materials.metal,
        );
        corner.position.set(
          DEPTH / 2 - 0.012,
          FOOT_H + HEIGHT / 2 + (sy * (HEIGHT - 0.03)) / 2,
          (sz * (WIDTH - 0.03)) / 2,
        );
        group.add(corner);
      }
    }
  }

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const foot = new Mesh(
        new CylinderGeometry(0.018, 0.018, FOOT_H, high ? 8 : 4),
        materials.rubber,
      );
      foot.position.set(
        (sx * (DEPTH - 0.06)) / 2,
        FOOT_H / 2,
        (sz * (WIDTH - 0.08)) / 2,
      );
      group.add(foot);
    }
  }

  return group;
}

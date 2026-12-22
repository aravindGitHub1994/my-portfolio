// Ivy's feather (ADR-016 §6): a wand clipped to the window latch, a string, and
// a bunch of feathers at paw height in front of her perch. `catPlay.ts` swings
// it. Placed from the perch and the window, so moving either moves the toy.

import { CylinderGeometry, Group, Mesh, SphereGeometry, Vector3 } from "three";
import type { RoomBuilderOptions } from "./materials";
import { CAT_PERCHES } from "./catTree";
import { WINDOW } from "./room";
import { capsuleBetween } from "./limb";

const PERCH = CAT_PERCHES[CAT_PERCHES.length - 1];
/** The feathers, from the cat's seat: ahead toward the glass, up, and a little
 *  to the side the camera sees. */
const AHEAD = 0.186;
const UP = 0.198;
const ASIDE = 0.05;
export const TOY_STRING = 0.36;

/** Where the string is tied: the wand's tip. World space. */
export const TOY_PIVOT = new Vector3(
  PERCH.x + AHEAD,
  PERCH.y + UP + TOY_STRING,
  PERCH.z + ASIDE,
);

export function buildCatToy({ detail, materials }: RoomBuilderOptions): Group {
  const group = new Group();
  group.name = "catToy";
  const segs = detail === "high" ? 7 : 5;

  // The latch, on the upright glazing bar.
  const latch = new Vector3(WINDOW.x - 0.03, WINDOW.y + 0.02, WINDOW.z);
  const wand = capsuleBetween(latch, TOY_PIVOT, 0.0045, materials.wood, segs);
  group.add(wand);

  const swing = new Group();
  swing.name = "catToySwing";
  swing.position.copy(TOY_PIVOT);
  const string = new Mesh(
    new CylinderGeometry(0.0014, 0.0014, TOY_STRING, 4),
    materials.sisal,
  );
  string.position.y = -TOY_STRING / 2;
  swing.add(string);

  // Three feathers splayed from the knot.
  const feathers = [
    [materials.catCream, 0, 0],
    [materials.catGinger, 0.5, 0.3],
    [materials.catCream, -0.45, -0.35],
  ] as const;
  for (const [material, tiltX, tiltZ] of feathers) {
    const hang = new Group();
    hang.position.y = -TOY_STRING;
    hang.rotation.set(tiltX, 0, tiltZ);
    const feather = new Mesh(new SphereGeometry(0.5, segs, segs), material);
    feather.scale.set(0.02, 0.075, 0.007);
    feather.position.y = -0.03;
    hang.add(feather);
    swing.add(hang);
  }
  group.add(swing);
  return group;
}

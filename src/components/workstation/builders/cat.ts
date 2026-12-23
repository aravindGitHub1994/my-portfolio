// The cats (plan-0010 §5.1, ADR-013 §8) — Nimbus and Ivy, sitting on the
// tree looking out of the window. Local origin at the base of the haunches,
// facing -Z; `RoomScene` yaws each one toward the glass.
//
// They rest as *loaves*: a cat sitting with its legs tucked is one rounded
// mass, a head and a tail, and from across the room that silhouette is the
// whole read. **Since ADR-016 §6 the legs are really there**, four jointed ones
// folded up inside the body, because Ivy bats at a toy and both of them leave
// at the end. Folded, the limbs are hidden outright (`catLimb` meshes start
// invisible), so a resting cat looks and costs what it did before; only the
// front paws show, exactly where they always were.
//
// Joints, all found by name with the cat's index: `catNeck`, then
// `catHip{n}{F|B}{R|L}` and, inside each, `catKnee{n}{F|B}{R|L}`. Lengths are
// fixed here and only rotations animate, the arm rig's rule (ADR-013 §1).
//
// **Coats are matched to the reference photographs** (`assets-src/personal/`,
// untracked and unshipped — ADR-013 §9). Nimbus is a ginger with a cream
// muzzle, chest and paws. Ivy is a dilute calico: grey body, cream underside,
// and a ginger patch over one side of her face, which is the marking that
// makes her recognisable rather than just "the grey one".
//
// The tail hangs off a named pivot per cat — `tail0` / `tail1` — with a
// second `tailTip{n}` inside it, and each ear is `catEar{n}{R,L}`. 5.2
// (`catIdle.ts`) rotates them on slow incommensurate sines; nothing here
// animates, and the rest angles below are what it treats as zero.

import {
  CapsuleGeometry,
  ConeGeometry,
  Group,
  Mesh,
  SphereGeometry,
  Vector3,
} from "three";
import { capsuleBetween, twoBoneElbow } from "./limb";
import { keepRest } from "../scene/grownModel";
import { mulberry32 } from "@/lib/prng";
import type { RoomBuilderOptions } from "./materials";

export type CatName = "nimbus" | "ivy";

export interface CatOptions extends RoomBuilderOptions {
  cat: CatName;
  /** 0 or 1 — only used to name the tail pivots, so 5.2 has two fixed
   *  names to find rather than having to guess at traversal order. */
  index: 0 | 1;
}

/** Overall scale per cat. Nimbus is the younger, smaller one in the
 *  photographs; the size difference is most of what tells them apart in
 *  silhouette, before any colour reads at all. */
const SCALE: Record<CatName, number> = { nimbus: 0.82, ivy: 1 };

const BODY_R = 0.085;
const BODY_LEN = 0.1;
const HEAD_R = 0.062;

/** Leg bones, in the cat's own unscaled space. */
export const CAT_UPPER = 0.068;
export const CAT_LOWER = 0.074;
export interface CatLeg {
  hip: Vector3;
  paw: Vector3;
  /** Which way the joint points: elbows back, knees forward. */
  bend: Vector3;
}
export type CatLegs = Record<"F" | "B", CatLeg>;

/** Where each leg hangs from, and where its paw rests in the loaf. +X side;
 *  the other mirrors. The front paw is the one that shows. The Blender models
 *  sit on their own (`catModel.ts`). */
export const CAT_LEGS: CatLegs = {
  F: {
    // At the chest and not the belly: from lower down a raised front paw came
    // out of the bottom of the loaf and read as a back one.
    hip: new Vector3(0.047, 0.138, -0.072),
    paw: new Vector3(BODY_R * 0.42, BODY_R * 0.32, -BODY_R * 0.95),
    bend: new Vector3(0, -0.2, 1),
  },
  B: {
    hip: new Vector3(BODY_R * 0.55, BODY_R + 0.005, BODY_R * 0.25),
    paw: new Vector3(BODY_R * 0.55, BODY_R * 0.4, BODY_R * 0.1),
    bend: new Vector3(0, 0.1, -1),
  },
};
/** Neck pivot, at the back of the jaw, so a turn swings the face. */
const NECK = new Vector3(0, BODY_R + 0.098, -BODY_R * 0.5);

export function buildCat({ seed, detail, materials, cat, index }: CatOptions): Group {
  const group = new Group();
  group.name = `cat_${cat}`;
  const rnd = mulberry32(seed ^ (cat === "nimbus" ? 0x4e494d42 : 0x49565921));
  // Deliberately coarse. A cat is ten rounded lumps, and at full sphere
  // tessellation the pair outweighed the entire rest of the room — desk,
  // CRT, tower, chair and all — by more than two to one. These are
  // background animals seen from across a room at dusk; the silhouette is
  // the whole read, and the silhouette survives this.
  const segs = detail === "high" ? 12 : 6;
  const capSegs = detail === "high" ? 5 : 3;

  const coat = cat === "nimbus" ? materials.catGinger : materials.catGrey;

  // Haunches: a capsule on its side, the widest part of a sitting cat.
  const body = new Mesh(
    new CapsuleGeometry(BODY_R, BODY_LEN, capSegs, segs),
    coat,
  );
  body.name = `catBody${index}`;
  body.rotation.z = Math.PI / 2;
  body.position.set(0, BODY_R + 0.01, 0);
  group.add(body);

  // Chest, rising toward the head and lighter on both cats.
  const chest = new Mesh(new SphereGeometry(BODY_R * 0.78, segs, segs), materials.catCream);
  chest.name = `catChest${index}`;
  chest.position.set(0, BODY_R + 0.055, -BODY_R * 0.62);
  chest.scale.set(0.85, 1.05, 0.85);
  group.add(chest);

  // Everything on the head hangs from the neck, so it all turns together.
  const neck = new Group();
  neck.name = `catNeck${index}`;
  neck.position.copy(NECK);
  group.add(neck);
  const headY = BODY_R + 0.135 - NECK.y;
  const headZ = -BODY_R * 0.72 - NECK.z;
  const head = new Mesh(new SphereGeometry(HEAD_R, segs, segs), coat);
  head.name = `catHead${index}`;
  head.position.set(0, headY, headZ);
  // Slightly flattened — both cats are Persian-ish in the photographs.
  head.scale.set(1, 0.94, 0.92);
  neck.add(head);

  // Muzzle: the pale wedge that stops the head reading as a ball.
  const muzzle = new Mesh(new SphereGeometry(HEAD_R * 0.5, segs, segs), materials.catCream);
  muzzle.position.set(0, headY - HEAD_R * 0.3, headZ - HEAD_R * 0.72);
  muzzle.scale.set(1.1, 0.7, 0.8);
  neck.add(muzzle);

  // Ivy's ginger cheek patch — the dilute-calico marking. Asymmetric on
  // purpose: it is on one side of her face in every photograph.
  if (cat === "ivy") {
    const patch = new Mesh(new SphereGeometry(HEAD_R * 0.52, segs, segs), materials.catGinger);
    patch.position.set(HEAD_R * 0.5, headY + HEAD_R * 0.16, headZ - HEAD_R * 0.36);
    patch.scale.set(0.7, 0.85, 0.8);
    neck.add(patch);
  }

  // Ears. Cones rather than anything cleverer — at this size an ear is a
  // triangle, and a triangle is what a cone gives you from any angle.
  // Named for the same reason the tail pivots are: 5.2's flick needs to find
  // one ear, not guess at traversal order.
  for (const side of [1, -1]) {
    const ear = new Mesh(new ConeGeometry(HEAD_R * 0.36, HEAD_R * 0.62, 4), coat);
    ear.name = `catEar${index}${side === 1 ? "R" : "L"}`;
    ear.position.set(
      side * HEAD_R * 0.56,
      headY + HEAD_R * 0.78,
      headZ + HEAD_R * 0.1,
    );
    ear.rotation.set(0.12, Math.PI / 4, side * 0.28);
    neck.add(ear);
  }

  // Legs. Authored in pivot-local space, so with every joint at identity each
  // paw lands exactly where the loaf's paws always were.
  const limbSegs = detail === "high" ? 8 : 5;
  for (const end of ["F", "B"] as const) {
    for (const side of [1, -1]) {
      const suffix = `${index}${end}${side === 1 ? "R" : "L"}`;
      const at = (v: Vector3) => new Vector3(v.x * side, v.y, v.z);
      const { hip, paw, bend } = CAT_LEGS[end];
      const hipAt = at(hip);
      const pawAt = at(paw);
      const kneeAt = twoBoneElbow(hipAt, pawAt, CAT_UPPER, CAT_LOWER, bend);

      const hipPivot = new Group();
      hipPivot.name = `catHip${suffix}`;
      hipPivot.position.copy(hipAt);
      const kneePivot = new Group();
      kneePivot.name = `catKnee${suffix}`;
      kneePivot.position.subVectors(kneeAt, hipAt);
      hipPivot.add(kneePivot);

      const zero = new Vector3();
      const upper = capsuleBetween(
        zero,
        kneePivot.position,
        end === "F" ? 0.019 : 0.026,
        coat,
        limbSegs,
      );
      const shin = new Vector3().subVectors(pawAt, kneeAt);
      const lower = capsuleBetween(zero, shin, 0.015, coat, limbSegs);
      for (const limb of [upper, lower]) {
        limb.name = `catLimb${suffix}`;
        limb.visible = false;
      }

      const foot = new Mesh(
        new CapsuleGeometry(BODY_R * 0.22, BODY_R * 0.34, capSegs, segs),
        materials.catCream,
      );
      foot.name = `catPaw${suffix}`;
      foot.rotation.x = Math.PI / 2;
      foot.position.copy(shin);
      // The back paws are under the haunches in a loaf and nobody sees them.
      foot.visible = end === "F";

      hipPivot.add(upper);
      kneePivot.add(lower, foot);
      group.add(hipPivot);
    }
  }

  // Tail: a pivot at the haunch, a second inside it, so 5.2 can drive a
  // curve rather than a rigid stick. Seeded rest angles so the two cats do
  // not start in the same pose even before anything animates them.
  const tail = new Group();
  tail.name = `tail${index}`;
  tail.position.set(0, BODY_R * 0.85, BODY_LEN * 0.5 + BODY_R * 0.55);
  tail.rotation.x = -0.5 - rnd() * 0.35;

  const tailLen = 0.13;
  const upper = new Mesh(
    new CapsuleGeometry(BODY_R * 0.2, tailLen, capSegs, segs),
    coat,
  );
  upper.rotation.x = Math.PI / 2;
  upper.position.z = tailLen * 0.5;
  tail.add(upper);

  const tip = new Group();
  tip.name = `tailTip${index}`;
  tip.position.z = tailLen;
  tip.rotation.x = 0.35 + rnd() * 0.3;
  const lower = new Mesh(
    new CapsuleGeometry(BODY_R * 0.16, tailLen * 0.85, capSegs, segs),
    coat,
  );
  lower.rotation.x = Math.PI / 2;
  lower.position.z = tailLen * 0.42;
  tip.add(lower);
  tail.add(tip);
  group.add(tail);

  // So a model can be put on in the middle of a movement.
  keepRest(group);
  group.scale.setScalar(SCALE[cat]);
  return group;
}

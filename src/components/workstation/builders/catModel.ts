// The cats' Blender bodies (ADR-018), worn over the joints `cat.ts` builds.
//
// The joints, and everything that moves them, stay the code's. A file from
// `scripts/blender/build_cats.py` holds each piece of skin and the joint it
// hangs from, plus the coat as bare strands: root, three bends, normal, colour.
// `grownModel.ts` grows the coat from those.
//
// **If a file does not arrive, the code-built cats simply stay.** The low tier
// never asks for one.

import {
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type Object3D,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  CAT_LEGS,
  CAT_LOWER,
  CAT_UPPER,
  type CatLegs,
  type CatName,
} from "./cat";
import type { CatWalk } from "./catLeave";
import { createCatTail, type CatTail } from "./catTail";
import { twoBoneElbow } from "./limb";
import {
  coatMaterial,
  growPart,
  settle,
  skinShadow,
  type ModelFile,
  type Part,
} from "../scene/grownModel";

/** What differs from the loaf once a model is on. **The leg and tail numbers are
 *  `build_cats.py`'s, and must match it.** */
interface Sitting {
  legs: CatLegs;
  rise: Vector3;
  /** The middle of the tail, root to tip. */
  tail: Vector3[];
  walk: CatWalk;
}

const TAIL_LIFT = 0.115;
/** `A` and `B` in `build_cats.py`; Nimbus is the narrower cat. */
const tailLine = (narrow: number) =>
  [
    [0.03, 0.036, 0.105],
    [0.085, 0.032, 0.112],
    [0.118, 0.028, 0.08],
    [0.128, 0.026, 0.04],
    [0.128, 0.025, 0],
    [0.116, 0.024, -0.034],
    [0.096, 0.022, -0.06],
  ].map(([x, y, z]) => new Vector3(x * narrow, y, z));
export const SITTING: Record<CatName, Sitting> = {
  nimbus: {
    legs: {
      F: {
        hip: new Vector3(0.03, 0.134, -0.062),
        paw: new Vector3(0.028, 0.019, -0.054),
        bend: CAT_LEGS.F.bend,
      },
      B: CAT_LEGS.B,
    },
    // He already sits up; further and his planted paw leaves the ground.
    rise: new Vector3(0, 0.014, -0.004),
    tail: tailLine(0.95),
    walk: {
      up: 0.85,
      across: 0.72,
      along: 1.3,
      tail: new Vector3(-0.0285, TAIL_LIFT, 0.05),
    },
  },
  ivy: {
    legs: {
      F: {
        hip: new Vector3(0.047, 0.138, -0.072),
        paw: new Vector3(0.0357, 0.019, -0.0808),
        bend: CAT_LEGS.F.bend,
      },
      B: CAT_LEGS.B,
    },
    rise: new Vector3(0, 0.022, -0.008),
    tail: tailLine(1),
    walk: {
      up: 0.85,
      across: 0.68,
      along: 1.2,
      tail: new Vector3(-0.03, TAIL_LIFT, 0.04),
    },
  },
};

export interface WornCat {
  tail: CatTail;
  takeOff(): void;
}

/** Put a model on a code-built cat. */
export function wearCat(
  cat: Object3D,
  who: CatName,
  index: 0 | 1,
  file: ModelFile,
): WornCat {
  const find = (name: string) => {
    const found = cat.getObjectByName(name);
    if (!found) throw new Error(`[cats] ${name} is missing`);
    return found;
  };
  settle(cat);

  // The joints move to where this model's are.
  const { legs, tail: line } = SITTING[who];
  for (const end of ["F", "B"] as const) {
    for (const side of [1, -1]) {
      const name = `${index}${end}${side === 1 ? "R" : "L"}`;
      const at = (p: Vector3) => new Vector3(p.x * side, p.y, p.z);
      const hip = at(legs[end].hip);
      const paw = at(legs[end].paw);
      const bend = legs[end].bend;
      const knee = twoBoneElbow(hip, paw, CAT_UPPER, CAT_LOWER, bend);
      find(`catHip${name}`).position.copy(hip);
      find(`catKnee${name}`).position.subVectors(knee, hip);
      find(`catPaw${name}`).position.subVectors(paw, knee);
    }
  }
  const root = find(`tail${index}`);
  root.position.copy(line[0]);
  root.rotation.set(0, 0, 0);
  // Only its rotation is used from here on: `catTail.ts` reads the idle off it.
  const tip = find(`tailTip${index}`);
  tip.rotation.set(0, 0, 0);
  cat.updateMatrixWorld(true);

  const bare: { mesh: Mesh; mask: number }[] = [];
  cat.traverse((o) => {
    if (o instanceof Mesh) bare.push({ mesh: o, mask: o.layers.mask });
  });
  for (const { mesh } of bare) mesh.layers.disableAll();

  const coat = coatMaterial();
  const eye = new MeshStandardMaterial({ vertexColors: true, roughness: 0.12 });
  const worn: Mesh[] = [];
  const toCat = cat.matrixWorld.clone().invert();
  const parts = file.note.parts as Part[];
  const isTail = (part: Part) => part.joint.startsWith("tail");
  for (const part of parts) {
    if (isTail(part)) continue;
    let joint = part.kind === "sitting" ? cat : find(part.joint);
    // A folded limb shows and hides with the code-built one it replaces.
    if (part.kind === "limb")
      joint = joint.children.find((o) => o.name.startsWith("catLimb")) ?? joint;
    const mesh = new Mesh(growPart(file, part), part.kind === "eye" ? eye : coat);
    mesh.name = part.kind === "sitting" ? `catSitting${index}` : "catWorn";
    // Skins are written in the cat's space; this undoes the joint's.
    mesh.matrix.copy(new Matrix4().multiplyMatrices(toCat, joint.matrixWorld).invert());
    mesh.matrixAutoUpdate = false;
    skinShadow(mesh, part.kind === "eye" ? 0 : part.indices);
    joint.add(mesh);
    worn.push(mesh);
  }

  // Modelled in two pieces, worn as one skin over one chain.
  const pieces = parts.filter(isTail).map((part) => growPart(file, part));
  const skin = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  const tail = createCatTail(
    skin,
    coat,
    line,
    root,
    tip,
    new Matrix4().multiplyMatrices(toCat, root.matrixWorld).invert(),
  );
  tail.mesh.name = "catWorn";
  // Its two skins have their coats between them, so it is all or nothing.
  tail.mesh.castShadow = true;
  tail.mesh.receiveShadow = true;

  return {
    tail,
    takeOff() {
      tail.dispose();
      for (const mesh of worn) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      coat.dispose();
      eye.dispose();
      for (const { mesh, mask } of bare) mesh.layers.mask = mask;
      settle(cat);
    },
  };
}

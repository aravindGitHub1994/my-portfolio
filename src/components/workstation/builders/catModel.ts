// The cats' Blender bodies (ADR-018), worn over the joints `cat.ts` builds.
//
// The joints, and everything that moves them, stay the code's. A body is one skin
// that bends between them, with two shapes: as the cat sits, and as it stands up to
// leave. The file says where each joint is; `catSkin.ts` reads it and grows the coat.
//
// **If a file does not arrive, the code-built cats simply stay.** The low tier
// never asks for one.

import {
  BufferAttribute,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
  type Bone,
  type Object3D,
} from "three";
import { CAT_LEGS, CAT_LOWER, CAT_UPPER, type CatLegs, type CatName } from "./cat";
import {
  BODY_UP,
  CHEST_SHIFT,
  ELBOW_BACK,
  KNEE_FORWARD,
  PAW_Y,
  STAND_HIP,
  type CatWalk,
} from "./catLeave";
import { growCat, type CatFile, type CatShape } from "./catSkin";
import { createCatTail, type CatTail } from "./catTail";
import { aimLimb, limbRest, twoBoneElbow } from "./limb";
import { coatMaterial, settle, skinShadow } from "../scene/grownModel";

/** How far each lifts to wash or to bat. They already sit up on their front legs;
 *  further, and the planted paw leaves the ground. */
const RISES: Record<CatName, Vector3> = {
  nimbus: new Vector3(0, 0.014, -0.004),
  ivy: new Vector3(0, 0.018, -0.006),
};

/** Room enough for the cat in any pose, tail and all, so it is only skipped when it
 *  is really out of the shot. */
const REACH = new Sphere(new Vector3(0, 0.15, 0), 0.5);

export interface WornCat {
  tail: CatTail;
  legs: CatLegs;
  rise: Vector3;
  walk: CatWalk;
  /** 0 sitting, 1 on its feet. */
  stand(amount: number): void;
  takeOff(): void;
}

/** Put a model on a code-built cat. */
export function wearCat(
  cat: Object3D,
  who: CatName,
  index: 0 | 1,
  file: CatFile,
): WornCat {
  const find = (name: string) => {
    const found = cat.getObjectByName(name);
    if (!found) throw new Error(`[cats] ${name} is missing`);
    return found;
  };
  settle(cat);

  // The joints move to where this body's are.
  const places = file.note.cat;
  const at = (p: readonly [number, number, number]) => new Vector3(...p);
  const legs: CatLegs = {
    F: { hip: at(places.front[0]), paw: at(places.front[1]), bend: CAT_LEGS.F.bend },
    B: { hip: at(places.hind[0]), paw: at(places.hind[1]), bend: CAT_LEGS.B.bend },
  };
  const limbs = (["F", "B"] as const).flatMap((end) =>
    [1, -1].map((side) => {
      const name = `${index}${end}${side === 1 ? "R" : "L"}`;
      const mirror = (p: Vector3) => new Vector3(p.x * side, p.y, p.z);
      const hipAt = mirror(legs[end].hip);
      const pawAt = mirror(legs[end].paw);
      const kneeAt = twoBoneElbow(hipAt, pawAt, CAT_UPPER, CAT_LOWER, legs[end].bend);
      const hip = find(`catHip${name}`);
      const knee = find(`catKnee${name}`);
      const paw = find(`catPaw${name}`);
      hip.position.copy(hipAt);
      knee.position.subVectors(kneeAt, hipAt);
      paw.position.subVectors(pawAt, kneeAt);
      return { hip, knee, paw, end, side, rest: limbRest(hipAt, kneeAt, pawAt) };
    }),
  );
  const neck = find(`catNeck${index}`);
  neck.position.copy(at(places.neck));
  for (const side of [1, -1])
    find(`catEar${index}${side === 1 ? "R" : "L"}`).position
      .set(places.ear[0] * side, places.ear[1], places.ear[2])
      .sub(neck.position);
  const line = places.tail.map(at);
  const root = find(`tail${index}`);
  root.position.copy(line[0]);
  root.rotation.set(0, 0, 0);
  // Only its rotation is used from here on: `catTail.ts` reads the idle off it.
  const tip = find(`tailTip${index}`);
  tip.rotation.set(0, 0, 0);
  // The body has a standing shape of its own, so nothing is stretched to make one.
  const walk: CatWalk = {
    up: 1,
    across: 1,
    along: 1,
    tail: at(places.tailStands),
    neck: at(places.neckStands),
  };

  const bare: { mesh: Mesh; mask: number }[] = [];
  cat.traverse((o) => {
    if (o instanceof Mesh) bare.push({ mesh: o, mask: o.layers.mask });
  });
  for (const { mesh } of bare) mesh.layers.disableAll();

  /** Where each joint is now, in the cat's own space. */
  const toCat = new Matrix4();
  const whereabouts = (joints: Object3D[]) => {
    cat.updateMatrixWorld(true);
    toCat.copy(cat.matrixWorld).invert();
    return joints.map((o) => new Matrix4().multiplyMatrices(toCat, o.matrixWorld));
  };

  /** How each joint is carried from sitting to standing as `catLeave.ts` stands it. */
  const standUp = (joints: Object3D[], sitting: Matrix4[]) => {
    const body = find(`catBody${index}`);
    const chest = find(`catChest${index}`);
    const moved = [body, chest, neck, ...limbs.flatMap((l) => [l.hip, l.knee, l.paw])];
    const kept = moved.map((o) => ({
      o,
      position: o.position.clone(),
      quaternion: o.quaternion.clone(),
    }));
    body.position.y += BODY_UP;
    chest.position.add(CHEST_SHIFT);
    neck.position.add(walk.neck!);
    const reach = new Vector3();
    for (const { hip, knee, paw, end, side, rest } of limbs) {
      const home = STAND_HIP[end];
      hip.position.set(home.x * side, home.y, home.z);
      reach.set(home.x * side, PAW_Y, home.z).sub(hip.position);
      const bend = end === "F" ? ELBOW_BACK : KNEE_FORWARD;
      aimLimb(rest, reach, bend, hip.quaternion, knee.quaternion);
      paw.quaternion.premultiply(
        new Quaternion().copy(hip.quaternion).multiply(knee.quaternion).invert(),
      );
    }
    const carried = whereabouts(joints).map((now, k) =>
      now.multiply(sitting[k].clone().invert()),
    );
    for (const { o, position, quaternion } of kept) {
      o.position.copy(position);
      o.quaternion.copy(quaternion);
    }
    return carried;
  };

  const coat = coatMaterial();
  const eye = new MeshStandardMaterial({ vertexColors: true, roughness: 0.12 });
  const worn: Mesh[] = [];
  const parts = Object.fromEntries(file.note.parts.map((part) => [part.name, part]));

  const { geometry, standing } = growCat(file, parts.body);
  // The code's cat 0 and cat 1 share joint names but for the number.
  const joints = parts.body.bones!.map((name) =>
    find(name.replace(/^(cat[A-Z][a-z]+)/, `$1${index}`)),
  );
  const sitting = whereabouts(joints);
  if (standing) addStanding(geometry, standing, standUp(joints, sitting));
  const body = new SkinnedMesh(geometry, coat);
  body.name = "catWorn";
  body.bind(
    new Skeleton(joints as Bone[], sitting.map((m) => m.clone().invert())),
    new Matrix4(),
  );
  body.boundingSphere = REACH.clone();
  skinShadow(body, parts.body.indices);
  cat.add(body);
  worn.push(body);

  cat.updateMatrixWorld(true);
  toCat.copy(cat.matrixWorld).invert();
  const inside = (joint: Object3D) =>
    new Matrix4().multiplyMatrices(toCat, joint.matrixWorld).invert();

  const eyes = new Mesh(growCat(file, parts.eyes).geometry, eye);
  eyes.name = "catWorn";
  eyes.matrix.copy(inside(neck));
  eyes.matrixAutoUpdate = false;
  eyes.receiveShadow = true;
  neck.add(eyes);
  worn.push(eyes);

  const tail = createCatTail(
    growCat(file, parts.tail).geometry,
    coat,
    line,
    root,
    tip,
    inside(root),
  );
  tail.mesh.name = "catWorn";
  skinShadow(tail.mesh, parts.tail.indices);

  return {
    tail,
    legs,
    rise: RISES[who],
    walk,
    stand(amount) {
      if (body.morphTargetInfluences) body.morphTargetInfluences[0] = amount;
    },
    takeOff() {
      tail.dispose();
      for (const mesh of worn) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      body.skeleton.dispose();
      coat.dispose();
      eye.dispose();
      for (const { mesh, mask } of bare) mesh.layers.mask = mask;
      settle(cat);
    },
  };
}

/** Give a sitting skin its standing shape: for each point, how far it must go so that,
 *  once its joints have carried it, it is where the standing body has it. */
function addStanding(
  geometry: SkinnedMesh["geometry"],
  standing: CatShape,
  carried: Matrix4[],
): void {
  const sit = geometry.getAttribute("position").array;
  const lit = geometry.getAttribute("normal").array;
  const joint = geometry.getAttribute("skinIndex").array;
  const share = geometry.getAttribute("skinWeight").array;
  const points = standing.points;
  const facing = standing.facing;
  const m = new Matrix4();
  const p = new Vector3();
  for (let i = 0; i < points.length / 3; i++) {
    m.elements.fill(0);
    for (let k = 0; k < 4; k++) {
      const w = share[i * 4 + k] / 255;
      if (w === 0) continue;
      const from = carried[joint[i * 4 + k]].elements;
      for (let e = 0; e < 16; e++) m.elements[e] += from[e] * w;
    }
    m.invert();
    const o = i * 3;
    p.fromArray(points, o).applyMatrix4(m);
    points[o] = p.x - sit[o];
    points[o + 1] = p.y - sit[o + 1];
    points[o + 2] = p.z - sit[o + 2];
    p.fromArray(facing, o).transformDirection(m);
    facing[o] = p.x - lit[o];
    facing[o + 1] = p.y - lit[o + 1];
    facing[o + 2] = p.z - lit[o + 2];
  }
  geometry.morphAttributes.position = [new BufferAttribute(points, 3)];
  geometry.morphAttributes.normal = [new BufferAttribute(facing, 3)];
  geometry.morphTargetsRelative = true;
}

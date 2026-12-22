// Two-bone limbs for the cats (ADR-016 §6): a capsule between two joints, and
// where the middle joint goes. Creation-time only; nothing here is called from
// a frame loop.

import {
  CapsuleGeometry,
  Mesh,
  Quaternion,
  Vector3,
  type Material,
} from "three";

const UP = new Vector3(0, 1, 0);

export function capsuleBetween(
  a: Vector3,
  b: Vector3,
  radius: number,
  material: Material,
  segments: number,
): Mesh {
  const along = new Vector3().subVectors(b, a);
  const mesh = new Mesh(
    new CapsuleGeometry(radius, along.length(), 2, segments),
    material,
  );
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, along.normalize());
  return mesh;
}

/** The elbow or knee of a limb from `root` to `end`, bent toward `bend`. An
 *  `end` out of reach is treated as the furthest the limb can stretch. */
export function twoBoneElbow(
  root: Vector3,
  end: Vector3,
  upper: number,
  lower: number,
  bend: Vector3,
): Vector3 {
  const along = new Vector3().subVectors(end, root);
  const reach = Math.min(
    Math.max(along.length(), Math.abs(upper - lower) + 1e-4),
    upper + lower - 1e-4,
  );
  along.normalize();
  const x = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  const y = Math.sqrt(Math.max(upper * upper - x * x, 0));
  const side = bend.clone().addScaledVector(along, -bend.dot(along)).normalize();
  return root.clone().addScaledVector(along, x).addScaledVector(side, y);
}

/** Joint rotations that carry a limb's paw from where it was authored to
 *  `end`, given its rest joints. */
export function solveLimb(
  root: Vector3,
  restElbow: Vector3,
  restEnd: Vector3,
  end: Vector3,
  bend: Vector3,
): { hip: Quaternion; knee: Quaternion } {
  const upperRest = new Vector3().subVectors(restElbow, root);
  const lowerRest = new Vector3().subVectors(restEnd, restElbow);
  const elbow = twoBoneElbow(
    root,
    end,
    upperRest.length(),
    lowerRest.length(),
    bend,
  );
  const hip = new Quaternion().setFromUnitVectors(
    upperRest.normalize(),
    new Vector3().subVectors(elbow, root).normalize(),
  );
  const lower = new Vector3()
    .subVectors(end, elbow)
    .normalize()
    .applyQuaternion(hip.clone().invert());
  const knee = new Quaternion().setFromUnitVectors(lowerRest.normalize(), lower);
  return { hip, knee };
}

/** A limb's rest shape, from its joints: what `aimLimb` turns away from. */
export interface LimbRest {
  upper: number;
  lower: number;
  upperDir: Vector3;
  lowerDir: Vector3;
}

export function limbRest(root: Vector3, elbow: Vector3, end: Vector3): LimbRest {
  const upperDir = new Vector3().subVectors(elbow, root);
  const lowerDir = new Vector3().subVectors(end, elbow);
  return {
    upper: upperDir.length(),
    lower: lowerDir.length(),
    upperDir: upperDir.clone().normalize(),
    lowerDir: lowerDir.clone().normalize(),
  };
}

const along = new Vector3();
const side = new Vector3();
const first = new Vector3();
const second = new Vector3();
const undo = new Quaternion();

/** The frame-loop version of `solveLimb`: writes the two joints and allocates
 *  nothing. `reach` is from the limb's root to where its end should be. */
export function aimLimb(
  rest: LimbRest,
  reach: Vector3,
  bend: Vector3,
  hip: Quaternion,
  knee: Quaternion,
): void {
  const { upper, lower } = rest;
  const length = Math.min(
    Math.max(reach.length(), Math.abs(upper - lower) + 1e-4),
    upper + lower - 1e-4,
  );
  along.copy(reach).normalize();
  const x = (upper * upper - lower * lower + length * length) / (2 * length);
  const y = Math.sqrt(Math.max(upper * upper - x * x, 0));
  side.copy(bend).addScaledVector(along, -bend.dot(along)).normalize();
  first.copy(along).multiplyScalar(x).addScaledVector(side, y);
  second.copy(along).multiplyScalar(length).sub(first).normalize();
  hip.setFromUnitVectors(rest.upperDir, first.normalize());
  second.applyQuaternion(undo.copy(hip).invert());
  knee.setFromUnitVectors(rest.lowerDir, second);
}

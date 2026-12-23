// A tail that bends (ADR-018). The code-built cats' is two stiff pieces, which
// can only swing; a model's is one skin over a chain of bones, so a wave can run
// down it from root to tip.
//
// Sitting, it lies curled as it was modelled, and `catIdle.ts`'s slow sway of
// `tail` and `tailTip` is spread along the bones. Walking, it uncurls, trails
// behind, and the wave makes an S of it.

import {
  Bone,
  BufferAttribute,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from "three";

export interface CatTail {
  mesh: SkinnedMesh;
  /** `walking` is 0 sitting, 1 on the move. Allocates nothing. */
  bend(elapsed: number, walking: number): void;
  dispose(): void;
}

/** One slow beat of the wave, how far each bone trails the last, and how wide it
 *  turns at the root and more at every bone after. Subtle: they are only leaving. */
const WAVE_HZ = 0.75;
const LAG = 0.95;
const TURN = 0.07;
const TURN_MORE = 0.09;
/** The line it is carried in: nearly level at the root, sweeping up to the tip.
 *  Negative is up, for a tail that points behind. */
const CARRY = [0.42, 0.4, 0.22, -0.08, -0.38, -0.6];

const UP = new Vector3(0, 1, 0);
const ACROSS = new Vector3(1, 0, 0);

/** Which two bones each vertex follows, by where along `line` it is nearest. */
function weigh(geometry: BufferGeometry, line: Vector3[]): void {
  const at = geometry.getAttribute("position");
  const bones = line.length - 1;
  const index = new Uint8Array(at.count * 4);
  const weight = new Float32Array(at.count * 4);
  const p = new Vector3();
  const a = new Vector3();
  const d = new Vector3();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    let best = Infinity;
    let bone = 0;
    let along = 0;
    for (let k = 0; k < bones; k++) {
      d.subVectors(line[k + 1], line[k]);
      const t = Math.min(
        Math.max(a.subVectors(p, line[k]).dot(d) / d.lengthSq(), 0),
        1,
      );
      const off = a.addScaledVector(d, -t).lengthSq();
      if (off < best) {
        best = off;
        bone = k;
        along = t;
      }
    }
    // Shared with the nearer neighbour, half and half at the joint itself.
    const next = Math.min(Math.max(along < 0.5 ? bone - 1 : bone + 1, 0), bones - 1);
    const share = next === bone ? 0 : Math.abs(along - 0.5);
    index[i * 4] = bone;
    index[i * 4 + 1] = next;
    weight[i * 4] = 1 - share;
    weight[i * 4 + 1] = share;
  }
  geometry.setAttribute("skinIndex", new BufferAttribute(index, 4));
  geometry.setAttribute("skinWeight", new BufferAttribute(weight, 4));
}

/**
 * `line` is the tail's middle in the cat's own space, root first. `mesh.matrix`
 * must already undo `root`'s place in it, and world matrices be up to date.
 */
export function createCatTail(
  geometry: BufferGeometry,
  material: Material,
  line: Vector3[],
  root: Object3D,
  tip: Object3D,
  toRoot: SkinnedMesh["matrix"],
): CatTail {
  weigh(geometry, line);
  const mesh = new SkinnedMesh(geometry, material);
  mesh.matrix.copy(toRoot);
  mesh.matrixAutoUpdate = false;
  // Its bounds are the curled tail's, and it does not stay there.
  mesh.frustumCulled = false;

  const bones = line.slice(0, -1).map((at, k) => {
    const bone = new Bone();
    if (k > 0) bone.position.subVectors(at, line[k - 1]);
    return bone;
  });
  bones.forEach((bone, k) => (k === 0 ? root : bones[k - 1]).add(bone));
  root.add(mesh);
  root.updateMatrixWorld(true);
  const skeleton = new Skeleton(bones);
  mesh.bind(skeleton);

  /** The turn that lays each bone straight out behind, and never the long way
   *  round from the one before. */
  let last = 0;
  const straight = bones.map((_, k) => {
    const x = line[k + 1].x - line[k].x;
    const z = line[k + 1].z - line[k].z;
    let turn = -Math.atan2(x, z);
    while (turn - last > Math.PI) turn -= Math.PI * 2;
    while (turn - last < -Math.PI) turn += Math.PI * 2;
    last = turn;
    return turn;
  });

  const facing = bones.map(() => new Quaternion());
  const pitch = new Quaternion();
  const undo = new Quaternion();

  return {
    mesh,
    bend(elapsed, walking) {
      const beat = elapsed * WAVE_HZ * Math.PI * 2;
      const sit = 1 - walking;
      for (let k = 0; k < bones.length; k++) {
        // The far half carries the idle's sway, and only ever lifts off what it
        // lies on.
        const far = Math.max(k - 2, 0) / (bones.length - 3);
        const yaw =
          straight[k] * walking +
          Math.sin(beat - k * LAG) * (TURN + TURN_MORE * k) * walking +
          tip.rotation.y * far * sit;
        const lift =
          CARRY[k] * walking + Math.max(tip.rotation.x, 0) * far * sit;
        facing[k]
          .setFromAxisAngle(UP, yaw)
          .premultiply(pitch.setFromAxisAngle(ACROSS, lift));
        bones[k].quaternion.copy(facing[k]);
        if (k > 0)
          bones[k].quaternion.premultiply(undo.copy(facing[k - 1]).invert());
      }
    },
    dispose() {
      mesh.removeFromParent();
      bones[0].removeFromParent();
      geometry.dispose();
      skeleton.dispose();
    },
  };
}

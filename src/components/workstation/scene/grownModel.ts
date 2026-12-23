// Loads the Blender models and grows them (ADR-018). `scripts/blender/kit.py`
// writes the files: skins, and coats as bare strands of root, three bends,
// normal and colour. Grown here, because grown they are several times the size.

import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Matrix4,
  type Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  type Object3D,
} from "three";

export interface Part {
  joint: string;
  /** What it is made of, or how it is worn: the wearer's own words. */
  kind: string;
  verts: number;
  indices: number;
  strands: number;
  width: number;
  /** Where each list starts, in the order `growPart` reads them. */
  at: number[];
  /** Where its places on a drawing start, if it wears one. */
  uv?: number;
  /** A skin that bends: the joints it hangs from, then where each point's four
   *  joints and four shares start. */
  bones?: string[];
  skin?: [number, number];
  /** How far each point goes when his eyes shut, in `step`s. */
  shut?: { at: number; step: number };
}

/** Curls: bent lines, drawn as thin tubes. */
export interface Curls {
  joint: string;
  kind: "curls";
  count: number;
  points: number;
  radius: number;
  /** Set when a line is a start and then steps, which packs into half the room. */
  stepped?: 1;
  at: number[];
}

/** How the left hand holds the mug: the wrist and the hand in the mug's space, and
 *  how far each finger joint turns from typing to holding. */
export interface Grip {
  wrist: [number, number, number];
  hand: [number, number, number, number];
  turns: Record<string, [number, number, number, number]>;
}

export interface ModelFile {
  note: {
    point: number;
    bend: number;
    step?: number;
    /** Joints the skin needs and the code does not build: name, parent, place. */
    joints?: [string, string, [number, number, number]][];
    grip?: Grip;
    parts: (Part | Curls)[];
  };
  bytes: ArrayBuffer;
  start: number;
}

export async function loadModel(
  name: string,
  signal: AbortSignal,
): Promise<ModelFile> {
  const response = await fetch(`/models/${name}.bin`, { signal });
  if (!response.ok || !response.body)
    throw new Error(`${name}: ${response.status}`);
  const bytes = await new Response(
    response.body.pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
  const long = new DataView(bytes).getUint32(0, true);
  const note = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, long)));
  return { note, bytes, start: 4 + long };
}

/** Skin and coat as one geometry, so a piece costs one draw, or just one of them
 *  where the two are made of different stuff. */
export function growPart(
  file: ModelFile,
  part: Part,
  only?: "skin" | "coat",
): BufferGeometry {
  const { bytes, start, note } = file;
  const { width, at } = part;
  const verts = only === "coat" ? 0 : part.verts;
  const indices = only === "coat" ? 0 : part.indices;
  const strands = only === "skin" ? 0 : part.strands;
  const from = (i: number) => start + at[i];
  const P = new Int16Array(bytes, from(0), verts * 3);
  const N = new Int8Array(bytes, from(1), verts * 3);
  const C = new Uint8Array(bytes, from(2), verts * 3);
  const I = new Uint16Array(bytes, from(3), indices);
  const roots = new Int16Array(bytes, from(4), strands * 3);
  const bends = new Int8Array(bytes, from(5), strands * 9);
  const lean = new Int8Array(bytes, from(6), strands * 3);
  const tint = new Uint8Array(bytes, from(7), strands * 3);

  const total = verts + strands * 7;
  const position = new Float32Array(total * 3);
  const normal = new Int8Array(total * 3);
  const color = new Uint16Array(total * 3);
  const index = new Uint32Array(indices + strands * 15);
  // Stored as square roots, which keeps the dark coats from banding.
  const linear = (v: number) => (v / 255) * (v / 255) * 65535;

  for (let i = 0; i < verts * 3; i++) {
    position[i] = P[i] * note.point;
    normal[i] = N[i];
    color[i] = linear(C[i]);
  }
  index.set(I);

  const q = new Vector3();
  const n = new Vector3();
  const d = new Vector3();
  const side = new Vector3();
  let v = verts;
  let t = indices;
  const put = (s: number, across: number, shade: number, lift: number) => {
    const o = v * 3;
    position[o] = q.x + side.x * across;
    position[o + 1] = q.y + side.y * across;
    position[o + 2] = q.z + side.z * across;
    // Leaning a little to one side, or the coat shades as one smooth lump.
    const glint = ((s % 7) - 3) * 0.1;
    d.copy(n).addScaledVector(side, glint / width).normalize();
    normal[o] = d.x * 127;
    normal[o + 1] = d.y * 127;
    normal[o + 2] = d.z * 127;
    for (let k = 0; k < 3; k++)
      color[o + k] = Math.min(linear(tint[s * 3 + k]) * shade + lift, 65535);
    v++;
  };
  for (let s = 0; s < strands; s++) {
    const r = s * 3;
    const b = s * 9;
    n.set(lean[r], lean[r + 1], lean[r + 2]).normalize();
    d.set(bends[b], bends[b + 1], bends[b + 2]);
    side.crossVectors(n, d).normalize().multiplyScalar(width);
    q.set(roots[r], roots[r + 1], roots[r + 2]).multiplyScalar(note.point);
    const base = v;
    q.addScaledVector(n, -0.0015);
    put(s, -1, 0.62, 0);
    put(s, 1, 0.62, 0);
    q.addScaledVector(n, 0.0015);
    for (let k = 0; k < 3; k++) {
      q.x += bends[b + k * 3] * note.bend;
      q.y += bends[b + k * 3 + 1] * note.bend;
      q.z += bends[b + k * 3 + 2] * note.bend;
      if (k === 2) {
        put(s, 0, 1.12, 1500);
        break;
      }
      const w = k === 0 ? 0.95 : 0.65;
      put(s, -w, k === 0 ? 0.9 : 1, 0);
      put(s, w, k === 0 ? 0.9 : 1, 0);
    }
    for (const step of [0, 3, 1, 0, 2, 3, 2, 5, 3, 2, 4, 5, 4, 6, 5])
      index[t++] = base + step;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("normal", new BufferAttribute(normal, 3, true));
  geometry.setAttribute("color", new BufferAttribute(color, 3, true));
  geometry.setIndex(new BufferAttribute(index, 1));
  if (part.uv !== undefined && !strands)
    geometry.setAttribute(
      "uv",
      new BufferAttribute(new Float32Array(bytes, start + part.uv, verts * 2), 2),
    );
  if (part.skin && !strands) {
    geometry.setAttribute(
      "skinIndex",
      new BufferAttribute(new Uint8Array(bytes, start + part.skin[0], verts * 4), 4),
    );
    geometry.setAttribute(
      "skinWeight",
      new BufferAttribute(new Uint8Array(bytes, start + part.skin[1], verts * 4), 4, true),
    );
  }
  if (part.shut && !strands) {
    const { at: from, step } = part.shut;
    const moves = new Int8Array(bytes, start + from, verts * 3);
    geometry.morphAttributes.position = [
      new BufferAttribute(Float32Array.from(moves, (v) => v * step), 3),
    ];
    geometry.morphTargetsRelative = true;
  }
  // The skin comes first in the list, which is what `skinShadow` relies on.
  geometry.userData.skin = indices;
  return geometry;
}

/** Cast a shadow from the skin alone. The coat's is the same shape, and drawing
 *  every strand a second time to find that out was most of what a model cost. */
export function skinShadow(mesh: Mesh, skin: number): void {
  mesh.castShadow = skin > 0;
  mesh.receiveShadow = true;
  const { geometry } = mesh;
  mesh.onBeforeShadow = () => geometry.setDrawRange(0, skin);
  mesh.onAfterShadow = () => geometry.setDrawRange(0, Infinity);
}

export function coatMaterial(roughness = 0.95, glow = 0.02): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness,
    side: DoubleSide,
  });
  // A strand is lit as the coat it lies in, whichever way its blade faces. Left
  // to turn its back, every second one goes black.
  material.onBeforeCompile = (shader) => {
    // And it holds a trace of light of its own, as fur does, or the markings are
    // lost in a room this dark.
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <normal_fragment_begin>",
        "vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;",
      )
      .replace(
        "#include <emissivemap_fragment>",
        `totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(3)};`,
      );
  };
  material.customProgramCacheKey = () => `coat${glow}`;
  return material;
}

interface Rest {
  position: Vector3;
  quaternion: Quaternion;
  scale: Vector3;
  visible: boolean;
}

/** Remember how everything under `root` was built, for `settle` and `restIn`. */
export function keepRest(root: Object3D): void {
  root.traverse((o) => {
    if (o !== root) keepOne(o);
  });
}

/** Remember `o` as it is now as how it was built. */
export function keepOne(o: Object3D): void {
  o.userData.rest = {
    position: o.position.clone(),
    quaternion: o.quaternion.clone(),
    scale: o.scale.clone(),
    visible: o.visible,
  } satisfies Rest;
}

/** Where `joint` was built, in `root`'s space, whatever it is doing now. */
export function restIn(root: Object3D, joint: Object3D): Matrix4 {
  const out = new Matrix4();
  const step = new Matrix4();
  for (let o: Object3D | null = joint; o && o !== root; o = o.parent) {
    const rest = o.userData.rest as Rest | undefined;
    if (rest) step.compose(rest.position, rest.quaternion, rest.scale);
    else step.compose(o.position, o.quaternion, o.scale);
    out.premultiply(step);
  }
  return out;
}

/** Put everything back as it was built. */
export function settle(root: Object3D): void {
  root.traverse((o) => {
    const rest = o.userData.rest as Rest | undefined;
    if (!rest) return;
    o.position.copy(rest.position);
    o.quaternion.copy(rest.quaternion);
    o.scale.copy(rest.scale);
    o.visible = rest.visible;
  });
}

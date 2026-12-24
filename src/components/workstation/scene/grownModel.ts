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
import { mulberry32 } from "@/lib/prng";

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
  /** Hairs to grow from each one kept, and how far about it, metres. */
  each?: number;
  spread?: number;
  /** How far each point goes when his eyes shut, in `step`s. */
  shut?: { at: number; step: number };
}

/** Locks of hair: the middle of each, from which `growLocks` grows its strands. */
export interface Locks {
  joint: string;
  kind: "curls" | "beard";
  locks: number;
  points: number;
  /** Starts, steps, colours, then how many strands, how wide, and how thick. */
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
    /** Set when a skin's lists hold steps from one point to the next, and its
     *  triangles count back from the newest point: it packs far smaller. */
    stepped?: 1;
    /** Joints the skin needs and the code does not build: name, parent, place. */
    joints?: [string, string, [number, number, number]][];
    grip?: Grip;
    parts: (Part | Locks)[];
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

/** Steps back into places, `size` numbers to a point. The list's own type does the
 *  wrapping. A copy: the file may be worn again. */
function addUp<T extends Int8Array | Uint8Array | Int16Array>(steps: T, size: number): T {
  const out = steps.slice() as T;
  for (let i = size; i < out.length; i++) out[i] += out[i - size];
  return out;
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
  const kept = only === "skin" ? 0 : part.strands;
  const each = part.each ?? 1;
  const strands = kept * each;
  const from = (i: number) => start + at[i];
  const sum = note.stepped ? addUp : <T,>(list: T) => list;
  const P = sum(new Int16Array(bytes, from(0), verts * 3), 3);
  const N = sum(new Int8Array(bytes, from(1), verts * 3), 3);
  const C = sum(new Uint8Array(bytes, from(2), verts * 3), 3);
  let I = new Uint16Array(bytes, from(3), indices);
  if (note.stepped) {
    let newest = 0;
    I = I.map((back) => (back === 0 ? newest++ : newest - back));
  }
  const roots = new Int16Array(bytes, from(4), kept * 3);
  const bends = new Int8Array(bytes, from(5), kept * 9);
  const lean = new Int8Array(bytes, from(6), kept * 3);
  const tint = new Uint8Array(bytes, from(7), kept * 3);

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
  const lay = new Vector3();
  let tone = 1;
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
      color[o + k] = Math.min(linear(tint[s * 3 + k]) * shade * tone + lift, 65535);
    v++;
  };
  const rnd = mulberry32(0x68616972);
  for (let hair = 0; hair < strands; hair++) {
    const s = Math.floor(hair / each);
    const r = s * 3;
    const b = s * 9;
    // One hair kept stands for a tuft: the others start near it and lie much as it does.
    const astray = hair % each === 0 ? 0 : (part.spread ?? 0);
    const long = astray ? 0.75 + rnd() * 0.4 : 1;
    const aside = (rnd() - 0.5) * (astray ? 0.7 : 0);
    tone = astray ? 0.78 + rnd() * 0.5 : 1;
    n.set(lean[r], lean[r + 1], lean[r + 2]).normalize();
    d.set(bends[b], bends[b + 1], bends[b + 2]);
    side.crossVectors(n, d).normalize();
    q.set(roots[r], roots[r + 1], roots[r + 2]).multiplyScalar(note.point);
    if (astray) {
      const angle = rnd() * Math.PI * 2;
      const far = Math.sqrt(rnd()) * astray;
      q.addScaledVector(side, Math.cos(angle) * far);
      q.addScaledVector(d.normalize(), Math.sin(angle) * far);
    }
    lay.copy(side).multiplyScalar(aside);
    side.multiplyScalar(width);
    const base = v;
    q.addScaledVector(n, -0.0015);
    put(s, -1, 0.62, 0);
    put(s, 1, 0.62, 0);
    q.addScaledVector(n, 0.0015);
    for (let k = 0; k < 3; k++) {
      d.set(bends[b + k * 3], bends[b + k * 3 + 1], bends[b + k * 3 + 2]);
      q.addScaledVector(d, note.bend * long);
      q.addScaledVector(lay, d.length() * note.bend * long);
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
      new BufferAttribute(
        Float32Array.from(
          sum(new Int16Array(bytes, start + part.uv, verts * 2), 2),
          (n) => n / 8192,
        ),
        2,
      ),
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
    const moves = sum(new Int8Array(bytes, start + from, verts * 3), 3);
    geometry.morphAttributes.position = [
      new BufferAttribute(Float32Array.from(moves, (v) => v * step), 3),
    ];
    geometry.morphTargetsRelative = true;
  }
  // The skin comes first in the list, which is what `skinShadow` relies on.
  geometry.userData.skin = indices;
  return geometry;
}

/**
 * Locks of hair, each grown from the one line down its middle. The strands lie side
 * by side the whole way, which is what makes a curl smooth, and thin out at its end.
 *
 * A strand is a ribbon two points wide, shaded as the lock and the head it lies on:
 * lit as the thread it is, a head of hair breaks up into sparkle.
 */
export function growLocks(
  file: ModelFile,
  part: Locks,
  /** Moves a point out of the way of something worn. */
  tuck?: (point: Vector3) => void,
): BufferGeometry {
  const { bytes, start, note } = file;
  const { locks, points, at } = part;
  const starts = new Int16Array(bytes, start + at[0], locks * 3);
  const steps = new Int8Array(bytes, start + at[1], locks * (points - 1) * 3);
  const tints = new Uint8Array(bytes, start + at[2], locks * 3);
  const sizes = new Uint8Array(bytes, start + at[3], locks * 3);
  let strands = 0;
  for (let l = 0; l < locks; l++) strands += sizes[l * 3];

  const position = new Float32Array(strands * points * 6);
  const normal = new Int8Array(strands * points * 6);
  const color = new Uint16Array(strands * points * 6);
  const index = new Uint32Array(strands * (points - 1) * 6);
  const rnd = mulberry32(0x6c6f636b);
  const bell = () => (rnd() + rnd() + rnd() - 1.5) * 1.1;
  const line = Array.from({ length: points }, () => new Vector3());
  const across = Array.from({ length: points }, () => new Vector3());
  const over = Array.from({ length: points }, () => new Vector3());
  const along = new Vector3();
  const q = new Vector3();
  const out = new Vector3();
  const flat = new Vector3();
  let o = 0;
  let t = 0;
  for (let l = 0; l < locks; l++) {
    line[0].fromArray(starts, l * 3).multiplyScalar(note.point);
    for (let i = 1; i < points; i++)
      line[i]
        .fromArray(steps, (l * (points - 1) + i - 1) * 3)
        .multiplyScalar(note.step ?? 0)
        .add(line[i - 1]);
    // Two directions square to the line, carried along it without twisting.
    for (let i = 0; i < points; i++) {
      along
        .subVectors(line[Math.min(i + 1, points - 1)], line[Math.max(i - 1, 0)])
        .normalize();
      if (i === 0) across[0].set(along.y, along.z, along.x);
      else across[i].copy(across[i - 1]);
      across[i].addScaledVector(along, -across[i].dot(along)).normalize();
      over[i].crossVectors(along, across[i]);
    }
    const count = sizes[l * 3];
    const wide = sizes[l * 3 + 1] / 50000;
    const thick = sizes[l * 3 + 2] / 200000;
    for (let s = 0; s < count; s++) {
      const u = bell();
      const w = bell();
      const end = 0.76 + rnd() * 0.24;
      const wave = rnd() * 6.28;
      const tone = 0.76 + rnd() * 0.5;
      const first = o / 3;
      for (let i = 0; i < points; i++) {
        const share = (i / (points - 1)) * end;
        const f = share * (points - 1);
        const k = Math.min(Math.floor(f), points - 2);
        const spread =
          wide *
          (0.42 + 0.62 * Math.sin(Math.min(share * 1.25, 1) * 1.95)) *
          (1 - 0.72 * Math.max((share - 0.6) / 0.4, 0) ** 1.5);
        const a = u * spread + wide * 0.22 * Math.sin(wave + share * 5);
        const b = w * spread + wide * 0.2 * Math.sin(wave * 1.7 + share * 4);
        q.lerpVectors(line[k], line[k + 1], f - k)
          .addScaledVector(across[k], a)
          .addScaledVector(over[k], b);
        tuck?.(q);
        // Out from the head, and round the lock.
        out
          .set(q.x, q.y - HEAD_Y, q.z)
          .normalize()
          .multiplyScalar(0.8)
          .addScaledVector(across[k], (a / wide) * 0.75)
          .addScaledVector(over[k], (b / wide) * 0.75)
          .normalize();
        along.subVectors(line[k + 1], line[k]).normalize();
        flat.crossVectors(along, out).normalize();
        const half = thick * (1 - 0.65 * share * share);
        // Dark at the root, full by the middle, lighter where the sun gets at it.
        const shade =
          tone *
          (0.24 +
            0.76 * Math.min(Math.max((share - 0.03) / 0.37, 0), 1) +
            0.26 * Math.max((share - 0.5) * 2, 0));
        for (const edge of [-half, half]) {
          position[o] = q.x + flat.x * edge;
          position[o + 1] = q.y + flat.y * edge;
          position[o + 2] = q.z + flat.z * edge;
          for (let c = 0; c < 3; c++) {
            normal[o + c] = out.getComponent(c) * 127;
            color[o + c] = Math.min((tints[l * 3 + c] / 255) ** 2 * 65535 * shade, 65535);
          }
          o += 3;
        }
        if (i === points - 1) continue;
        const p = first + i * 2;
        index[t++] = p;
        index[t++] = p + 1;
        index[t++] = p + 3;
        index[t++] = p;
        index[t++] = p + 3;
        index[t++] = p + 2;
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("normal", new BufferAttribute(normal, 3, true));
  geometry.setAttribute("color", new BufferAttribute(color, 3, true));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}
/** The middle of his skull, head-local. */
const HEAD_Y = 0.11;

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

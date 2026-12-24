// Reads and grows the cats' light bodies (ADR-018). `scripts/blender/room_cats.py`
// writes the files.
//
// A body is one skin with two shapes: as the cat sits, and as it stands. The coat
// is a few thousand hairs, each kept as the triangle it grows from, where on it,
// and three bends as it lies standing. Growing them here keeps the file small, and
// growing them on both shapes is what lets the coat go with the body.

import { BufferAttribute, BufferGeometry, Vector3 } from "three";
import { mulberry32 } from "@/lib/prng";

type Place = [number, number, number];

export interface CatPart {
  name: "body" | "tail" | "eyes";
  kind: "coat" | "eye";
  verts: number;
  indices: number;
  /** Where each list starts. */
  at: number;
  stand?: number;
  color: number;
  index: number;
  bones?: string[];
  joint?: number;
  share?: number;
  hairs?: number;
  host?: number;
  spot?: number;
  bends?: number;
}

export interface CatFile {
  note: {
    point: number;
    bend: number;
    /** Every joint's place, in the cat's own space, for its right side. */
    cat: {
      front: [Place, Place];
      hind: [Place, Place];
      neck: Place;
      ear: Place;
      tail: Place[];
      neckStands: Place;
      tailStands: Place;
    };
    parts: CatPart[];
  };
  bytes: ArrayBuffer;
  start: number;
}

export async function loadCat(name: string, signal: AbortSignal): Promise<CatFile> {
  const response = await fetch(`/models/${name}.bin`, { signal });
  if (!response.ok || !response.body) throw new Error(`${name}: ${response.status}`);
  const bytes = await new Response(
    response.body.pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
  const long = new DataView(bytes).getUint32(0, true);
  const note = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, long)));
  return { note, bytes, start: 4 + long };
}

/** Hairs drawn for each one kept. */
const TUFT = 3;
/** Points in a drawn hair: two at the root, two at each bend, one at the tip. */
const HAIR = 7;
const HAIR_FACES = [0, 3, 1, 0, 2, 3, 2, 5, 3, 2, 4, 5, 4, 6, 5];

/** Steps back into places. The list's own type does the wrapping. */
function addUp<T extends Uint8Array | Uint16Array | Int16Array>(steps: T, size: number): T {
  const out = steps.slice() as T;
  for (let i = size; i < out.length; i++) out[i] += out[i - size];
  return out;
}

function shade(points: Float32Array, index: ArrayLike<number>): Float32Array {
  const out = new Float32Array(points.length);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (let i = 0; i < index.length; i += 3) {
    a.fromArray(points, index[i] * 3);
    b.fromArray(points, index[i + 1] * 3).sub(a);
    c.fromArray(points, index[i + 2] * 3).sub(a);
    b.cross(c);
    for (let k = 0; k < 3; k++) {
      const o = index[i + k] * 3;
      out[o] += b.x;
      out[o + 1] += b.y;
      out[o + 2] += b.z;
    }
  }
  for (let o = 0; o < out.length; o += 3)
    a.fromArray(out, o).normalize().toArray(out, o);
  return out;
}

/** One shape of a part: its points, and which way each faces. */
export interface CatShape {
  points: Float32Array;
  facing: Float32Array;
}

export interface GrownCat {
  geometry: BufferGeometry;
  /** Standing, for a part that has both shapes. */
  standing: CatShape | null;
}

/** Three directions at a spot on a triangle: along it, across it, and out of it. */
class Spot {
  readonly at = new Vector3();
  readonly out = new Vector3();
  readonly along = new Vector3();
  readonly across = new Vector3();
  private readonly v = new Vector3();

  set(shape: CatShape, tri: ArrayLike<number>, t: number, share: readonly number[]): this {
    this.at.set(0, 0, 0);
    this.out.set(0, 0, 0);
    for (let k = 0; k < 3; k++) {
      const o = tri[t * 3 + k] * 3;
      this.at.addScaledVector(this.v.fromArray(shape.points, o), share[k]);
      this.out.addScaledVector(this.v.fromArray(shape.facing, o), share[k]);
    }
    this.out.normalize();
    this.along
      .fromArray(shape.points, tri[t * 3 + 1] * 3)
      .sub(this.v.fromArray(shape.points, tri[t * 3] * 3));
    this.along.addScaledVector(this.out, -this.along.dot(this.out)).normalize();
    this.across.crossVectors(this.out, this.along);
    return this;
  }

  /** The direction `d` has here, had it been `d` at the spot `from`. */
  carry(d: Vector3, from: Spot, into: Vector3): Vector3 {
    const x = d.dot(from.along);
    const y = d.dot(from.across);
    const z = d.dot(from.out);
    return into
      .set(0, 0, 0)
      .addScaledVector(this.along, x)
      .addScaledVector(this.across, y)
      .addScaledVector(this.out, z);
  }
}

export function growCat(file: CatFile, part: CatPart): GrownCat {
  const { bytes, start, note } = file;
  const { verts, indices } = part;
  const kept = part.hairs ?? 0;
  const hairs = kept * TUFT;
  const total = verts + hairs * HAIR;

  let newest = 0;
  const skin = Array.from(new Uint16Array(bytes, start + part.index, indices), (back) =>
    back === 0 ? newest++ : newest - back,
  );
  const read = (from: number): CatShape => {
    const points = Float32Array.from(
      addUp(new Int16Array(bytes, start + from, verts * 3), 3),
      (v) => v * note.point,
    );
    return { points, facing: shade(points, skin) };
  };
  const sit = read(part.at);
  const stand = part.stand === undefined ? null : read(part.stand);
  const tint = addUp(new Uint8Array(bytes, start + part.color, verts * 3), 3);

  const grown = (from: CatShape): CatShape => {
    const points = new Float32Array(total * 3);
    const facing = new Float32Array(total * 3);
    points.set(from.points);
    facing.set(from.facing);
    return { points, facing };
  };
  const sitting = grown(sit);
  const standing = stand && part.bones ? grown(stand) : null;
  const color = new Uint16Array(total * 3);
  const index = new Uint32Array(indices + hairs * HAIR_FACES.length);
  index.set(skin);
  // Kept as square roots, which stops the dark coats from banding.
  for (let i = 0; i < verts * 3; i++) color[i] = (tint[i] / 255) ** 2 * 65535;

  let joint: Uint8Array | null = null;
  let share: Uint8Array | null = null;
  if (part.bones && part.joint !== undefined && part.share !== undefined) {
    joint = new Uint8Array(total * 4);
    share = new Uint8Array(total * 4);
    joint.set(new Uint8Array(bytes, start + part.joint, verts * 4));
    share.set(new Uint8Array(bytes, start + part.share, verts * 4));
  }

  if (kept) {
    const host = addUp(new Uint16Array(bytes, start + part.host!, kept), 1);
    const spot = new Uint8Array(bytes, start + part.spot!, kept * 2);
    const bends = new Int8Array(bytes, start + part.bends!, kept * 9);
    const rnd = mulberry32(0x68616972);
    const groomed = new Spot();
    const here = new Spot();
    const bend = [new Vector3(), new Vector3(), new Vector3()];
    const q = new Vector3();
    const d = new Vector3();
    const side = new Vector3();
    const lit = new Vector3();
    let t = indices;

    for (let hair = 0; hair < hairs; hair++) {
      const s = Math.floor(hair / TUFT);
      const first = hair % TUFT === 0;
      const tri = host[s];
      // The rest of a tuft starts elsewhere on the triangle and lies much as it does.
      let a = first ? spot[s * 2] / 255 : rnd();
      let b = first ? spot[s * 2 + 1] / 255 : rnd();
      if (a + b > 1) {
        a = 1 - a;
        b = 1 - b;
      }
      const shares = [1 - a - b, a, b] as const;
      const long = first ? 1 : 0.72 + rnd() * 0.42;
      const astray = first ? 0 : (rnd() - 0.5) * 0.5;
      const tone = 0.82 + rnd() * 0.36;
      const glint = (rnd() - 0.5) * 0.7;
      // A drawn hair stands for many: wide where the coat is long, fine on the face.
      let length = 0;
      for (let k = 0; k < 3; k++) {
        const o = s * 9 + k * 3;
        bend[k].set(bends[o], bends[o + 1], bends[o + 2]).multiplyScalar(note.bend * long);
        length += bend[k].length();
      }
      const width = 0.00042 + Math.min(length, 0.055) * 0.021;
      const v = verts + hair * HAIR;

      // Groomed standing, so that is the shape its bends are measured against.
      groomed.set(stand ?? sit, skin, tri, shares);
      for (const into of [sitting, standing]) {
        if (!into) continue;
        here.set(into === sitting ? sit : stand!, skin, tri, shares);
        q.copy(here.at).addScaledVector(here.out, -0.0015);
        here.carry(bend[0], groomed, d);
        side.crossVectors(here.out, d).normalize();
        lit.copy(here.out).addScaledVector(side, glint).normalize();
        const put = (n: number, across: number) => {
          const o = (v + n) * 3;
          into.points[o] = q.x + side.x * across * width;
          // Nothing hangs through what the cat sits on.
          into.points[o + 1] = Math.max(q.y + side.y * across * width, 0.0012);
          into.points[o + 2] = q.z + side.z * across * width;
          lit.toArray(into.facing, o);
        };
        put(0, -1);
        put(1, 1);
        q.addScaledVector(here.out, 0.0015);
        for (let k = 0; k < 3; k++) {
          here.carry(bend[k], groomed, d);
          q.add(d).addScaledVector(side, d.length() * astray);
          if (k === 2) put(6, 0);
          else {
            put(2 + k * 2, k ? -0.65 : -0.95);
            put(3 + k * 2, k ? 0.65 : 0.95);
          }
        }
      }

      for (let n = 0; n < HAIR; n++) {
        const o = (v + n) * 3;
        // Dark at the root, where the coat shades itself, and pale at the tip.
        const depth = n < 2 ? 0.55 : n < 4 ? 0.88 : n < 6 ? 1 : 1.14;
        for (let c = 0; c < 3; c++) {
          let mixed = 0;
          for (let k = 0; k < 3; k++) mixed += color[skin[tri * 3 + k] * 3 + c] * shares[k];
          color[o + c] = Math.min(mixed * depth * tone, 65535);
        }
        if (joint && share) {
          // With the nearest corner of its triangle.
          const corner = skin[tri * 3 + (a > b ? (a > shares[0] ? 1 : 0) : b > shares[0] ? 2 : 0)] * 4;
          for (let k = 0; k < 4; k++) {
            joint[(v + n) * 4 + k] = joint[corner + k];
            share[(v + n) * 4 + k] = share[corner + k];
          }
        }
      }
      for (const n of HAIR_FACES) index[t++] = v + n;
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(sitting.points, 3));
  geometry.setAttribute("normal", new BufferAttribute(sitting.facing, 3));
  geometry.setAttribute("color", new BufferAttribute(color, 3, true));
  geometry.setIndex(new BufferAttribute(index, 1));
  if (joint && share) {
    geometry.setAttribute("skinIndex", new BufferAttribute(joint, 4));
    geometry.setAttribute("skinWeight", new BufferAttribute(share, 4, true));
  }
  return { geometry, standing };
}

// Over-ear headphones (ADR-017 §5): a white padded band, silver rounded-square
// cups on dark cushions, and a clear oval over the parts inside. Modelled after
// the owner's reference photograph, without its brand mark.
//
// Head-local, like everything on the neck pivot, so they turn and nod with him.
// The band is worn IN the hair: `buildHair` presses the curls under it flat
// (`combForHeadphones`), and the ones either side stand up past it.

import {
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Material,
} from "three";
import type { BuilderOptions } from "./buildBody";

/** Midpoint between the ears, where the band's plane pivots. */
const EARS = new Vector3(0, 0.105, 0.012);
/** The band leans this far forward of straight up. */
const LEAN = -0.09;
/** Band centre line, an ellipse round `EARS`. */
const BAND_X = 0.133;
const BAND_Y = 0.142;
const BAND_W = 0.027;
const BAND_T = 0.011;
/** The padded sleeves at its ends are a little wider and thicker. */
const SLEEVE_W = 0.032;
const SLEEVE_T = 0.015;
/** Angles from straight up. */
const BAND_END = 0.82;
const SLEEVE_FROM = 0.74;
const SLEEVE_TO = 1.2;

/** Cup size, and where its faces are from the middle of the head. Its lower edge
 *  stays above the ear lobe, so that the hoops hang clear below it. */
const CUP_W = 0.07;
const CUP_H = 0.076;
const CUP_Y = 0.004;
const CUSHION_IN = 0.093;
const CUP_IN = 0.119;
const CUP_OUT = 0.136;

/** Angles off the band's plane: under it, and near enough to lean into it. */
const UNDER = 0.2;
const BESIDE = 0.36;

/**
 * Makes room in the hair for one curl, given its direction from the skull's
 * centre. A curl beside the band is moved off it (in place); the return value
 * is how tall it may stand, 1 being untouched.
 */
export function combForHeadphones(dir: Vector3): number {
  // Round the cups the hair is pressed to the head.
  if (
    Math.abs(dir.x) > 0.6 &&
    Math.abs(dir.z) < 0.68 &&
    dir.y < 0.68
  )
    return PRESSED;
  if (dir.y < 0.05) return 1;
  const c = Math.cos(LEAN);
  const s = Math.sin(LEAN);
  const off = dir.z * c - dir.y * s;
  if (Math.abs(off) < UNDER) return PRESSED;
  if (Math.abs(off) < BESIDE) {
    const by = Math.sign(off) * BESIDE - off;
    dir.z += by * c;
    dir.y -= by * s;
    dir.normalize();
  }
  return 1;
}
const PRESSED = 0.3;

/**
 * Bends one point of a curl to pass under the band, in place, and only as far as
 * it must: hair fills the space up to the band and stands free either side of it.
 * `narrow` is how far the headphones are drawn in across the head.
 */
export function tuckUnderBand(p: Vector3, narrow: number): void {
  const c = Math.cos(LEAN);
  const s = Math.sin(LEAN);
  const x = p.x / narrow;
  const y = (p.y - EARS.y) * c + (p.z - EARS.z) * s;
  const z = (p.z - EARS.z) * c - (p.y - EARS.y) * s;
  if (y < 0 || Math.abs(z) > SLEEVE_W / 2 + 0.003) return;
  const inside = SLEEVE_T / 2 + 0.002;
  const out = Math.hypot(x / (BAND_X - inside), y / (BAND_Y - inside));
  if (out <= 1) return;
  p.set(
    (x / out) * narrow,
    EARS.y + (y / out) * c - z * s,
    EARS.z + (y / out) * s + z * c,
  );
}

/** A padded strap along the band's ellipse, with rounded ends. */
function strap(
  from: number,
  to: number,
  width: number,
  thickness: number,
  steps: number,
  sides: number,
): BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  const cap = width * 0.35;
  const arc = (to - from) * BAND_Y;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = from + (to - from) * t;
    // Down to nothing over the last few millimetres at either end.
    const end = Math.min((Math.min(t, 1 - t) * arc) / cap, 1);
    const full = Math.sqrt(Math.max(1 - (1 - end) ** 2, 0));
    const cx = Math.sin(a) * BAND_X;
    const cy = Math.cos(a) * BAND_Y;
    // Outward from the ellipse, which is not quite outward from its centre.
    const nx = Math.sin(a) * BAND_Y;
    const ny = Math.cos(a) * BAND_X;
    const n = Math.hypot(nx, ny);
    for (let j = 0; j < sides; j++) {
      const b = (j / sides) * Math.PI * 2;
      const c = Math.cos(b);
      const s = Math.sin(b);
      // A squared-off oval: flat faces, soft edges.
      const across = Math.sign(c) * Math.abs(c) ** 0.55 * (width / 2) * full;
      const out = Math.sign(s) * Math.abs(s) ** 0.75 * (thickness / 2) * full;
      positions.push(cx + (nx / n) * out, cy + (ny / n) * out, across);
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j;
      const b = i * sides + ((j + 1) % sides);
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A rounded square, extruded from `from` to `to` with softened edges. */
function slab(
  w: number,
  h: number,
  corner: number,
  from: number,
  to: number,
  bevel: number,
  curve: number,
): ExtrudeGeometry {
  const x = w / 2 - bevel;
  const y = h / 2 - bevel;
  const r = corner;
  const shape = new Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y);
  shape.quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r);
  shape.quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y);
  shape.quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r);
  shape.quadraticCurveTo(-x, -y, -x + r, -y);
  const geometry = new ExtrudeGeometry(shape, {
    depth: to - from - bevel * 2,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: curve > 4 ? 3 : 1,
    curveSegments: curve,
  });
  geometry.translate(0, 0, from + bevel);
  return geometry;
}

export function buildHeadphones({
  detail,
  material,
  palette,
}: BuilderOptions): Group {
  const high = detail === "high";
  const group = new Group();
  group.name = "headphones";
  group.position.copy(EARS);

  const white = palette?.headband ?? material;
  const silver = palette?.cup ?? material;
  const dark = palette?.cushion ?? material;
  const works = palette?.cupWorks ?? material;
  const clear = palette?.cupCover ?? material;
  const add = (to: Group, geometry: BufferGeometry, m: Material) => {
    const mesh = new Mesh(geometry, m);
    to.add(mesh);
    return mesh;
  };

  const band = new Group();
  band.rotation.x = LEAN;
  group.add(band);
  const sides = high ? 16 : 8;
  add(band, strap(-BAND_END, BAND_END, BAND_W, BAND_T, high ? 36 : 14, sides), white);

  for (const side of [1, -1]) {
    add(
      band,
      side === 1
        ? strap(SLEEVE_FROM, SLEEVE_TO, SLEEVE_W, SLEEVE_T, high ? 18 : 8, sides)
        : strap(-SLEEVE_TO, -SLEEVE_FROM, SLEEVE_W, SLEEVE_T, high ? 18 : 8, sides),
      white,
    );

    // The dark arm from the sleeve down to the cup.
    const top = new Vector3(
      Math.sin(SLEEVE_TO - 0.06) * BAND_X * side,
      Math.cos(SLEEVE_TO - 0.06) * BAND_Y,
      0,
    ).applyAxisAngle(new Vector3(1, 0, 0), LEAN);
    const foot = new Vector3((CUP_OUT - 0.003) * side, CUP_Y + CUP_H * 0.44, 0);
    const along = foot.clone().sub(top);
    const arm = add(
      group,
      new CylinderGeometry(0.0036, 0.0036, along.length(), high ? 10 : 6),
      dark,
    );
    arm.position.copy(top).addScaledVector(along, 0.5);
    arm.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), along.normalize());

    // The cup, built facing +Z and turned to face away from the ear.
    const cup = new Group();
    cup.position.y = CUP_Y;
    cup.rotation.y = (Math.PI / 2) * side;
    group.add(cup);
    const curve = high ? 8 : 3;
    add(cup, slab(CUP_W * 0.9, CUP_H * 0.92, 0.02, CUSHION_IN, CUP_IN + 0.002, 0.006, curve), dark);
    add(cup, slab(CUP_W, CUP_H, 0.017, CUP_IN, CUP_OUT, 0.0035, curve), silver);

    // The oval: a tray of parts under a clear cover.
    const oval = new Group();
    oval.position.z = CUP_OUT;
    oval.rotation.z = -0.12 * side;
    oval.scale.set(0.76, 1, 1);
    cup.add(oval);
    const round = high ? 32 : 14;
    const disc = (r: number, depth: number, z: number, m: Material, x = 0, y = 0) => {
      const mesh = add(oval, new CylinderGeometry(r, r, depth, round), m);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(x, y, z);
      return mesh;
    };
    disc(0.0315, 0.0016, 0.0006, works);
    if (high) {
      // Two drivers on a plate, a dial and some screws.
      disc(0.0078, 0.0016, 0.0018, silver, 0.001, 0.0095);
      disc(0.0078, 0.0016, 0.0018, silver, 0.001, -0.0095);
      disc(0.0032, 0.0018, 0.0018, dark, 0.017, -0.017);
      for (const [x, y] of [[-0.02, 0.012], [-0.021, -0.01], [0.015, 0.02], [0.021, 0.004]])
        disc(0.0013, 0.0012, 0.0018, dark, x, y);
    }
    const rim = add(oval, new TorusGeometry(0.0318, 0.0011, high ? 8 : 5, round), silver);
    rim.position.z = 0.0012;
    const cover = add(
      oval,
      new SphereGeometry(0.0315, round, high ? 10 : 5, 0, Math.PI * 2, 0, Math.PI / 2),
      clear,
    );
    cover.rotation.x = Math.PI / 2;
    cover.scale.y = 0.18;
  }

  return group;
}

// The owner's own tattoos, redrawn from their photographs as canvas paths
// (ADR-012 §3, ADR-018): nothing sampled, and the photographs never leave
// `assets-src/`.
//
// One sheet per forearm, clear where the skin shows, as it looks from outside
// with the fingers up: the top edge is the wrist and the bottom the elbow. It
// wraps from the little finger's side all the way round, so
//   right arm:  little finger · inside · thumb · back · little finger
//   left arm:   little finger · back · thumb · inside · little finger
//
// Most shapes are written in the pixels of the photograph they were read from,
// under a transform that lays that photograph on the arm.

import { mulberry32 } from "@/lib/prng";

export const SHEET_W = 1024;
export const SHEET_H = 1152;

type Ctx = CanvasRenderingContext2D;
type P = readonly [number, number];

const INK = "#27343b";
const SOFT = "#4a5a60";
const RED = "#a03a34";
const ROSE = "#b85a52";
const CREAM = "#c89a72";

function path(ctx: Ctx, points: readonly P[], close = true) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
}

/** A smooth line through points. */
function curve(ctx: Ctx, points: readonly P[], close = false) {
  const n = points.length;
  const at = (i: number) =>
    close ? points[(i + n) % n] : points[Math.min(Math.max(i, 0), n - 1)];
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    ctx.bezierCurveTo(
      b[0] + (c[0] - a[0]) / 6,
      b[1] + (c[1] - a[1]) / 6,
      c[0] - (d[0] - b[0]) / 6,
      c[1] - (d[1] - b[1]) / 6,
      c[0],
      c[1],
    );
  }
  if (close) ctx.closePath();
}

/** A petal or feather lying from `from` to `to`, `wide` across. */
function leaf(ctx: Ctx, from: P, to: P, wide: number, lean = 0) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const l = Math.hypot(dx, dy) || 1;
  const nx = (-dy / l) * wide;
  const ny = (dx / l) * wide;
  const m: P = [from[0] + dx * 0.45, from[1] + dy * 0.45];
  ctx.beginPath();
  ctx.moveTo(from[0], from[1]);
  ctx.quadraticCurveTo(m[0] + nx * (1 + lean), m[1] + ny * (1 + lean), to[0], to[1]);
  ctx.quadraticCurveTo(m[0] - nx * (1 - lean), m[1] - ny * (1 - lean), from[0], from[1]);
  ctx.closePath();
}

const disc = (ctx: Ctx, x: number, y: number, r: number) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
};

/** Take ink away again, so the skin shows. */
function bare(ctx: Ctx, draw: () => void) {
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  draw();
  ctx.restore();
}

// --- Right arm ------------------------------------------------------------------

function rightInside(ctx: Ctx) {
  ctx.save();
  // Photograph 2: fingers to the left, thumb at the top.
  ctx.setTransform(0, 0.658, -0.649, 0, 814, -230);
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;

  // Four signs up from the wrist. The wrist is narrower than the sheet, so they
  // are drawn a third wider than they are.
  ctx.save();
  ctx.translate(0, 862);
  ctx.scale(1, 1.35);
  ctx.translate(0, -862);
  ctx.lineWidth = 15;
  path(ctx, [[527, 792], [540, 910]], false);
  ctx.stroke();
  path(ctx, [[592, 782], [660, 835], [588, 862], [658, 886], [596, 918]], false);
  ctx.stroke();
  for (const x of [705, 748]) {
    curve(ctx, [[x + 12, 792], [x, 826], [x + 12, 862], [x, 900], [x + 10, 934]]);
    ctx.stroke();
  }
  disc(ctx, 877, 872, 54);
  ctx.lineWidth = 17;
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    disc(ctx, 877 + Math.cos(a) * 84, 872 + Math.sin(a) * 78, 8);
    ctx.fill();
  }
  ctx.restore();

  // The four-bladed star: one blade, turned four times, closing round a gap.
  ctx.save();
  ctx.translate(1340, 848);
  for (let i = 0; i < 4; i++) {
    path(ctx, [
      [-50, -315], [100, -98], [128, -158], [142, 24], [96, -18],
      [28, -84], [-8, -118], [-34, -108], [-50, -128],
    ]);
    ctx.fill();
    ctx.rotate(Math.PI / 2);
  }
  // A hair of skin where each blade passes over the next.
  bare(ctx, () => {
    ctx.lineWidth = 7;
    for (let i = 0; i < 4; i++) {
      path(ctx, [[30, -84], [92, -22], [146, 22]], false);
      ctx.stroke();
      ctx.rotate(Math.PI / 2);
    }
  });
  ctx.restore();

  // Dopamine.
  ctx.lineWidth = 11;
  ctx.lineJoin = "round";
  const ring = Array.from({ length: 6 }, (_, i): P => {
    const a = (i / 6) * Math.PI * 2 + 0.2;
    return [1668 + Math.cos(a) * 66, 548 + Math.sin(a) * 62];
  });
  path(ctx, ring);
  ctx.stroke();
  for (const i of [0, 2, 4]) {
    const [a, b] = [ring[i], ring[(i + 1) % 6]];
    const inn = ([x, y]: P): P => [1668 + (x - 1668) * 0.74, 548 + (y - 548) * 0.74];
    path(ctx, [inn(a), inn(b)], false);
    ctx.lineWidth = 7;
    ctx.stroke();
  }
  ctx.lineWidth = 11;
  path(ctx, [[1712, 596], [1760, 640], [1734, 698], [1768, 742]], false);
  ctx.stroke();
  path(ctx, [[1604, 562], [1562, 570]], false);
  ctx.stroke();
  path(ctx, [[1622, 498], [1588, 480]], false);
  ctx.stroke();
  ctx.font = "bold 50px sans-serif";
  const word = (text: string, x: number, y: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 2);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  word("OH", 1512, 548);
  word("HO", 1546, 432);
  word("NH₂", 1758, 750);

  // The little face with its hand to its chin.
  ctx.lineWidth = 12;
  disc(ctx, 1706, 978, 84);
  ctx.stroke();
  for (const y of [950, 1018]) {
    disc(ctx, 1702, y, 23);
    ctx.fill();
  }
  path(ctx, [[1656, 986], [1662, 1004]], false);
  ctx.stroke();
  curve(ctx, [
    [1628, 972], [1560, 970], [1540, 990], [1572, 1004], [1545, 1018],
    [1572, 1030], [1548, 1044], [1574, 1056], [1560, 1078], [1612, 1074], [1636, 1036],
  ]);
  ctx.stroke();
  ctx.restore();
}

function rightBack(ctx: Ctx) {
  ctx.save();
  // Photograph 1: fingers to the left, little finger's side at the top.
  ctx.setTransform(0, 0.658, -0.649, 0, 768 + 0.649 * 735, -0.658 * 640);
  ctx.fillStyle = INK;

  // Three great feathers, each with a paler one tucked under it.
  const feather = (from: P, bend: P, tip: P, wide: number) => {
    ctx.beginPath();
    ctx.moveTo(from[0], from[1] - wide * 0.5);
    ctx.quadraticCurveTo(bend[0], bend[1] - wide, tip[0], tip[1]);
    ctx.quadraticCurveTo(bend[0] + 40, bend[1] + wide, from[0], from[1] + wide * 0.8);
    ctx.closePath();
    ctx.fill();
  };
  feather([1120, 640], [1370, 470], [1568, 446], 34);
  feather([1130, 610], [1330, 440], [1470, 432], 16);
  feather([1180, 690], [1470, 545], [1732, 552], 44);
  feather([1170, 650], [1400, 510], [1600, 512], 15);
  feather([1210, 800], [1560, 690], [1888, 674], 46);
  feather([1200, 740], [1480, 626], [1740, 634], 15);
  // The wing's body, and the curl it ends in at the wrist.
  curve(ctx, [
    [760, 745], [830, 690], [960, 625], [1090, 565], [1220, 545], [1290, 620],
    [1310, 730], [1250, 850], [1140, 930], [1020, 955], [940, 920], [880, 860],
    [850, 850], [842, 890], [812, 912], [776, 890], [756, 820],
  ], true);
  ctx.fill();

  bare(ctx, () => {
    // Scales of bare skin, growing toward the feathers.
    const rows: [number, number, number, number][] = [
      [800, 760, 3, 12], [850, 735, 4, 15], [905, 712, 5, 18],
      [965, 690, 6, 21], [1030, 672, 6, 25], [1100, 655, 6, 29], [1175, 640, 5, 32],
    ];
    for (const [x, y, count, size] of rows)
      for (let i = 0; i < count; i++) {
        const px = x + i * 12;
        const py = y + i * size * 1.75;
        leaf(ctx, [px - size, py + size * 0.5], [px + size * 1.1, py - size * 0.5], size * 0.62);
        ctx.fill();
      }
    // The long slits between the feathers.
    ctx.lineCap = "round";
    ctx.lineWidth = 9;
    for (const line of [
      [[1190, 612], [1330, 540], [1470, 486]],
      [[1230, 652], [1400, 590], [1600, 560]],
      [[1290, 760], [1480, 712], [1700, 690]],
      [[1260, 712], [1400, 668], [1560, 650]],
    ] as P[][]) {
      curve(ctx, line);
      ctx.stroke();
    }
    // The curl's open eye.
    ctx.lineWidth = 11;
    curve(ctx, [[796, 850], [822, 866], [806, 890], [788, 872]]);
    ctx.stroke();
    curve(ctx, [[880, 800], [960, 880], [1050, 915]]);
    ctx.stroke();
  });
  ctx.restore();
}

export function drawRightArm(ctx: Ctx) {
  ctx.lineCap = "round";
  rightInside(ctx);
  rightBack(ctx);
}

// --- Left arm -------------------------------------------------------------------

/** A chrysanthemum: rings of petals cut from the dark, tinted or left as skin. */
function flower(ctx: Ctx, x: number, y: number, r: number, tint: string | null, turn: number) {
  for (const [ring, count] of [[1, 11], [0.7, 8], [0.42, 6]] as const) {
    for (let i = 0; i < count; i++) {
      const a = turn + ring * 2 + (i / count) * Math.PI * 2;
      const from: P = [x + Math.cos(a) * r * ring * 0.36, y + Math.sin(a) * r * ring * 0.36];
      const to: P = [x + Math.cos(a) * r * ring, y + Math.sin(a) * r * ring];
      const wide = r * ring * 0.27;
      bare(ctx, () => {
        leaf(ctx, from, to, wide);
        ctx.fill();
      });
      if (tint) {
        ctx.fillStyle = tint;
        ctx.globalAlpha = 0.55 + 0.3 * ring;
        leaf(ctx, from, to, wide);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      leaf(ctx, from, to, wide);
      ctx.stroke();
    }
  }
  ctx.fillStyle = INK;
  disc(ctx, x, y, r * 0.13);
  ctx.fill();
}

function leftBack(ctx: Ctx) {
  const rnd = mulberry32(0x4b4f49);
  // The dark water everything sits in: a hard edge at the wrist, a ragged one
  // where the clock's side begins.
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.88;
  curve(ctx, [
    [-60, 64], [-20, 62], [120, 58], [300, 62], [470, 78], [566, 120], [590, 260], [560, 420],
    [584, 560], [556, 700], [520, 800], [420, 846], [300, 838], [180, 868], [70, 850], [-20, 866], [-60, 866], [-90, 460],
  ], true);
  ctx.fill();
  ctx.globalAlpha = 1;
  // Brush hairs at the wrist, where the band was swept on.
  ctx.strokeStyle = INK;
  for (let i = 0; i < 7; i++) {
    ctx.lineWidth = 2 + rnd() * 3;
    curve(ctx, [[-10, 60 - i * 5], [200, 46 - i * 5 + rnd() * 6], [420, 54 - i * 5], [560, 92 - i * 6]]);
    ctx.stroke();
  }

  // The koi: its tail toward the wrist, its head and brightest scales by the elbow.
  const spine: P[] = [[395, 215], [310, 300], [262, 395], [262, 505], [232, 610], [150, 700]];
  const girth = [26, 50, 80, 104, 108, 84];
  const at = (t: number): [P, P, number] => {
    const f = Math.min(Math.max(t, 0), 0.999) * (spine.length - 1);
    const i = Math.floor(f);
    const u = f - i;
    const [a, b, c, d] = [spine[Math.max(i - 1, 0)], spine[i], spine[i + 1], spine[Math.min(i + 2, spine.length - 1)]];
    const mid = (k: 0 | 1) =>
      0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3);
    const l = Math.hypot(c[0] - b[0], c[1] - b[1]);
    return [[mid(0), mid(1)], [(c[0] - b[0]) / l, (c[1] - b[1]) / l], girth[i] + (girth[i + 1] - girth[i]) * u];
  };
  const edge = (side: 1 | -1) =>
    Array.from({ length: 13 }, (_, i): P => {
      const [p, d, w] = at(i / 12);
      return [p[0] - d[1] * w * side, p[1] + d[0] * w * side];
    });
  const outline = [...edge(1), ...edge(-1).reverse()];
  bare(ctx, () => {
    curve(ctx, outline, true);
    ctx.fill();
  });
  ctx.fillStyle = "#7d3a37";
  curve(ctx, outline, true);
  ctx.fill();
  // Scales, row on row, brightest along the back.
  for (let row = 1; row < 30; row++) {
    const [p, d, w] = at(row / 30);
    const count = Math.max(Math.round((w * 2) / 21), 3);
    for (let i = 0; i < count; i++) {
      const s = ((i + (row % 2) * 0.5) / count) * 2 - 1;
      if (Math.abs(s) > 0.94) continue;
      const x = p[0] - d[1] * w * s;
      const y = p[1] + d[0] * w * s;
      const pale = Math.abs(s) < 0.45 && rnd() < 0.55;
      ctx.fillStyle = pale ? ROSE : RED;
      ctx.globalAlpha = 0.6 + rnd() * 0.4;
      disc(ctx, x, y, 11.5);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      const a = Math.atan2(d[1], d[0]);
      ctx.beginPath();
      ctx.arc(x, y, 11.5, a - 1.5, a + 1.5);
      ctx.stroke();
    }
  }
  // Fins: sheaves of pale lines over the dark.
  const fin = (x: number, y: number, a: number, l: number, n: number, spread: number) => {
    for (let i = 0; i < n; i++) {
      const b = a + (i / (n - 1) - 0.5) * spread;
      const line: P[] = [
        [x, y],
        [x + Math.cos(b) * l * 0.5, y + Math.sin(b) * l * 0.5 + 6],
        [x + Math.cos(b + 0.25) * l, y + Math.sin(b + 0.25) * l],
      ];
      ctx.lineCap = "round";
      ctx.strokeStyle = CREAM;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 6;
      curve(ctx, line);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  };
  // The tail fans out at the wrist's end, and a fin sweeps back on either side.
  fin(398, 212, -0.75, 125, 9, 1.5);
  fin(352, 440, -0.55, 170, 9, 0.8);
  fin(168, 470, -2.5, 120, 8, 0.8);
  // The head: a smooth plate narrowing to the snout, a gill, an eye, barbels.
  const head: P[] = [[236, 668], [214, 742], [160, 806], [96, 838], [54, 822], [44, 772], [62, 706], [92, 646]];
  ctx.fillStyle = "#b9665c";
  curve(ctx, head, true);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = RED;
  ctx.globalAlpha = 0.7;
  curve(ctx, [[180, 690], [170, 750], [120, 790], [96, 760], [120, 700]], true);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 6;
  curve(ctx, [[222, 664], [186, 700], [140, 690], [96, 652]]);
  ctx.stroke();
  bare(ctx, () => {
    disc(ctx, 92, 762, 15);
    ctx.fill();
  });
  ctx.fillStyle = INK;
  disc(ctx, 92, 762, 9);
  ctx.fill();
  ctx.lineWidth = 4;
  curve(ctx, [[52, 808], [70, 812], [92, 836]]);
  ctx.stroke();
  for (const line of [[[56, 830], [40, 866], [58, 886]], [[86, 840], [84, 878], [106, 892]]] as P[][]) {
    curve(ctx, line);
    ctx.stroke();
  }

  // Flowers: bare skin by the wrist, red further up.
  flower(ctx, 236, 168, 92, null, 0.2);
  flower(ctx, 96, 226, 78, CREAM, 0.7);
  flower(ctx, 520, 190, 70, CREAM, 0.7);
  flower(ctx, 484, 340, 88, RED, 0.1);
  flower(ctx, 470, 540, 98, RED, 0.4);
  flower(ctx, 108, 420, 70, null, 1.3);
  flower(ctx, 420, 730, 88, "#b0673f", 0.9);
  flower(ctx, 60, 560, 54, "#b0673f", 0.3);

  // The brushed ring by the elbow, in a margin of bare skin.
  bare(ctx, () => {
    disc(ctx, 250, 985, 150);
    ctx.fill();
  });
  ctx.strokeStyle = INK;
  ctx.lineCap = "butt";
  for (let i = 0; i < 26; i++) {
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 6 + rnd() * 8;
    ctx.beginPath();
    ctx.arc(250, 985, 66 + i * 2.1, -0.4 + rnd() * 0.5, Math.PI * 1.62 + rnd() * 0.6);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = "#a8424a";
  for (const [x, y, r] of [[96, 935, 6], [84, 968, 8], [118, 1010, 5], [70, 1010, 5], [430, 940, 6], [448, 984, 4]] as const) {
    disc(ctx, x, y, r);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function rose(ctx: Ctx, x: number, y: number, r: number) {
  bare(ctx, () => {
    disc(ctx, x, y, r * 0.94);
    ctx.fill();
  });
  // Petals folded round each other, from the outside in.
  for (const [ring, count, turn] of [[1, 6, 0.3], [0.78, 5, 0.9], [0.55, 5, 0.2], [0.33, 4, 0.8]] as const) {
    for (let i = 0; i < count; i++) {
      const a = turn + (i / count) * Math.PI * 2;
      const cx = x + Math.cos(a) * r * ring * 0.55;
      const cy = y + Math.sin(a) * r * ring * 0.55;
      const size = r * ring * 0.52;
      const glow = ctx.createRadialGradient(cx - size * 0.2, cy - size * 0.3, size * 0.1, cx, cy, size * 1.1);
      glow.addColorStop(0, "#d38a7a");
      glow.addColorStop(0.65, ROSE);
      glow.addColorStop(1, "#7a332f");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(cx, cy, size, size * 0.74, a + Math.PI / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = Math.max(r * 0.022, 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(r * 0.04, 2.5);
  ctx.beginPath();
  for (let i = 0; i < 40; i++) {
    const a = i * 0.32;
    const q = r * 0.2 * (1 - i / 44);
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.stroke();
}

function gear(ctx: Ctx, x: number, y: number, r: number, teeth: number) {
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2;
    const q = i % 4 < 2 ? r : r * 0.88;
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.fill();
  ctx.globalAlpha = 1;
  bare(ctx, () => {
    ctx.lineWidth = r * 0.09;
    disc(ctx, x, y, r * 0.7);
    ctx.stroke();
    ctx.lineWidth = r * 0.035;
    disc(ctx, x, y, r * 0.5);
    ctx.stroke();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      path(ctx, [
        [x + Math.cos(a) * r * 0.18, y + Math.sin(a) * r * 0.18],
        [x + Math.cos(a) * r * 0.44, y + Math.sin(a) * r * 0.44],
      ], false);
      ctx.stroke();
    }
  });
}

const HOURS = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];

function clock(ctx: Ctx, x: number, y: number, r: number) {
  ctx.fillStyle = INK;
  disc(ctx, x, y, r * 1.12);
  ctx.fill();
  bare(ctx, () => {
    disc(ctx, x, y, r * 0.98);
    ctx.fill();
  });
  ctx.strokeStyle = INK;
  ctx.lineWidth = r * 0.03;
  disc(ctx, x, y, r * 0.66);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = `bold ${Math.round(r * 0.26)}px serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  HOURS.forEach((hour, i) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((i / 12) * Math.PI * 2);
    ctx.fillText(hour, 0, -r * 0.82);
    ctx.restore();
  });
  const hand = (a: number, l: number, wide: number) => {
    leaf(ctx, [x, y], [x + Math.sin(a) * l, y - Math.cos(a) * l], wide);
    ctx.fill();
  };
  hand(-0.1, r * 0.5, r * 0.07);
  hand(-1.85, r * 0.92, r * 0.06);
  disc(ctx, x, y, r * 0.11);
  ctx.fill();
}

function leftInside(ctx: Ctx) {
  ctx.save();
  // Photograph 7: fingers up already.
  ctx.setTransform(0.66, 0, 0, 0.658, 790 - 0.66 * 870, -0.658 * 330);
  ctx.strokeStyle = INK;
  // Shaded ground behind the clockwork.
  ctx.fillStyle = SOFT;
  ctx.globalAlpha = 0.5;
  curve(ctx, [
    [620, 480], [800, 430], [1000, 420], [1130, 520], [1170, 760], [1200, 1000], [1230, 1300],
    [1230, 1560], [1060, 1640], [800, 1700], [560, 1720], [470, 1540], [480, 1300], [560, 1000], [590, 720],
  ], true);
  ctx.fill();
  ctx.globalAlpha = 1;
  gear(ctx, 660, 690, 128, 22);
  gear(ctx, 920, 770, 92, 16);
  gear(ctx, 1090, 900, 60, 12);
  gear(ctx, 560, 1500, 84, 14);
  // A fan, and the scrolls that finish the piece at the wrist.
  for (let i = 0; i < 12; i++) {
    const a = -2.7 + i * 0.17;
    const to: P = [850 + Math.cos(a) * 128, 660 + Math.sin(a) * 128];
    bare(ctx, () => {
      leaf(ctx, [850, 660], to, 13);
      ctx.fill();
    });
    ctx.lineWidth = 5;
    leaf(ctx, [850, 660], to, 13);
    ctx.stroke();
  }
  ctx.lineWidth = 13;
  for (const line of [
    [[640, 500], [720, 470], [790, 500], [880, 430], [1000, 440]],
    [[780, 470], [860, 400], [960, 410], [1040, 470]],
    [[930, 440], [930, 350], [965, 400], [980, 440]],
    [[1000, 450], [1090, 480], [1130, 570], [1100, 660]],
    [[700, 470], [722, 412], [740, 480]],
    [[1130, 780], [1190, 900], [1150, 1010]],
  ] as P[][]) {
    curve(ctx, line);
    ctx.stroke();
  }
  // Wing feathers down the outer edge.
  ctx.fillStyle = INK;
  for (let i = 0; i < 7; i++) {
    leaf(ctx, [1040 + i * 8, 780 + i * 26], [1170 + i * 8, 880 + i * 34], 13);
    ctx.fill();
  }
  // The watch's chain.
  ctx.lineWidth = 5;
  for (let i = 0; i < 22; i++) {
    const t = i / 21;
    disc(ctx, 1170 + Math.sin(t * 3) * 76, 1130 + t * 420, 9);
    ctx.stroke();
  }
  clock(ctx, 925, 1440, 205);
  ctx.textAlign = "start";
  ctx.textBaseline = "alphabetic";
  // Leaves behind the roses.
  ctx.fillStyle = INK;
  for (const [a, b] of [
    [[900, 1740], [740, 1890]], [[1180, 1650], [1270, 1560]], [[1200, 1760], [1290, 1720]],
    [[640, 1200], [540, 1290]], [[1020, 1040], [1110, 1130]],
  ] as [P, P][]) {
    leaf(ctx, a, b, 40);
    ctx.fill();
  }
  rose(ctx, 820, 1115, 235);
  rose(ctx, 1080, 1800, 190);
  ctx.restore();
}

export function drawLeftArm(ctx: Ctx) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  leftInside(ctx);
  leftBack(ctx);
}

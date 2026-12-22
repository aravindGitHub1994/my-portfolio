// Shared canvas-baked materials for the room props (plan-0009 §2.1).
// Every texture in here is drawn by seeded canvas ops at ≤ 1024² — no image
// files, no Microsoft marks (ADR-012 §10). Client-only: call inside the
// ssr:false tree, never at module top level.
//
// The one raster exception in the scene lives elsewhere by design: the framed
// wall photographs load Gallery images in `frame.ts` (ADR-015, amending
// ADR-012 §3). They are NOT created here, so `dispose()` below does not free
// them — `RoomScene` owns their disposal. Keep it that way: this module stays
// the procedural half, and its dispose() array stays hand-maintained.

import {
  CanvasTexture,
  DoubleSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from "three";
import { mulberry32 } from "@/lib/prng";
import { EDUCATION } from "@/lib/resume";
import type { DetailLevel } from "../character/buildBody";

export interface RoomBuilderOptions {
  seed: number;
  detail: DetailLevel;
  materials: RoomMaterials;
}

export interface RoomMaterials {
  wood: MeshStandardMaterial;
  floor: MeshStandardMaterial;
  wall: MeshStandardMaterial;
  plastic: MeshStandardMaterial;
  plasticDark: MeshStandardMaterial;
  rubber: MeshStandardMaterial;
  metal: MeshStandardMaterial;
  /** Power LEDs — the tower's (2.3) and the CRT's, which shares this same
   *  instance because they report the same thing: the machine is on. Its
   *  `emissiveIntensity` is animated by `TowerPower` and is 0 at rest, so
   *  a scene that never boots shows dead plastic. Split the instance if
   *  the two lamps ever need to disagree. */
  led: MeshStandardMaterial;
  /** The light round the tower's power button (ADR-017 §2): amber while the
   *  machine is off, green once it runs. Not `led`, which is dark when off. */
  powerRing: MeshStandardMaterial;
  paper: MeshStandardMaterial;
  cardboard: MeshStandardMaterial;
  /** CRT glass — the distinct slot slice 3.1 will target. */
  screen: MeshStandardMaterial;
  /** **DoubleSide** (ADR-014 §7): `buildMug` opens the body so the coffee
   *  can be seen, and one surface then has to serve as both the outside and
   *  the inner wall. Only the mug uses this slot. */
  mug: MeshStandardMaterial;
  /** The coffee itself. Its own slot because `materials.rubber` — what the
   *  disc wore while it was sealed in — is roughness 0.95 and reads as
   *  black rubber once visible, and is shared with the cables, the chair,
   *  the tower feet and the mouse pad, so it cannot be retuned in place. */
  coffee: MeshStandardMaterial;
  poster: MeshStandardMaterial;
  /** The door he leaves by: painted, a shade off the wall. */
  door: MeshStandardMaterial;
  windowDusk: MeshBasicMaterial;
  /** The same view at night, on a second pane just inside the first. Its
   *  opacity is the hour; `Atmosphere` writes it from `nightAt`. */
  windowNight: MeshBasicMaterial;
  cdCase: MeshStandardMaterial;
  /** One material per labeled CD spine (from resume EDUCATION). */
  cdSpines: MeshStandardMaterial[];
  /** Cat tree (5.1): fleece-covered platforms and the sisal-wrapped post,
   *  matched to the reference photograph — navy fleece, tan rope. */
  fleece: MeshStandardMaterial;
  sisal: MeshStandardMaterial;
  /** The two cats' coats (ADR-013 §8). Nimbus is ginger; Ivy is a dilute
   *  calico, so she is mostly `catGrey` with `catCream` underneath and a
   *  little `catGinger` on the head — which is why the ginger slot is
   *  shared rather than named for one cat. `catCream` does both cats'
   *  muzzle, chest and paws. */
  catGinger: MeshStandardMaterial;
  catCream: MeshStandardMaterial;
  catGrey: MeshStandardMaterial;
  /** Corner lamp (ADR-014 §5). Two slots, and the split is the point: the
   *  bulb is meant to bloom and the shade is meant not to. `DoubleSide` on
   *  the shade because the cone is open-ended — see `lamp.ts`. */
  lampShade: MeshStandardMaterial;
  lampBulb: MeshStandardMaterial;
  /** The guitar corner (slice 7). `guitarTop` is the classical's spruce
   *  soundboard, `guitarBody` its rosewood back and sides, `fretboard` the
   *  dark board on both instruments, `guitarSilver` the AX-50's silver satin
   *  finish. Chrome hardware reuses `metal` rather than adding a slot. */
  guitarTop: MeshStandardMaterial;
  guitarBody: MeshStandardMaterial;
  fretboard: MeshStandardMaterial;
  guitarSilver: MeshStandardMaterial;
  /** Canvas bake #1 — the rosette, on a ring around the soundhole. Its own
   *  slot rather than a map on `guitarTop`, because `ExtrudeGeometry`'s UV
   *  generator lays the front face out in *world* units: a rosette mapped
   *  that way could not be registered to the soundhole. A `RingGeometry`
   *  has clean 0..1 UVs and puts the decoration exactly where it belongs. */
  guitarRosette: MeshStandardMaterial;
  /** The amp. `ampGrille` carries canvas bake #2 (the woven cloth) on a
   *  plane, for the same UV reason as the rosette. */
  ampTolex: MeshStandardMaterial;
  ampGrille: MeshStandardMaterial;
  ampPanel: MeshStandardMaterial;
  /** The amp's standby lamp — **RED, and its own instance**. It must not
   *  reuse `led`: that is one shared material driving the tower's lamp AND
   *  the CRT's, so writing it here would light the machine. Emissive only,
   *  and no light of its own — no builder in this codebase returns a light
   *  (`lamp.ts:19-22`), so the brightness contract is untouched. Unlike the
   *  machine's LEDs this one is lit at rest: the amp is not on the boot
   *  machine and nothing animates it. */
  ampLamp: MeshStandardMaterial;
  /** The desk plant (slice 8). Leaves are `DoubleSide`: they are thin
   *  extrusions with no back, and at the chapter 3 wide the camera sees the
   *  underside of half of them. */
  plantPot: MeshStandardMaterial;
  plantSoil: MeshStandardMaterial;
  plantLeaf: MeshStandardMaterial;
  dispose(): void;
}

/** The power button's two lamps, the page button's own amber and green. */
export const POWER_RING_OFF = "#ffb347";
export const POWER_RING_ON = "#4bff9b";

function bake(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Speckle helper — seeded dots for plaster/plastic grain. */
function speckle(
  ctx: CanvasRenderingContext2D,
  rnd: () => number,
  w: number,
  h: number,
  count: number,
  color: string,
  alpha: number,
) {
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  ctx.globalAlpha = 1;
}

export function createRoomMaterials(seed: number): RoomMaterials {
  const rnd = mulberry32(seed ^ 0x524f4f4d);

  // Rosette (slice 7, bake 1 of 2) — the classical's decorative inlay ring,
  // drawn square and worn on a RingGeometry. Transparent outside the ring so
  // the spruce reads through it; concentric bands with a seeded mosaic
  // course, which is what a real rosette is.
  const rosetteTex = bake(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const ring = (r: number, lw: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    };
    ring(w * 0.46, w * 0.035, "#3a2416");
    ring(w * 0.3, w * 0.035, "#3a2416");
    // The mosaic course between the two dark bands.
    const mid = w * 0.38;
    const steps = 72;
    for (let i = 0; i < steps; i++) {
      const a0 = (i / steps) * Math.PI * 2;
      const a1 = ((i + 1) / steps) * Math.PI * 2;
      ctx.strokeStyle =
        rnd() > 0.5 ? "#8c6a3f" : rnd() > 0.5 ? "#c8b48c" : "#5e3a20";
      ctx.lineWidth = w * 0.06;
      ctx.beginPath();
      ctx.arc(cx, cy, mid, a0, a1);
      ctx.stroke();
    }
  });

  // Amp grille cloth (slice 7, bake 2 of 2) — a silver basket weave. Tiles,
  // so the cell size stays constant however the cabinet is resized.
  const grilleTex = bake(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#2a2b2e";
    ctx.fillRect(0, 0, w, h);
    const cell = 8;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        // Alternating over/under is what reads as weave rather than grid.
        const over = ((x / cell + y / cell) & 1) === 0;
        ctx.fillStyle = over ? "#9aa0a6" : "#6d7378";
        ctx.globalAlpha = 0.75 + rnd() * 0.25;
        if (over) ctx.fillRect(x, y + 1, cell, cell - 2);
        else ctx.fillRect(x + 1, y, cell - 2, cell);
      }
    }
    ctx.globalAlpha = 1;
  });
  grilleTex.wrapS = RepeatWrapping;
  grilleTex.wrapT = RepeatWrapping;
  grilleTex.repeat.set(6, 5);

  // Desk wood — warm mid brown, long wavy grain.
  const woodTex = bake(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#6d4a2e";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const y = rnd() * h;
      ctx.strokeStyle = rnd() > 0.5 ? "#5c3d24" : "#7d5636";
      ctx.globalAlpha = 0.35 + rnd() * 0.3;
      ctx.lineWidth = 1 + rnd() * 3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 64) {
        ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * 4 + (rnd() - 0.5) * 6);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });

  // Floor boards — darker, with seams; tiles 2×2.
  const floorTex = bake(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#4e3a28";
    ctx.fillRect(0, 0, w, h);
    const board = h / 8;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? "#54402c" : "#483523";
      ctx.fillRect(0, i * board, w, board - 2);
      ctx.fillStyle = "#2f2216";
      ctx.fillRect(0, i * board + board - 2, w, 2);
    }
    for (let i = 0; i < 120; i++) {
      ctx.strokeStyle = "#3d2d1e";
      ctx.globalAlpha = 0.4;
      const y = rnd() * h;
      ctx.beginPath();
      ctx.moveTo(rnd() * w, y);
      ctx.lineTo(rnd() * w, y + (rnd() - 0.5) * 3);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  floorTex.wrapS = floorTex.wrapT = RepeatWrapping;
  floorTex.repeat.set(2, 2);

  // Plaster wall — dusty neutral with speckle.
  const wallTex = bake(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#b3aca0";
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, rnd, w, h, 500, "#a29a8d", 0.5);
    speckle(ctx, rnd, w, h, 250, "#c1bab0", 0.5);
  });
  wallTex.wrapS = wallTex.wrapT = RepeatWrapping;
  wallTex.repeat.set(3, 2);

  // Aged case plastic — beige with a faint yellowing gradient.
  const plasticTex = bake(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#d9d0bd");
    g.addColorStop(1, "#cdc0a6");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, rnd, w, h, 350, "#c2b498", 0.4);
  });

  // Notebook page — ruled paper + a period-appropriate to-do list.
  const paperTex = bake(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#f1ede0";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#b9c4d6";
    ctx.lineWidth = 2;
    for (let y = 90; y < h; y += 52) {
      ctx.beginPath();
      ctx.moveTo(30, y);
      ctx.lineTo(w - 30, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "#d98c8c";
    ctx.beginPath();
    ctx.moveTo(70, 0);
    ctx.lineTo(70, h);
    ctx.stroke();
    ctx.fillStyle = "#3b3f52";
    ctx.font = "italic 40px Georgia, serif";
    ctx.fillText("To-Do:", 90, 80);
    ctx.font = "italic 32px Georgia, serif";
    const items = ["- Report", "- Backup data", "- Email client", "- System setup"];
    items.forEach((line, i) => ctx.fillText(line, 110, 140 + i * 52));
  });

  // Mug wrap — "Ctrl Alt Del" stacked, centered on the wrap seam's far side.
  const mugTex = bake(512, 256, (ctx, w, h) => {
    ctx.fillStyle = "#ece8e0";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#262626";
    ctx.font = "bold 44px Arial, sans-serif";
    ctx.textAlign = "center";
    ["Ctrl", "Alt", "Del"].forEach((word, i) =>
      ctx.fillText(word, w / 2, 90 + i * 56),
    );
  });

  // Poster — period pastiche: teal sky, clouds, a plain 2×2 window glyph,
  // "workstation·98" wordmark. Deliberately NOT the Microsoft flag/wordmark.
  const posterTex = bake(512, 672, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#3f7f9e");
    g.addColorStop(1, "#9fc4cf");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 14; i++) {
      ctx.globalAlpha = 0.12 + rnd() * 0.15;
      const cx = rnd() * w;
      const cy = rnd() * h * 0.7;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 60 + rnd() * 90, 20 + rnd() * 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Window glyph: plain white 2×2 frame outline.
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 10;
    ctx.strokeRect(w / 2 - 80, 180, 160, 160);
    ctx.beginPath();
    ctx.moveTo(w / 2, 180);
    ctx.lineTo(w / 2, 340);
    ctx.moveTo(w / 2 - 80, 260);
    ctx.lineTo(w / 2 + 80, 260);
    ctx.stroke();
    ctx.fillStyle = "#f4f8f9";
    ctx.font = "bold 58px Verdana, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("workstation", w / 2, 440);
    ctx.font = "bold 88px Verdana, sans-serif";
    ctx.fillText("98", w / 2, 540);
    ctx.strokeStyle = "#eef2f3";
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, w - 24, h - 24);
  });

  // Window "glass" — dusk gradient with a hill silhouette; MeshBasic so it
  // reads luminous before the 2.2 lighting rig exists.
  // The ridge is kept so the night pane draws the same hills: two outlines
  // cross-fading through each other would look like the land moving.
  const ridge: [number, number][] = [];
  const windowTex = bake(512, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#16264d");
    g.addColorStop(0.55, "#41537f");
    g.addColorStop(0.8, "#b26a45");
    g.addColorStop(1, "#7c4230");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#131a2c";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.82);
    for (let x = 0; x <= w; x += 32) {
      const y = h * 0.82 - Math.abs(Math.sin(x * 0.011)) * 40 - rnd() * 8;
      ridge.push([x, y]);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
  });

  // Night: stars, a moon and its glow over the same hills. Its own random
  // stream, because drawing from the shared one would reshuffle every texture
  // baked after it.
  const windowNightTex = bake(512, 512, (ctx, w, h) => {
    const stars = mulberry32(seed ^ 0x4e494748);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#040817");
    g.addColorStop(0.6, "#0b1531");
    g.addColorStop(0.85, "#17264a");
    g.addColorStop(1, "#17264a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      ctx.globalAlpha = 0.25 + stars() * 0.6;
      ctx.fillStyle = stars() > 0.8 ? "#ffe9cf" : "#dfe8ff";
      const size = stars() > 0.88 ? 2.6 : 1.5;
      ctx.fillRect(stars() * w, stars() * h * 0.72, size, size);
    }
    ctx.globalAlpha = 1;
    // Low over the hills in the lower right pane: the cat's stop is the only
    // one that looks out at night, and it cuts the upper panes off.
    const moonX = w * 0.74;
    const moonY = h * 0.62;
    const glow = ctx.createRadialGradient(moonX, moonY, 20, moonX, moonY, 150);
    glow.addColorStop(0, "rgba(170,195,255,0.42)");
    glow.addColorStop(1, "rgba(170,195,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e6ecfb";
    ctx.beginPath();
    ctx.arc(moonX, moonY, 27, 0, Math.PI * 2);
    ctx.fill();
    // Seas, overlapping and all to one side. Three neat spots read as a face.
    ctx.fillStyle = "rgba(150,168,205,0.26)";
    for (const [dx, dy, r] of [
      [-10, -9, 8],
      [-3, -12, 6],
      [-13, 1, 7],
      [-6, 7, 5],
      [-1, -3, 5],
      [12, 14, 3],
    ]) {
      ctx.beginPath();
      ctx.arc(moonX + dx, moonY + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#050914";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.82);
    for (const [x, y] of ridge) ctx.lineTo(x, y);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
  });

  // CD spines — credential labels from the resume (skip school boards).
  const spineLabels = EDUCATION.filter((e) => e.institution !== "Chinmaya Vidyalaya, New Delhi")
    .map((e) => e.credential);
  const spineHues = ["#3d5a80", "#6b4a6f", "#4a6f52", "#8a5a3b"];
  const cdSpines = spineLabels.map((label, i) => {
    const tex = bake(512, 64, (ctx, w, h) => {
      ctx.fillStyle = spineHues[i % spineHues.length];
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#f0ede4";
      ctx.font = "bold 30px Arial, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(label, 16, 42, w - 32);
    });
    return new MeshStandardMaterial({ map: tex, roughness: 0.5 });
  });

  const materials: RoomMaterials = {
    wood: new MeshStandardMaterial({ map: woodTex, roughness: 0.65 }),
    floor: new MeshStandardMaterial({ map: floorTex, roughness: 0.85 }),
    wall: new MeshStandardMaterial({ map: wallTex, roughness: 0.95 }),
    plastic: new MeshStandardMaterial({ map: plasticTex, roughness: 0.8 }),
    plasticDark: new MeshStandardMaterial({ color: "#494a45", roughness: 0.8 }),
    rubber: new MeshStandardMaterial({ color: "#2b2b28", roughness: 0.95 }),
    metal: new MeshStandardMaterial({
      color: "#7d8187",
      roughness: 0.45,
      metalness: 0.6,
    }),
    // Dark green plastic until it lights. Emissive only — it adds no light
    // to the room, so the gate-2.3 brightness contract (screen luminance
    // cap 0.7 + Lighting's CAST_MAX 2.6) is untouched by it.
    led: new MeshStandardMaterial({
      color: "#0d2b18",
      emissive: "#4bff9b",
      emissiveIntensity: 0,
      roughness: 0.35,
    }),
    powerRing: new MeshStandardMaterial({
      color: "#2b2213",
      emissive: POWER_RING_OFF,
      emissiveIntensity: 0.9,
      roughness: 0.35,
    }),
    paper: new MeshStandardMaterial({ map: paperTex, roughness: 0.9 }),
    cardboard: new MeshStandardMaterial({ color: "#e4dfd2", roughness: 0.9 }),
    screen: new MeshStandardMaterial({ color: "#0b1512", roughness: 0.35 }),
    mug: new MeshStandardMaterial({
      map: mugTex,
      roughness: 0.4,
      side: DoubleSide,
    }),
    // Dark warm brown, and glossy enough to catch the CRT cast — which is
    // the only reason the surface reads as liquid rather than as a hole.
    coffee: new MeshStandardMaterial({ color: "#32200f", roughness: 0.3 }),
    poster: new MeshStandardMaterial({ map: posterTex, roughness: 0.85 }),
    door: new MeshStandardMaterial({ color: "#6d6a66", roughness: 0.7 }),
    windowDusk: new MeshBasicMaterial({ map: windowTex }),
    windowNight: new MeshBasicMaterial({
      map: windowNightTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
    cdCase: new MeshStandardMaterial({ color: "#2b2e35", roughness: 0.45 }),
    cdSpines,
    // Fabric and fur are the roughest things in the room — anything shiny
    // here reads as plastic at this scale.
    fleece: new MeshStandardMaterial({ color: "#2f3a52", roughness: 0.98 }),
    sisal: new MeshStandardMaterial({ color: "#bda27a", roughness: 0.95 }),
    catGinger: new MeshStandardMaterial({ color: "#c8763a", roughness: 0.95 }),
    catCream: new MeshStandardMaterial({ color: "#ecdcc2", roughness: 0.95 }),
    catGrey: new MeshStandardMaterial({ color: "#8f8d8c", roughness: 0.95 }),
    // Corner lamp (ADR-014 §5). Emissive only, both of them — like the
    // LEDs they add no light to the room, so the gate-2.3 brightness
    // contract (screen luminance cap 0.7 + Lighting's CAST_MAX 2.6) is
    // untouched. The lamp's actual illumination is a point light in
    // `Lighting.tsx`, with its own ceiling.
    //
    // The shade glows because it is lit from inside, but stays UNDER
    // Bloom's 0.68 luminance threshold: a blooming lampshade is a light
    // box, not a lamp. `DoubleSide` because `lamp.ts` builds the cone
    // open-ended so the bulb reads through it.
    lampShade: new MeshStandardMaterial({
      color: "#e8d7b8",
      emissive: "#ffcf94",
      emissiveIntensity: 0.45,
      roughness: 0.85,
      side: DoubleSide,
    }),
    // The bulb DOES bloom, and that is the point of the lamp (ADR-014 §5).
    // Pitched above the tower LED's shipped `#4bff9b` at 1.35, which is the
    // one emissive in this scene proved to bloom through this exact
    // pipeline — a measured reference beats guessing where tone mapping
    // leaves the 0.68 threshold.
    lampBulb: new MeshStandardMaterial({
      color: "#3a3024",
      emissive: "#ffd9a8",
      emissiveIntensity: 1.6,
      roughness: 0.4,
    }),
    // ---- The guitar corner (slice 7, item 8) ----
    // Read off the owner's reference photography in
    // `assets-src/workstation/`. Lacquered instruments, so lower roughness
    // than the fabric and fur above — the corner lamp's warm falloff is the
    // only thing that makes a dark corner read as three objects.
    guitarTop: new MeshStandardMaterial({ color: "#d9b57e", roughness: 0.35 }),
    guitarBody: new MeshStandardMaterial({ color: "#5a3520", roughness: 0.38 }),
    fretboard: new MeshStandardMaterial({ color: "#2e1f16", roughness: 0.55 }),
    // Silver satin: satin, not chrome — high metalness with the roughness
    // well off zero, or the AX-50 mirrors the room and reads as foil.
    guitarSilver: new MeshStandardMaterial({
      color: "#b6bcc2",
      roughness: 0.42,
      metalness: 0.75,
    }),
    guitarRosette: new MeshStandardMaterial({
      map: rosetteTex,
      roughness: 0.4,
      transparent: true,
    }),
    ampTolex: new MeshStandardMaterial({ color: "#1b1a19", roughness: 0.88 }),
    ampGrille: new MeshStandardMaterial({ map: grilleTex, roughness: 0.8 }),
    ampPanel: new MeshStandardMaterial({ color: "#26262a", roughness: 0.5 }),
    // Red, and lit at rest — see the interface note. Pitched well under the
    // corner lamp's bulb: a standby lamp is a pinprick, not a practical.
    ampLamp: new MeshStandardMaterial({
      color: "#3a0f0f",
      emissive: "#ff3b30",
      emissiveIntensity: 0.9,
      roughness: 0.4,
    }),
    // ---- The desk plant (slice 8, item 9) ----
    // Unglazed terracotta and damp compost: both near the roughness ceiling,
    // like the fabric and fur above. The leaf is the one thing in this room
    // that is actually green, so it is kept muted — a saturated leaf beside
    // the dusk palette reads as plastic.
    plantPot: new MeshStandardMaterial({ color: "#a2563a", roughness: 0.92 }),
    plantSoil: new MeshStandardMaterial({ color: "#2b2119", roughness: 0.98 }),
    plantLeaf: new MeshStandardMaterial({
      color: "#4c7346",
      roughness: 0.7,
      side: DoubleSide,
    }),
    dispose() {
      const all = [
        materials.wood,
        materials.floor,
        materials.wall,
        materials.plastic,
        materials.plasticDark,
        materials.rubber,
        materials.metal,
        materials.led,
        materials.powerRing,
        materials.paper,
        materials.cardboard,
        materials.screen,
        materials.mug,
        materials.coffee,
        materials.poster,
        materials.door,
        materials.windowDusk,
        materials.windowNight,
        materials.cdCase,
        materials.fleece,
        materials.sisal,
        materials.catGinger,
        materials.catCream,
        materials.catGrey,
        materials.lampShade,
        materials.lampBulb,
        // Slice 7. This array is hand-maintained and does not check itself:
        // a slot added above and forgotten here leaks a material — and, for
        // the two mapped ones, a texture — on every room remount.
        materials.guitarTop,
        materials.guitarBody,
        materials.fretboard,
        materials.guitarSilver,
        materials.guitarRosette,
        materials.ampTolex,
        materials.ampGrille,
        materials.ampPanel,
        materials.ampLamp,
        // Slice 8.
        materials.plantPot,
        materials.plantSoil,
        materials.plantLeaf,
        ...materials.cdSpines,
      ];
      for (const material of all) {
        if ("map" in material) material.map?.dispose();
        material.dispose();
      }
    },
  };
  return materials;
}

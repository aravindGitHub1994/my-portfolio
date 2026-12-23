// The figure's Blender body (ADR-018), worn over the joints `buildBody.ts` makes.
//
// The joints, and everything that turns them, stay the code's: a sleeve hangs
// from the shoulder pivot, a finger from the finger the typing rig taps. Only
// what is drawn changes. The headphones are the code's too, and stay on.
//
// **If the file does not arrive, the code-built figure simply stays.** The low
// tier never asks for it.

import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  SRGBColorSpace,
  Vector3,
  type Bone,
  type Object3D,
} from "three";
import {
  coatMaterial,
  growPart,
  keepOne,
  restIn,
  type Curls,
  type ModelFile,
  type Part,
} from "../scene/grownModel";
import { ARM_JOINTS, NECK_PIVOT } from "./buildBody";
import { tuckUnderBand } from "./buildHeadphones";
import { drawLeftArm, drawRightArm, SHEET_H, SHEET_W } from "./tattooArt";

/** His lips, head-local, from `build_owner.py`: the mug's rim comes to them. */
export const MODEL_LIPS = new Vector3(0, 0.0345, -0.0935);

/** Middle of each eye, head-local, from `build_owner.py`: the lids turn on it. */
const EYE = new Vector3(0.0298, 0.104, -0.0635);
const HEADPHONES_IN = 0.93;
/** From open to shut. */
const LID_TURN = 0.68;

/** How far his shirt tips when he leans back. The plain figure's tips further, but
 *  it has no collar for the neck, which stays put, to come through. */
export const MODEL_LEAN_PITCH = 0.02;

export interface WornFigure {
  /** 0 open, 1 shut. */
  blink(shut: number): void;
  /** 0 as he types, 1 round the mug's handle. Null for a body that cannot. */
  grip: ((held: number) => void) | null;
  /** After the arms have moved: the forearm shares out the hand's roll. */
  follow(): void;
  takeOff(): void;
}

/** The curls as thin tubes, tucked under the headphones' band. */
function growCurls(file: ModelFile, curls: Curls): BufferGeometry {
  const { bytes, start, note } = file;
  const { count, points, radius, at } = curls;
  const stepped = curls.stepped === 1;
  const P = new Int16Array(bytes, start + at[0], count * (stepped ? 1 : points) * 3);
  const D = stepped ? new Int8Array(bytes, start + at[1], count * (points - 1) * 3) : null;
  const C = new Uint8Array(bytes, start + at[stepped ? 2 : 1], count * 3);
  const SIDES = 3;
  const position = new Float32Array(count * points * SIDES * 3);
  const normal = new Float32Array(position.length);
  const color = new Float32Array(position.length);
  const index: number[] = [];
  const line = Array.from({ length: points }, () => new Vector3());
  const along = new Vector3();
  const u = new Vector3();
  const v = new Vector3();
  const n = new Vector3();
  const pole = new Vector3(0.31, 0.12, 0.94).normalize();
  let o = 0;
  for (let c = 0; c < count; c++) {
    for (let i = 0; i < points; i++) {
      if (!D || i === 0)
        line[i].fromArray(P, (D ? c : c * points + i) * 3).multiplyScalar(note.point);
      else
        line[i]
          .fromArray(D, (c * (points - 1) + i - 1) * 3)
          .multiplyScalar(note.step ?? 0)
          .add(line[i - 1]);
    }
    for (const q of line) tuckUnderBand(q, HEADPHONES_IN);
    const base = o / 3;
    for (let i = 0; i < points; i++) {
      along
        .subVectors(line[Math.min(i + 1, points - 1)], line[Math.max(i - 1, 0)])
        .normalize();
      u.crossVectors(along, pole).normalize();
      v.crossVectors(along, u);
      const r = radius * (1 - 0.7 * (i / (points - 1)) ** 2);
      for (let k = 0; k < SIDES; k++) {
        const a = (k / SIDES) * Math.PI * 2;
        n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
        position[o] = line[i].x + n.x * r;
        position[o + 1] = line[i].y + n.y * r;
        position[o + 2] = line[i].z + n.z * r;
        n.toArray(normal, o);
        for (let q = 0; q < 3; q++) color[o + q] = (C[c * 3 + q] / 255) ** 2;
        o += 3;
      }
      if (i === points - 1) continue;
      for (let k = 0; k < SIDES; k++) {
        const a = base + i * SIDES + k;
        const b = base + i * SIDES + ((k + 1) % SIDES);
        index.push(a, b, b + SIDES, a, b + SIDES, a + SIDES);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("normal", new BufferAttribute(normal, 3));
  geometry.setAttribute("color", new BufferAttribute(color, 3));
  geometry.setIndex(index);
  return geometry;
}

/** Skin with a sheet of tattoos over it. The sheet is clear where the skin
 *  shows, and ink never quite covers skin. */
function inkedSkin(draw: (ctx: CanvasRenderingContext2D) => void): MeshStandardMaterial {
  const canvas = document.createElement("canvas");
  canvas.width = SHEET_W;
  canvas.height = SHEET_H;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const material = new MeshStandardMaterial({
    map,
    vertexColors: true,
    roughness: SKIN_ROUGHNESS,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <map_fragment>", "")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec2 inkAt = vMapUv;
        float onSheet = step( 0.0, inkAt.y ) * step( inkAt.y, 1.0 );
        vec4 ink = texture2D( map, vec2( fract( inkAt.x ), inkAt.y ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, ink.rgb, ink.a * 0.88 * onSheet );`,
      );
  };
  material.customProgramCacheKey = () => "inkedSkin";
  return material;
}

const SKIN_ROUGHNESS = 0.62;

export function wearFigure(root: Object3D, file: ModelFile): WornFigure {
  const plain = (roughness: number, metalness = 0) =>
    new MeshStandardMaterial({ vertexColors: true, roughness, metalness });
  const materials: Record<string, MeshStandardMaterial> = {
    skin: plain(SKIN_ROUGHNESS),
    cloth: coatMaterial(0.9, 0),
    hair: coatMaterial(0.8, 0),
    curls: plain(0.8),
    eye: plain(0.12),
    lid: coatMaterial(SKIN_ROUGHNESS, 0),
    metal: plain(0.3, 0.9),
    watch: plain(0.4),
    inkR: inkedSkin(drawRightArm),
    inkL: inkedSkin(drawLeftArm),
  };

  const CASTS = new Set([
    materials.skin,
    materials.cloth,
    materials.inkR,
    materials.inkL,
  ]);

  // Everything the code drew, but for the headphones and the shadow's stand-in.
  const headphones = root.getObjectByName("headphones");
  const kept = new Set<Object3D>();
  headphones?.traverse((o) => kept.add(o));
  // Pulled in to this head, which is narrower than the plain one.
  headphones?.scale.setX(HEADPHONES_IN);
  const bare: { mesh: Mesh; mask: number }[] = [];
  root.traverse((o) => {
    if (!(o instanceof Mesh) || kept.has(o)) return;
    if (o.material instanceof Material && !o.material.colorWrite) return;
    bare.push({ mesh: o, mask: o.layers.mask });
  });
  for (const { mesh } of bare) mesh.layers.disableAll();

  // `buildBody.ts` flattens the chest, and the first breath (`idle.ts`) writes that
  // scale over. So it is breathing's rest the shirt is fitted to: fitted to the
  // built one it hung half as deep again, with the collar standing off his neck.
  const chest = root.getObjectByName("chest");
  (chest?.userData.rest as { scale: Vector3 } | undefined)?.scale.set(1, 1, 1);

  const worn: Mesh[] = [];
  const pivots: Group[] = [];
  const neck = new Matrix4().makeTranslation(NECK_PIVOT);
  const hang = (geometry: BufferGeometry, joint: Object3D, material: Material) => {
    const mesh = new Mesh(geometry, material);
    mesh.name = "figureWorn";
    // The model is written round the neck pivot. The head's own parts already
    // hang from there; the rest are carried down to the floor and then out to
    // where their joint was built.
    if (joint.name !== "headPivot")
      mesh.matrix.copy(restIn(root, joint).invert()).multiply(neck);
    mesh.matrixAutoUpdate = false;
    // His hair has a stand-in in `Shadows.tsx`, and the rest here is too small.
    mesh.castShadow =
      !joint.name.startsWith("finger") && CASTS.has(material as MeshStandardMaterial);
    mesh.receiveShadow = true;
    joint.add(mesh);
    worn.push(mesh);
    return mesh;
  };

  /** One skin over several joints. The joints are the ones the drivers already turn;
   *  three only asks a bone where it is, so any object will do for one. */
  const wrap = (part: Part, material: Material) => {
    const headUp = part.joint === "headPivot";
    const headAt = root.getObjectByName("headPivot");
    // What the points are measured in: the head's own space, or round the neck.
    const space = headUp && headAt ? restIn(root, headAt) : neck;
    const bones = part.bones!.map((name) => {
      const joint = root.getObjectByName(name);
      if (!joint) throw new Error(`[character] ${name} is missing`);
      return joint as Bone;
    });
    const mesh = new SkinnedMesh(growPart(file, part), material);
    mesh.name = "figureWorn";
    mesh.bind(
      new Skeleton(
        bones,
        bones.map((bone) => restIn(root, bone).invert().multiply(space)),
      ),
      new Matrix4(),
    );
    // Its box is measured at rest, and he gets up and walks off.
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    worn.push(mesh);
    if (part.shut) faces.push(mesh);
  };
  const faces: SkinnedMesh[] = [];

  // The joints only this skin has: three to a finger, and three along each forearm.
  const added = new Map<string, Group>();
  for (const [name, parentName, at] of file.note.joints ?? []) {
    const parent = root.getObjectByName(parentName);
    if (!parent) throw new Error(`[character] ${parentName} is missing`);
    const joint = new Group();
    joint.name = name;
    new Matrix4()
      .copy(restIn(root, parent))
      .invert()
      .multiply(neck)
      .multiply(new Matrix4().makeTranslation(...at))
      .decompose(joint.position, joint.quaternion, joint.scale);
    parent.add(joint);
    keepOne(joint);
    added.set(name, joint);
  }
  const closing = Object.entries(file.note.grip?.turns ?? {}).flatMap(([name, q]) => {
    const joint = added.get(name);
    return joint
      ? [{ joint, open: joint.quaternion.clone(), shut: joint.quaternion.clone().multiply(new Quaternion(...q)) }]
      : [];
  });
  const rolls = (["R", "L"] as const).flatMap((side) => {
    const wrist = root.getObjectByName(`wristPivot${side}`);
    const joints = [1, 2, 3].map((k) => added.get(`forearm${side}${k}`));
    const along = ARM_JOINTS.wrist.clone().sub(ARM_JOINTS.elbow).normalize();
    if (side === "L") along.x *= -1;
    return wrist && joints.every((j) => j) ? [{ wrist, joints: joints as Group[], along }] : [];
  });

  for (const part of file.note.parts) {
    if (!("points" in part) && part.bones) {
      wrap(part, materials[part.kind]);
      continue;
    }
    const joint = root.getObjectByName(part.joint);
    if (!joint) throw new Error(`[character] ${part.joint} is missing`);
    if ("points" in part) {
      hang(growCurls(file, part), joint, materials.curls);
    } else if (part.kind === "lidR" || part.kind === "lidL") {
      const pivot = new Group();
      pivot.position.copy(EYE);
      if (part.kind === "lidL") pivot.position.x *= -1;
      joint.add(pivot);
      pivots.push(pivot);
      const lid = hang(growPart(file, part), joint, materials.lid);
      lid.matrix.makeTranslation(pivot.position.clone().negate());
      pivot.add(lid);
    } else if (part.strands > 0 && part.verts === 0) {
      hang(growPart(file, part as Part, "coat"), joint, materials.hair);
    } else if (part.strands > 0) {
      hang(growPart(file, part as Part, "skin"), joint, materials[part.kind]);
      hang(growPart(file, part as Part, "coat"), joint, materials.hair);
    } else {
      hang(growPart(file, part as Part), joint, materials[part.kind]);
    }
  }
  materials.curls.color = new Color(1, 1, 1);

  return {
    grip: closing.length
      ? (held) => {
          for (const { joint, open, shut } of closing)
            joint.quaternion.slerpQuaternions(open, shut, held);
        }
      : null,
    follow() {
      for (const { wrist, joints, along } of rolls) {
        const q = wrist.quaternion;
        const roll = 2 * Math.atan2(q.x * along.x + q.y * along.y + q.z * along.z, q.w);
        for (let k = 0; k < 3; k++)
          joints[k].quaternion.setFromAxisAngle(along, (roll * (k + 1) * 3) / 10);
      }
    },
    blink(shut) {
      for (const pivot of pivots) pivot.rotation.x = -LID_TURN * shut;
      for (const face of faces)
        if (face.morphTargetInfluences) face.morphTargetInfluences[0] = shut;
    },
    takeOff() {
      for (const mesh of worn) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        if (mesh instanceof SkinnedMesh) mesh.skeleton.dispose();
      }
      for (const pivot of pivots) pivot.removeFromParent();
      for (const joint of added.values()) joint.removeFromParent();
      headphones?.scale.setX(1);
      for (const material of Object.values(materials)) {
        material.map?.dispose();
        material.dispose();
      }
      for (const { mesh, mask } of bare) mesh.layers.mask = mask;
    },
  };
}

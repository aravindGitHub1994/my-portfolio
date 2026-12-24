// Joins the pieces of a model that never move against each other (the
// `smooth-camera` branch, 2026-12-23).
//
// The room and the figure are built from some 170 small meshes, and the frame's
// cost follows that count, not the triangles in it: each mesh is its own set of
// instructions to the graphics driver. So, once, at build time, everything that
// hangs rigidly from the same moving part is baked into one mesh per material.
//
// The originals stay where they are, on no layer, so they are neither drawn nor
// cast a shadow. Whoever looks one up by name, or measures it, still can. What
// moves must be in `MOVES`, or it will be joined to its surroundings and its
// motion will not show: add a new moving part there.

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Material,
  type Object3D,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Everything some driver moves, scales, shows or hides, or gives a texture to
 *  later. Tested against `name`. */
const MOVES =
  /^(chair|doorLeaf|doorHall|mug|catToySwing|towerPower|windowNight|crtScreen|framePhoto|cat_.*|cat(Body|Chest|Neck|Ear|Hip|Knee|Limb|Paw)\d.*|tail(Tip)?\d|figure|torso|chest|headPivot|headphones|eyelids|(shoulder|elbow|wrist|hip|knee|ankle)Pivot[RL]|hand[RL]|finger[RL]\d)$/;

/** Plain colours that differ in nothing else can share one material and carry
 *  their colour in the vertices. Anything textured, glowing or see-through is
 *  joined only to its own kind: something may be driving that material. */
function plainKey(material: Material): string | null {
  if (!(material instanceof MeshStandardMaterial)) return null;
  const { map, normalMap, roughnessMap, bumpMap, emissive, emissiveMap } =
    material;
  if (map || normalMap || roughnessMap || bumpMap || emissiveMap) return null;
  if (emissive.getHex() !== 0 || material.type !== "MeshStandardMaterial")
    return null;
  return [
    material.roughness,
    material.metalness,
    material.side,
    material.flatShading,
  ].join();
}

interface Batch {
  material: Material;
  plain: boolean;
  parts: { mesh: Mesh; matrix: Matrix4 }[];
}

/** One mesh's triangles, moved into `matrix`'s space, with exactly the
 *  attributes every part of a batch shares. */
function bake(mesh: Mesh, matrix: Matrix4, plain: boolean): BufferGeometry {
  const source: BufferGeometry = mesh.geometry;
  const flat = source.index ? source.toNonIndexed() : source;
  const out = new BufferGeometry();
  const count = flat.getAttribute("position").count;
  for (const name of ["position", "normal"] as const)
    out.setAttribute(name, flat.getAttribute(name).clone());
  if (plain) {
    const { color } = mesh.material as MeshStandardMaterial;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
    out.setAttribute("color", new BufferAttribute(colors, 3));
  } else {
    const uv = flat.getAttribute("uv");
    out.setAttribute(
      "uv",
      uv ? uv.clone() : new BufferAttribute(new Float32Array(count * 2), 2),
    );
  }
  if (flat !== source) flat.dispose();
  out.applyMatrix4(matrix);
  return out;
}

/** Join what can be joined under `root`. Returns the disposal of the materials
 *  it made; the geometry goes with the caller's own traversal. */
export function mergeFixed(root: Object3D): () => void {
  const made: Material[] = [];

  const mergeUnder = (frame: Object3D) => {
    const batches = new Map<string, Batch>();
    const movers: Object3D[] = [];

    const visit = (object: Object3D, matrix: Matrix4) => {
      if (object instanceof Mesh && !(object instanceof InstancedMesh)) {
        const { material } = object;
        const geometry: BufferGeometry = object.geometry;
        if (
          object.visible &&
          !Array.isArray(material) &&
          !material.transparent &&
          !material.vertexColors &&
          geometry.getAttribute("normal") &&
          // A mirrored part would come out inside out.
          matrix.determinant() > 0
        ) {
          const plain = plainKey(material);
          const key = plain ?? material.uuid;
          const batch: Batch = batches.get(key) ?? {
            material,
            plain: plain !== null,
            parts: [],
          };
          batch.parts.push({ mesh: object, matrix });
          batches.set(key, batch);
        }
      }
      for (const child of object.children) {
        if (MOVES.test(child.name)) {
          movers.push(child);
          continue;
        }
        child.updateMatrix();
        visit(child, new Matrix4().multiplyMatrices(matrix, child.matrix));
      }
    };
    for (const child of frame.children) {
      if (MOVES.test(child.name)) {
        movers.push(child);
        continue;
      }
      child.updateMatrix();
      visit(child, child.matrix.clone());
    }

    const joined = new Group();
    joined.name = "fixedPieces";
    for (const { material, plain, parts } of batches.values()) {
      if (parts.length < 2) continue;
      const baked = parts.map(({ mesh, matrix }) => bake(mesh, matrix, plain));
      const geometry = mergeGeometries(baked);
      for (const part of baked) part.dispose();
      if (!geometry) continue;
      let shared = material;
      if (plain) {
        const white = (material as MeshStandardMaterial).clone();
        white.color = new Color(1, 1, 1);
        white.vertexColors = true;
        made.push(white);
        shared = white;
      }
      joined.add(new Mesh(geometry, shared));
      for (const { mesh } of parts) mesh.layers.disableAll();
    }
    for (const mover of movers) mergeUnder(mover);
    if (joined.children.length > 0) frame.add(joined);
  };

  mergeUnder(root);
  return () => {
    for (const material of made) material.dispose();
  };
}

"use client";

// Shadows (ADR-016 §4). Two kinds, for two jobs:
//
//  - CONTACT shadows, on every tier: a soft dark patch where a thing meets the
//    surface under it. They are what stops a figure, a chair or a cat looking
//    as if it floats, and they follow their object, which the ending needs.
//  - One real MOONLIGHT shadow, on the high tier only, cast by the window
//    light in `Lighting.tsx`.
//
// Neither is a rung on the shed ladder: a shadow vanishing from under a
// walking figure is a visible pop (ADR-014 §5's test for a rung).
//
// It sits beside the room and the figure rather than inside either, because it
// needs both, and `RoomScene` may not know there is a figure.

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  BufferGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Object3D,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { DESK_SIZE } from "../builders/desk";

interface Contact {
  /** Name of the object the patch follows. */
  follow: string;
  /** Offset from that object's origin. */
  /** Keep the patch on the floor instead of at the object's height. */
  ground?: boolean;
  width: number;
  depth: number;
  /** Darkness at the centre, 0..1. */
  strength: number;
  /** 0 is a round patch; toward 1 it fills its rectangle with a soft rim. */
  box?: number;
}

const CONTACTS: Contact[] = [
  // One under each shoe, on the floor whatever the shoe is doing.
  { follow: "anklePivotR", ground: true, width: 0.3, depth: 0.4, strength: 0.7 },
  { follow: "anklePivotL", ground: true, width: 0.3, depth: 0.4, strength: 0.7 },
  { follow: "chair", width: 0.8, depth: 0.8, strength: 0.7 },
  {
    follow: "desk",
    width: DESK_SIZE.width + 0.25,
    depth: DESK_SIZE.depth + 0.25,
    strength: 0.5,
    box: 0.6,
  },
  { follow: "catTree", width: 0.95, depth: 0.95, strength: 0.7, box: 0.3 },
  { follow: "cat_ivy", width: 0.42, depth: 0.42, strength: 0.7 },
  { follow: "cat_nimbus", width: 0.42, depth: 0.42, strength: 0.7 },
  { follow: "lamp", width: 0.46, depth: 0.46, strength: 0.6 },
  { follow: "amp", width: 0.46, depth: 0.78, strength: 0.7, box: 0.5 },
  { follow: "guitarStand", width: 0.5, depth: 0.5, strength: 0.6 },
];
/** How far a patch floats above its surface; clear of depth-buffer noise. */
const LIFT = 0.004;

/** Room pieces that never move. Their shadow is cast by ONE merged copy: a
 *  shadow pass is paid per object drawn, and this scene's cost is its draw
 *  calls, not its triangles. The chair and the cats are left out because the
 *  ending moves them. */
const STATIC_CASTERS = [
  "desk",
  "tower",
  "crt",
  "speaker",
  "lamp",
  "amp",
  "guitarStand",
  "guitarAcoustic",
  "guitarElectric",
  "catTree",
  "plant",
];
const MOVING_CASTERS = ["figure", "chair", "cat_ivy", "cat_nimbus"];
/** Smaller than this and its shadow is under a texel of the map. */
const MIN_CASTER_RADIUS = 0.045;
/** Head and hair, as one ball on the head pivot. The curls are 45 k triangles
 *  of instances, and at this size their shadow is a ball anyway. */
const HAIR_BALL = { y: 0.13, radius: 0.165 } as const;
/** Things in a pool of light rather than in its way. */
const NEVER_CAST = ["lampShade", "lampBulb"];

function contactMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec2 shape;
      varying vec2 vShape;
      varying vec2 vAt;
      void main() {
        vShape = shape;
        vAt = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vShape;
      varying vec2 vAt;
      void main() {
        vec2 q = max(abs(vAt) - vShape.y, 0.0) / (1.0 - vShape.y);
        float edge = 1.0 - smoothstep(0.0, 1.0, length(q));
        gl_FragColor = vec4(0.0, 0.0, 0.0, vShape.x * edge);
      }
    `,
  });
}

function ContactShadows() {
  const scene = useThree((state) => state.scene);

  const mesh = useMemo(() => {
    const geometry = new PlaneGeometry(1, 1);
    geometry.rotateX(-Math.PI / 2);
    const shape = new Float32Array(CONTACTS.length * 2);
    CONTACTS.forEach((contact, i) => {
      shape[i * 2] = contact.strength;
      shape[i * 2 + 1] = contact.box ?? 0;
    });
    geometry.setAttribute("shape", new InstancedBufferAttribute(shape, 2));
    const patches = new InstancedMesh(
      geometry,
      contactMaterial(),
      CONTACTS.length,
    );
    patches.name = "contactShadows";
    // The bounds are taken from wherever the patches first were, and they
    // move; one draw call is not worth culling wrongly.
    patches.frustumCulled = false;
    return patches;
  }, []);

  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as ShaderMaterial).dispose();
      mesh.dispose();
    },
    [mesh],
  );

  const patches = useRef<InstancedMesh>(null);
  const followed = useRef<(Object3D | null)[]>([]);
  const scratch = useRef({
    at: new Vector3(),
    last: CONTACTS.map(() => new Vector3(NaN, NaN, NaN)),
    turn: new Quaternion(),
    size: new Vector3(),
    matrix: new Matrix4(),
  });

  useFrame(() => {
    const target = patches.current;
    if (!target) return;
    const { at, last, turn, size, matrix } = scratch.current;
    let changed = false;
    for (let i = 0; i < CONTACTS.length; i++) {
      const contact = CONTACTS[i];
      let object = followed.current[i];
      if (!object?.parent) {
        object = scene.getObjectByName(contact.follow) ?? null;
        followed.current[i] = object;
      }
      if (object) object.getWorldPosition(at);
      else at.set(0, -10, 0); // nothing by that name: out of sight
      if (at.equals(last[i])) continue;
      last[i].copy(at);
      // A foot below the floor belongs to somebody who has left.
      if (contact.ground && at.y > 0) at.y = 0;
      // A cat in the air says what is under it.
      const surface: unknown = object?.userData.surfaceY;
      if (typeof surface === "number") at.y = surface;
      at.y += LIFT;
      size.set(contact.width, 1, contact.depth);
      target.setMatrixAt(i, matrix.compose(at, turn, size));
      changed = true;
    }
    if (changed) target.instanceMatrix.needsUpdate = true;
  });

  return <primitive ref={patches} object={mesh} />;
}

/** Marks what casts and what receives the moonlight shadow. The light itself
 *  is `Lighting`'s, which owns everything else about it. */
function MoonlightShadow() {
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    const room = scene.getObjectByName("roomSet");
    const figure = scene.getObjectByName("figure");
    if (!room) return;
    room.updateWorldMatrix(true, true);

    for (const root of [room, figure]) {
      root?.traverse((object) => {
        if (object instanceof Mesh && !object.material.transparent)
          object.receiveShadow = true;
      });
    }

    const parts: BufferGeometry[] = [];
    const toRoom = new Matrix4().copy(room.matrixWorld).invert();
    for (const child of room.children) {
      if (!STATIC_CASTERS.includes(child.name)) continue;
      child.traverse((object) => {
        if (!(object instanceof Mesh) || object instanceof InstancedMesh) return;
        if (NEVER_CAST.includes(object.name)) return;
        const source: BufferGeometry = object.geometry;
        // Positions only, unindexed, so any two pieces can be joined.
        const part = new BufferGeometry();
        const flat = source.index ? source.toNonIndexed() : source;
        part.setAttribute("position", flat.getAttribute("position").clone());
        if (flat !== source) flat.dispose();
        part.applyMatrix4(
          new Matrix4().multiplyMatrices(toRoom, object.matrixWorld),
        );
        parts.push(part);
      });
    }
    const merged = parts.length > 0 ? mergeGeometries(parts) : null;
    for (const part of parts) part.dispose();
    // Draws nothing itself; it exists for the shadow pass.
    const material = new MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
    });
    let caster: Mesh | null = null;
    if (merged) {
      caster = new Mesh(merged, material);
      caster.name = "staticShadowCaster";
      caster.castShadow = true;
      room.add(caster);
    }

    for (const name of MOVING_CASTERS) {
      scene.getObjectByName(name)?.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        const geometry: BufferGeometry = object.geometry;
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        object.castShadow =
          !(object instanceof InstancedMesh) &&
          (geometry.boundingSphere?.radius ?? 0) >= MIN_CASTER_RADIUS;
      });
    }

    const ball = new Mesh(
      new SphereGeometry(HAIR_BALL.radius, 12, 8),
      material,
    );
    ball.position.y = HAIR_BALL.y;
    ball.castShadow = true;
    scene.getObjectByName("headPivot")?.add(ball);

    return () => {
      ball.removeFromParent();
      ball.geometry.dispose();
      caster?.removeFromParent();
      merged?.dispose();
      material.dispose();
    };
  }, [scene]);

  // Every other frame. Nothing that casts here moves far in a sixtieth of a
  // second, and the pass is the dearest thing the shadow costs.
  const skip = useRef(false);
  useFrame(({ gl }) => {
    gl.shadowMap.autoUpdate = false;
    skip.current = !skip.current;
    if (!skip.current) gl.shadowMap.needsUpdate = true;
  });

  return null;
}

export function Shadows({ moonlight }: { moonlight: boolean }) {
  return (
    <>
      <ContactShadows />
      {moonlight && <MoonlightShadow />}
    </>
  );
}

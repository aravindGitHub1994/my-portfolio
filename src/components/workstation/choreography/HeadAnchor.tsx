"use client";

// Projects the figure's head to viewport coordinates each frame (ADR-016 §1),
// for the speech bubble: the twin of `PowerButtonAnchor`, and for the same
// reason. The words have to be DOM to be sharp and to be announced, so the
// DOM is told where the head is.
//
// It reads the live head pivot rather than a constant, because the head sways,
// tips to the mug, and in the ending stands up and walks off.

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  Box3,
  PerspectiveCamera,
  Vector3,
  type Camera,
  type Object3D,
} from "three";
import { experienceState } from "@/lib/experienceState";

/** Head-pivot-local points: the middle of the skull and hair, and the front of
 *  the beard where a mouth would be. */
const HEAD_LOCAL = new Vector3(0, 0.12, 0);
const MOUTH_LOCAL = new Vector3(0, 0.05, -0.11);
/** The headphone cups: left, then right. */
const EARS_LOCAL = [
  new Vector3(-0.136, 0.109, 0.012),
  new Vector3(0.136, 0.109, 0.012),
] as const;
/** Skull plus hair, in metres. */
const HEAD_RADIUS = 0.175;

/** What each keep-clear rectangle is measured from. None of them moves, so the
 *  world box is taken once and only the projection is per frame. */
const KEEP_CLEAR = [
  ["glass", ["crtScreen"]],
  ["monitor", ["crt"]],
  ["cats", ["cat_ivy", "cat_nimbus"]],
] as const;

/** Project a box's corners and write the rectangle round them. */
function projectBox(
  box: Box3,
  camera: Camera,
  corner: Vector3,
  out: { left: number; top: number; right: number; bottom: number },
): void {
  out.left = out.top = 1;
  out.right = out.bottom = 0;
  for (let i = 0; i < 8; i++) {
    corner
      .set(
        i & 1 ? box.max.x : box.min.x,
        i & 2 ? box.max.y : box.min.y,
        i & 4 ? box.max.z : box.min.z,
      )
      .project(camera);
    if (corner.z > 1) continue; // behind the camera, so mirrored
    const x = (corner.x + 1) / 2;
    const y = (1 - corner.y) / 2;
    out.left = Math.min(out.left, x);
    out.right = Math.max(out.right, x);
    out.top = Math.min(out.top, y);
    out.bottom = Math.max(out.bottom, y);
  }
}

export function HeadAnchor() {
  const head = useRef<Object3D | null>(null);
  const world = useRef(new Vector3());
  const ndc = useRef(new Vector3());
  const boxes = useRef<Box3[]>([]);

  useFrame(({ camera, scene }) => {
    // Found once and kept while it is still in the scene; a harness swap or a
    // tier change builds a new figure.
    if (!head.current?.parent) {
      head.current = scene.getObjectByName("headPivot") ?? null;
      boxes.current = KEEP_CLEAR.map(([, names]) => {
        const box = new Box3();
        for (const name of names) {
          const object = scene.getObjectByName(name);
          if (object) box.expandByObject(object);
        }
        return box;
      });
    }
    for (let i = 0; i < boxes.current.length; i++) {
      if (boxes.current[i].isEmpty()) continue;
      projectBox(
        boxes.current[i],
        camera,
        ndc.current,
        experienceState.keepClear[KEEP_CLEAR[i][0]],
      );
    }
    const anchor = experienceState.headAnchor;
    if (!head.current || !(camera instanceof PerspectiveCamera)) {
      anchor.onScreen = false;
      return;
    }
    const p = world.current.copy(HEAD_LOCAL);
    head.current.localToWorld(p);
    const distance = p.distanceTo(camera.position);
    const v = ndc.current.copy(p).project(camera);
    anchor.x = (v.x + 1) / 2;
    anchor.y = (1 - v.y) / 2;
    // Behind the camera, `project` returns a mirrored point with z > 1.
    anchor.onScreen = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
    anchor.radius =
      HEAD_RADIUS /
      (2 * distance * Math.tan((camera.fov * Math.PI) / 360));
    head.current.localToWorld(p.copy(MOUTH_LOCAL)).project(camera);
    anchor.mouthX = (p.x + 1) / 2;
    anchor.mouthY = (1 - p.y) / 2;
    head.current.localToWorld(p.copy(EARS_LOCAL[0]));
    const left = p.distanceToSquared(camera.position);
    head.current.localToWorld(p.copy(EARS_LOCAL[1]));
    if (left < p.distanceToSquared(camera.position))
      head.current.localToWorld(p.copy(EARS_LOCAL[0]));
    p.project(camera);
    anchor.earX = (p.x + 1) / 2;
    anchor.earY = (1 - p.y) / 2;
  });

  return null;
}

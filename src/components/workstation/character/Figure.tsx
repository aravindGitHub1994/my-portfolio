"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import {
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type Object3D,
} from "three";
import {
  buildBody,
  NECK_PIVOT,
  type CharacterPalette,
  type DetailLevel,
} from "./buildBody";
import { buildHead } from "./buildHead";
import { buildHeadphones } from "./buildHeadphones";
import { buildHair } from "./buildHair";
import { buildBeard } from "./buildBeard";
import { buildWardrobe } from "./buildWardrobe";
import { createSkinMaterial, createForearmMaterial } from "./skinTexture";
import { createIdle, LID_REST, type IdleUpdate } from "./idle";
import {
  MODEL_LEAN_PITCH,
  MODEL_LIPS,
  wearFigure,
  type WornFigure,
} from "./figureModel";
import {
  keepRest,
  loadModel,
  settle,
  type ModelFile,
} from "../scene/grownModel";
import { effectsState } from "../scene/sheddable";
import { mergeFixed } from "../scene/mergeFixed";
import { createTyping, type TypingUpdate } from "./typing";
import { createMugSip, lipsAtSip, type MugSip } from "./mugSip";
import { armPoseRef, createArmPose, type ArmPoseDriver } from "./armPose";
import { createWalk, type Walk } from "./walk";
import { endingActive, endingSeconds, endingState } from "@/lib/ending";
import { markLoad } from "@/lib/loadProgress";

const HEAD_TILT = -0.06;
/** The front of the plain figure's moustache, head-local. */
const PLAIN_LIPS = new Vector3(0, 0.045, -0.124);

/**
 * The figure (plan-0009 §1.1 + 1.3): seeded parametric builders under a
 * color-zoned palette — skin (canvas albedo, tattooed right forearm),
 * black tee, jeans, sneakers, smartwatch, gold hoops (ADR-012 §2/§3), headphones (ADR-017 §5).
 * On the high tier `figureModel.ts` dresses it in its Blender body (ADR-018).
 * The idle + typing drivers write to object refs from useFrame; frame
 * loops never touch React state.
 */
export function Figure({
  seed = 1998,
  detail = "high",
}: {
  seed?: number;
  detail?: DetailLevel;
}) {
  /** His Blender body (ADR-018), once it has arrived. */
  const [model, setModel] = useState<ModelFile | null>(null);
  const worn = useRef<WornFigure | null>(null);
  const lids = useRef<Object3D | null>(null);
  const idle = useRef<IdleUpdate | null>(null);
  const typing = useRef<TypingUpdate | null>(null);
  const armPose = useRef<ArmPoseDriver | null>(null);
  const sip = useRef<MugSip | null>(null);
  const walk = useRef<Walk | null>(null);
  const walking = useRef(false);
  /** Dev-only: a hold time parked here by `window.__sipNow()`, consumed on
   *  the next frame. It cannot be started straight from the console —
   *  `start` has to be handed the same clock the ticks read, and only the
   *  frame loop has it. */
  const sipRequest = useRef(0);

  const figure = useMemo(() => {
    // Fallback clay (only used if a palette slot is missing).
    const material = new MeshStandardMaterial({
      color: "#a89a8c",
      roughness: 0.95,
      metalness: 0,
    });
    // Hair + beard: near-black brown, matte.
    const hairMaterial = new MeshStandardMaterial({
      color: "#2d2620",
      roughness: 0.95,
      metalness: 0,
    });
    // 1.3 color zones — all effect colors, not UI tokens. Skin albedos
    // are canvas bakes generated once here (skinTexture.ts).
    const palette: CharacterPalette = {
      skin: createSkinMaterial(seed),
      forearmR: createForearmMaterial(seed),
      tee: new MeshStandardMaterial({ color: "#26262a", roughness: 0.92 }),
      jeans: new MeshStandardMaterial({ color: "#3d4d68", roughness: 0.9 }),
      sneaker: new MeshStandardMaterial({ color: "#d8d5cc", roughness: 0.85 }),
      watch: new MeshStandardMaterial({ color: "#17181c", roughness: 0.5 }),
      watchStrap: new MeshStandardMaterial({ color: "#33363d", roughness: 0.7 }),
      earring: new MeshStandardMaterial({
        color: "#c9a86a",
        roughness: 0.35,
        metalness: 0.8,
      }),
      headband: new MeshStandardMaterial({ color: "#e9e7e1", roughness: 0.62 }),
      cup: new MeshStandardMaterial({
        color: "#b4b6b8",
        roughness: 0.42,
        metalness: 0.35,
      }),
      cushion: new MeshStandardMaterial({ color: "#1d1d20", roughness: 0.85 }),
      cupWorks: new MeshStandardMaterial({ color: "#d3d4d2", roughness: 0.7 }),
      cupCover: new MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.08,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
    };
    const opts = { seed, detail, material: palette.skin, palette };
    const hairOpts = { seed, detail, material: hairMaterial, palette };
    const root = new Group();
    root.name = "figure";

    const body = buildBody(opts);

    // Head pivot at the neck: sway rotates skull, hair, and beard together.
    const headPivot = new Group();
    headPivot.name = "headPivot";
    headPivot.position.copy(NECK_PIVOT);
    headPivot.rotation.x = HEAD_TILT; // slight, toward the screen
    headPivot.add(
      buildHead(opts),
      buildHair(hairOpts),
      buildBeard(hairOpts),
      buildHeadphones(opts),
    );

    // The smartwatch hangs off the left elbow pivot (ADR-013 §1) so it
    // rides the forearm through every pose. `buildWardrobe` returns
    // elbow-local geometry; falling back to `root` would place it in body
    // space, which is only correct at the rest pose — so make the missing
    // pivot loud rather than silently wrong.
    const elbowL = body.getObjectByName("elbowPivotL");
    if (!elbowL) throw new Error("[character] elbowPivotL missing from body rig");
    elbowL.add(buildWardrobe(opts));

    const torso = body.getObjectByName("torso");
    if (!torso) throw new Error("[character] torso missing from body rig");
    torso.add(headPivot);
    root.add(body);
    const disposeMerged = mergeFixed(root);
    keepRest(root);
    return { root, material, hairMaterial, palette, disposeMerged };
  }, [seed, detail]);

  useEffect(() => {
    if (detail !== "high") return;
    const stop = new AbortController();
    loadModel("figure", stop.signal)
      .then(setModel)
      .catch(() => {
        // Missing is a supported state: the code-built figure stays.
      });
    return () => stop.abort();
  }, [detail]);

  useEffect(() => {
    const { root } = figure;
    // The drivers below take the pose they find as the one to return to.
    if (model) {
      settle(root);
      worn.current = wearFigure(root, model);
    }

    // ADR-015 milestone 2b: the figure's memo has run. Room and figure build
    // independently and can finish in either order, so the loader credits
    // them separately (see `loadProgress.ts`) rather than guessing which one
    // "the scene" is.
    markLoad("figure");

    const chest = root.getObjectByName("chest");
    const head = root.getObjectByName("headPivot");
    const eyelids = root.getObjectByName("eyelids");
    lids.current = eyelids ?? null;
    if (chest && head && eyelids) {
      idle.current = createIdle({ chest, head, eyelids }, seed);
    }

    // Arm-pose driver (1.2): owns the four rig pivots 1.1 introduced. The
    // pivots are required, not optional — without them the power press,
    // the mouse reach and the mug sip all fail together, so a missing one
    // is worth the same loud failure `elbowPivotL` already gets. Built
    // before the typing rig, which needs it: 4.1's scheduler drives poses
    // and its taps consult `busy()`.
    const shoulderR = root.getObjectByName("shoulderPivotR");
    const shoulderL = root.getObjectByName("shoulderPivotL");
    const elbowR = root.getObjectByName("elbowPivotR");
    const elbowL = root.getObjectByName("elbowPivotL");
    const wristL = root.getObjectByName("wristPivotL");
    const wristR = root.getObjectByName("wristPivotR");
    if (shoulderR && shoulderL && elbowR && elbowL && wristL && head) {
      armPose.current = createArmPose(
        { shoulderR, shoulderL, elbowR, elbowL, wristL },
        lipsAtSip(model ? MODEL_LIPS : PLAIN_LIPS, HEAD_TILT),
        model?.note.grip,
      );
    } else {
      console.error("[character] arm rig pivots missing — poses disabled");
    }
    // Publish for readers outside this subtree (2.3's press has to move
    // the right arm from a component mounted under RoomScene). Null when
    // the rig is missing, which is why `powerPress` has a reach timeout
    // rather than waiting forever for a contact that cannot come.
    armPoseRef.current = armPose.current;

    // The way out (ADR-016 §6). Missing joints cost him the walk and nothing
    // else: the ending still plays around a man who stays put.
    const part = (name: string) => root.getObjectByName(name);
    const torso = part("torso");
    const legs = ["R", "L"].flatMap((side) => {
      const hip = part(`hipPivot${side}`);
      const knee = part(`kneePivot${side}`);
      const ankle = part(`anklePivot${side}`);
      return hip && knee && ankle ? [{ hip, knee, ankle }] : [];
    });
    if (
      torso &&
      legs.length === 2 &&
      shoulderR &&
      shoulderL &&
      elbowR &&
      elbowL &&
      wristR &&
      wristL
    ) {
      walk.current = createWalk({
        root,
        torso,
        legs,
        arms: [
          { shoulder: shoulderR, elbow: elbowR, wrist: wristR },
          { shoulder: shoulderL, elbow: elbowL, wrist: wristL },
        ],
      });
    } else {
      console.error("[character] leg rig missing — he cannot leave");
    }

    // Typing rig: the eight named fingers + both hands + the chest. The
    // finger ORDER is load-bearing — 4.1 maps indices 0–3 to the right arm
    // and 4–7 to the left to suspend taps per arm.
    const fingers: Object3D[] = [];
    for (const side of ["R", "L"]) {
      for (let f = 0; f < 4; f++) {
        const finger = root.getObjectByName(`finger${side}${f}`);
        if (finger) fingers.push(finger);
      }
    }
    const handR = root.getObjectByName("handR");
    const handL = root.getObjectByName("handL");

    // The mug sequence (4.2). Needs the left hand as the frame the mug is
    // carried in, and the pose driver to sequence — without either, the
    // scheduler falls back to 4.1's bare reach rather than losing the
    // behaviour, which is also what happens in a scene with no mug in it.
    if (armPose.current && handL) {
      sip.current = createMugSip(
        armPose.current,
        handL,
        fingers.slice(4),
        model?.note.grip && worn.current?.grip
          ? { grip: model.note.grip, close: worn.current.grip }
          : undefined,
      );
    }

    if (chest && fingers.length === 8 && handR && handL) {
      typing.current = createTyping(
        {
          fingers,
          hands: [handR, handL],
          chest,
          armPose: armPose.current,
          sip: sip.current,
          leanPitch: model ? MODEL_LEAN_PITCH : undefined,
        },
        seed,
      );
    }

    // Dev-only QA handle, the `__fidelity` pattern: 1.2's acceptance is
    // "calling goTo from the console moves the correct arm", and this is
    // what makes that sentence executable.
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
      window.__armPose = armPose.current ?? undefined;
      // The scheduler starts a sip on an 11–30 s seeded gap, which is a
      // long time to sit in front of a harness waiting to look at one.
      window.__sipNow = (holdS = 2.5) => {
        sipRequest.current = holdS;
      };
    }

    // Poly budget (1.1 acceptance: recorded, target < 60 k) — instances
    // counted at full weight.
    let tris = 0;
    root.traverse((obj) => {
      if (obj instanceof Mesh) {
        const geometry = obj.geometry;
        const per =
          (geometry.index?.count ?? geometry.attributes.position.count) / 3;
        tris += per * (obj instanceof InstancedMesh ? obj.count : 1);
      }
    });
    console.info(
      `[character] ~${Math.round(tris).toLocaleString()} tris (detail: ${detail})`,
    );

    return () => {
      // Before anything else: the mug belongs to the room, and unmounting
      // mid-sip must not leave it floating where the hand happened to be.
      sip.current?.release();
      sip.current = null;
      if (walking.current) walk.current?.reset();
      walking.current = false;
      walk.current = null;
      idle.current = null;
      typing.current = null;
      armPose.current = null;
      armPoseRef.current = null;
      if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
        window.__armPose = undefined;
        window.__sipNow = undefined;
      }
      worn.current?.takeOff();
      worn.current = null;
    };
  }, [figure, seed, detail, model]);

  // After the one above, whose cleanup still needs all of it.
  useEffect(() => {
    const { root, material, hairMaterial, palette, disposeMerged } = figure;
    return () => {
      root.traverse((obj) => {
        if (obj instanceof Mesh) obj.geometry.dispose();
      });
      disposeMerged();
      material.dispose();
      hairMaterial.dispose();
      for (const zone of Object.values(palette)) {
        if (zone instanceof MeshStandardMaterial) {
          zone.map?.dispose();
          zone.dispose();
        }
      }
    };
  }, [figure]);

  // Half-rate idle when the ladder has shed `idleDensity` (§7.2). The
  // driver is still fed the true elapsed time, so breath and sway stay on
  // their real periods and simply update in coarser steps — skipping the
  // *call* rather than slowing the *clock* is what keeps a shed figure
  // from drifting out of phase with the typing rig beside it.
  const oddFrame = useRef(false);

  useFrame(({ clock }, delta) => {
    oddFrame.current = !oddFrame.current;
    if (effectsState.idleDensity || oddFrame.current) {
      idle.current?.(clock.elapsedTime, delta);
      // The plain figure's lids are a bar that grows; these are lids.
      if (lids.current)
        worn.current?.blink((lids.current.scale.y - LID_REST) / (1 - LID_REST));
    }
    // Poses run at full rate even when idle density is shed: a reach is a
    // deliberate movement the visitor is watching, not garnish, and
    // halving its rate would read as a dropped frame rather than as calm.
    //
    // Ahead of the typing rig, not after it: the rig's scheduler starts
    // poses and its taps consult `busy()`, so it wants this frame's pose
    // state rather than the previous frame's.
    armPose.current?.(clock.elapsedTime, delta);
    // Dev-only sip trigger. The whole branch is behind a NODE_ENV literal
    // so it is eliminated from the production bundle rather than costing a
    // comparison per frame forever.
    if (process.env.NODE_ENV !== "production") {
      if (sipRequest.current > 0 && sip.current && !armPose.current?.busy("L")) {
        sip.current.start(clock.elapsedTime, sipRequest.current);
        sipRequest.current = 0;
      }
    }
    typing.current?.(clock.elapsedTime);

    // Last, so that when he is on his feet nothing else has the final word on
    // his arms. Both hands are home by then: the ending waits for them.
    const driver = armPose.current;
    endingState.handsBusy = driver
      ? driver.busy("L") || driver.busy("R")
      : false;
    const stands = endingActive() ? endingSeconds("stands") : 0;
    if (stands > 0) {
      if (!walking.current) sip.current?.release();
      walking.current = true;
      walk.current?.apply(
        stands,
        endingSeconds("walks"),
        endingSeconds("lampOff"),
      );
    } else if (walking.current) {
      walking.current = false;
      walk.current?.reset();
    }
    // After everything that can turn a wrist.
    worn.current?.follow();
  });

  return <primitive object={figure.root} />;
}

declare global {
  interface Window {
    __armPose?: ArmPoseDriver;
    /** Start a mug sip on the next frame (dev only). */
    __sipNow?: (holdS?: number) => void;
  }
}

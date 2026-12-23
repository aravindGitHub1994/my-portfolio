"use client";

// The cats' frame loop (plan-0010 §5.2, ADR-016 §6) — thin on purpose.
// `catIdle.ts` drives the tails and ears, `catPlay.ts` the rest; this finds the
// joints and ticks them both.
//
// **The file is `CatMotion.tsx`, not `CatIdle.tsx`, and has to be.** The
// driver's name is fixed by the plan, and a `CatIdle.tsx` beside a
// `catIdle.ts` differs from it only in casing — which resolves fine on Linux
// and makes `./CatIdle` ambiguous on the macOS and Windows filesystems this
// repo is actually developed on (tsc rejects it outright: TS1149).
//
// **Why a component and not a loop in `RoomScene`.** The room is otherwise a
// static memo: it builds a `Group` once and hands it to a `<primitive>`, and
// giving that component a `useFrame` would mean the whole set re-runs a
// callback every frame to move two tails. Keeping the loop in its own leaf is
// also what lets the tails ride the shed ladder without `RoomScene` knowing
// the ladder exists — the same split `TowerPower` uses for the press.

import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group, Object3D } from "three";
import { CAT_LEGS } from "./cat";
import { SITTING, wearCat, type WornCat } from "./catModel";
import { loadModel, type ModelFile } from "../scene/grownModel";
import { effectsState } from "../scene/sheddable";
import { stopProgress } from "@/lib/chapters";
import { playMeow } from "@/lib/audio";
import {
  catsLeavingSeconds,
  endingActive,
  endingSeconds,
  endingState,
} from "@/lib/ending";
import { experienceState } from "@/lib/experienceState";
import { propHandles } from "../scene/propHandles";
import { createCatIdle, type CatIdleUpdate, type CatRig } from "./catIdle";
import { createCatLeave, LOAF_WALK, type CatLeave } from "./catLeave";
import {
  createCatPlay,
  RISE,
  type CatBody,
  type CatPlay,
  type FrontLeg,
} from "./catPlay";

/** The stop that is about them, and how near counts as arriving. */
const CAT_STOP = stopProgress("cat");
const ARRIVED = 0.004;
/** …and how near counts as being on the way there. */
const APPROACH = 0.09;

/** How many cats to look for. `RoomScene` places two and `buildCat`'s
 *  `index` is typed `0 | 1`; a third would need a name here. */
const CAT_INDICES = [0, 1] as const;
const CATS = ["ivy", "nimbus"] as const;

interface Restore {
  obj: Object3D;
  x: number;
  y: number;
  z: number;
}

export function CatMotion({
  root,
  seed = 1998,
  models = true,
}: {
  root: Group;
  seed?: number;
  /** Fetch the Blender bodies (ADR-018); false keeps the code-built ones. */
  models?: boolean;
}) {
  const [files, setFiles] = useState<ModelFile[] | null>(null);
  const update = useRef<CatIdleUpdate | null>(null);
  const play = useRef<CatPlay | null>(null);
  const watched = useRef(false);
  const leaveRigs = useRef<(() => CatLeave[]) | null>(null);
  const leaving = useRef<CatLeave[] | null>(null);
  const gone = useRef(false);
  const oddFrame = useRef(false);
  const worn = useRef<(WornCat & { cat: Object3D })[]>([]);

  useEffect(() => {
    if (!models) return;
    const stop = new AbortController();
    // Both or neither: one of each kind would look like a mistake.
    Promise.all(CATS.map((who) => loadModel(who, stop.signal)))
      .then(setFiles)
      .catch(() => {
        // Missing is a supported state: the code-built cats stay.
      });
    return () => stop.abort();
  }, [models]);

  useEffect(() => {
    // Before anything below reads a joint, because this moves some of them.
    const dressed = files
      ? CAT_INDICES.flatMap((i) => {
          const cat = root.getObjectByName(`cat_${CATS[i]}`);
          return cat ? [{ cat, ...wearCat(cat, CATS[i], i, files[i]) }] : [];
        })
      : [];
    worn.current = dressed;
    const takeOff = () => {
      worn.current = [];
      for (const one of dressed) one.takeOff();
    };
    const rigs: CatRig[] = [];
    const restore: Restore[] = [];

    for (const i of CAT_INDICES) {
      const tail = root.getObjectByName(`tail${i}`);
      const tip = root.getObjectByName(`tailTip${i}`);
      if (!tail || !tip) {
        // Loud but not fatal, unlike `elbowPivotL`: a still tail is a cosmetic
        // loss, not a mis-placed prop, so the room is still worth rendering.
        console.error(`[cats] tail${i}/tailTip${i} missing — that tail cannot move`);
        continue;
      }
      const ears = ["R", "L"]
        .map((s) => root.getObjectByName(`catEar${i}${s}`))
        .filter((e): e is Object3D => !!e);
      if (ears.length < 2) {
        console.error(`[cats] catEar${i}{R,L} missing — no flick for that cat`);
      }
      rigs.push({ tail, tip, ears });
      for (const obj of [tail, tip, ...ears]) {
        restore.push({
          obj,
          x: obj.rotation.x,
          y: obj.rotation.y,
          z: obj.rotation.z,
        });
      }
    }

    if (!rigs.length) return takeOff;
    const idle = createCatIdle(rigs, seed);
    update.current = idle;

    const find = (name: string) => root.getObjectByName(name);
    const frontLeg = (i: number, side: "R" | "L"): FrontLeg | null => {
      const hip = find(`catHip${i}F${side}`);
      const knee = find(`catKnee${i}F${side}`);
      if (!hip || !knee) return null;
      const limbs: Object3D[] = [];
      hip.traverse((o) => {
        if (o.name.startsWith("catLimb")) limbs.push(o);
      });
      return { hip, knee, limbs };
    };
    const bodies: CatBody[] = [];
    for (const i of CAT_INDICES) {
      const neck = find(`catNeck${i}`);
      const body = find(`catBody${i}`);
      const chest = find(`catChest${i}`);
      const right = frontLeg(i, "R");
      const left = frontLeg(i, "L");
      if (neck && body && chest && right && left)
        bodies.push({
          neck,
          body,
          chest,
          right,
          left,
          legs: files ? SITTING[CATS[i]].legs : CAT_LEGS,
          rise: files ? SITTING[CATS[i]].rise : RISE,
        });
    }
    if (bodies.length === CAT_INDICES.length) {
      play.current = createCatPlay(
        bodies,
        find("catToySwing") ?? null,
        idle.flick,
        seed,
      );
      // Built on the way out rather than here: the door is published by an
      // effect of the room's, and most visits never need any of this.
      leaveRigs.current = () => {
        const door = propHandles.wayOut?.door;
        if (!door) return [];
        return CAT_INDICES.flatMap((i) => {
          const who = CATS[i];
          const cat = find(`cat_${who}`);
          const tail = find(`tail${i}`);
          if (!cat || !tail) return [];
          const legs = ["FR", "FL", "BR", "BL"].flatMap((leg) => {
            const hip = find(`catHip${i}${leg}`);
            const knee = find(`catKnee${i}${leg}`);
            const paw = find(`catPaw${i}${leg}`);
            return hip && knee && paw ? [{ hip, knee, paw }] : [];
          });
          if (legs.length < 4) return [];
          const hidden: Object3D[] = [];
          const sitting = cat.children.filter((o) => o.name.startsWith("catSitting"));
          cat.traverse((o) => {
            if (o.name.startsWith("catLimb") || o.name.startsWith(`catPaw${i}B`))
              hidden.push(o);
          });
          const { neck, body, chest } = bodies[i];
          return [
            createCatLeave(
              {
                root: cat,
                neck,
                body,
                chest,
                tail,
                legs,
                hidden,
                sitting,
                stance: files ? SITTING[who].legs : CAT_LEGS,
                walk: files ? SITTING[who].walk : LOAF_WALK,
              },
              who,
              door,
              () => {
                idle.flick(i, 0);
                // Not on a skip, which runs her past her look back at once.
                if (endingState.phase !== "card") playMeow("ivy");
              },
            ),
          ];
        });
      };
    } else {
      console.error("[cats] a neck, body or front leg is missing — they only wag");
    }

    return () => {
      update.current = null;
      if (gone.current) for (const cat of leaving.current ?? []) cat.reset();
      gone.current = false;
      leaving.current = null;
      leaveRigs.current = null;
      play.current = null;
      // Put every rotation back exactly as authored. The driver only ever
      // writes rest + offset, so this is a real restore rather than a guess
      // at what rest was.
      for (const r of restore) r.obj.rotation.set(r.x, r.y, r.z);
      takeOff();
    };
  }, [root, seed, files]);

  useFrame(({ clock }) => {
    const away = Math.abs(experienceState.scrollProgress - CAT_STOP);
    const near = away < ARRIVED;
    if (near && !watched.current) play.current?.cue();
    if (!near && away < APPROACH) play.current?.wait();
    // Once he is on his feet nobody starts a wash or a swipe: they are off soon.
    if (endingActive() && endingSeconds("stands") > 0) play.current?.wait();
    watched.current = near;

    // Half-rate when the ladder has shed `idleDensity`, exactly as `Figure`
    // does it, and for the same reason: the driver still sees the true
    // elapsed time, so the sines keep their real periods and simply update
    // in coarser steps. Skipping the *call* rather than slowing the *clock*
    // is what stops a shed room drifting out of phase with the figure in it
    // — a stiller cat and a stiller person are one downgrade, not two.
    oddFrame.current = !oddFrame.current;
    if (effectsState.idleDensity || oddFrame.current) {
      update.current?.(clock.elapsedTime);
      play.current?.update(clock.elapsedTime);
      const seconds = endingActive() ? catsLeavingSeconds() : 0;
      if (seconds > 0) {
        leaving.current ??= leaveRigs.current?.() ?? [];
        if (!gone.current && endingState.phase !== "card") playMeow("nimbus");
        gone.current = true;
        for (const cat of leaving.current) cat.apply(seconds);
      } else if (gone.current) {
        gone.current = false;
        for (const cat of leaving.current ?? []) cat.reset();
      }
      // Last: a tail's bones follow whatever moved its root.
      for (const { cat, tail } of worn.current)
        tail.bend(clock.elapsedTime, cat.userData.walking ?? 0);
    }
  });

  return null;
}

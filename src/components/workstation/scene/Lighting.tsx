"use client";

// Dusk rig (plan-0009 §2.2, ADR-012 §2): cool blue-hour directional +
// soft ambient from the window side (+X), and the warm CRT key light —
// intensity AND color driven each frame from screenLight (written by the
// screen feed / harness test pattern). Refs only in the frame loop.

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { AmbientLight, DirectionalLight, PointLight } from "three";
import { experienceState } from "@/lib/experienceState";
import { subscribeWin98, win98State } from "@/lib/win98State";
import { screenLight } from "./screenLight";
import { effectsState } from "./sheddable";
import { LAMP_LIGHT_POSITION } from "../builders/lamp";

/** Base + luminance-scaled intensity of the CRT cast. */
const CAST_BASE = 0.5;
const CAST_SCALE = 3.4;
/** Hard ceiling on the cast — boot-flicker peaks floodlit the room
 *  (gate-2.3 defect 2); brightest moods now share one tamed maximum. */
const CAST_MAX = 2.6;
/** Smoothing factor per second when castFlicker is shed. */
const SMOOTH_RATE = 4;

/**
 * The corner lamp's undimmed intensity (ADR-014 §5).
 *
 * **Bounded by the thing `duskDeepen` exists for.** At chapter 5 the fills
 * are scaled by `dusk = 1 - 0.55`, i.e. 0.45, and the CRT cast is not
 * scaled at all — that is what makes the screen the last light standing.
 * So the lamp is only allowed to be as bright as keeps that true against
 * the cast's *floor*: `LAMP_BASE * 0.45 < CAST_BASE` (0.45 < 0.5). Stated
 * against `CAST_BASE` rather than the cast's actual chapter-5 value, so it
 * holds even with a black screen, which is the only version of the claim
 * that cannot be broken by a change to what the desktop looks like.
 *
 * A practical that stayed lit through the dusk was offered to the owner and
 * declined for exactly this reason (ADR-014 §5) — so it dims with the rest.
 */
const LAMP_BASE = 1.0;
/** Reaches its corner and not much further: the desk is ~2.1 m away and
 *  this is a corner practical, not a room light. */
const LAMP_DISTANCE = 2.2;
const LAMP_DECAY = 1.6;

/**
 * Shutdown legibility (item 11).
 *
 * Nothing about the animation needed fixing: `TowerPower.tsx:82` sets the
 * LED target from `phase === "off" ? 0 : 1`, so `shutdown` keeps both lamps
 * lit, and `character/typing.ts` never reads the boot phase, so typing and
 * its clacks carry on. What fails is *visibility* — the CRT is the room's
 * main light, so when the painter goes near-black the figure goes with it.
 *
 * So this raises the two lights that are not the screen. The CRT's own cast
 * is untouched: the brightness contract (luminance cap 0.7 in `CrtScreen`,
 * `CAST_MAX` above) is a screen contract, and a shutdown that brightened the
 * screen would be the opposite of the effect wanted.
 */
const LIFT_AMBIENT = 0.45;
const LIFT_LAMP = 0.8;
/** Approach rate, per second — ~95 % of the travel in 1.2 s, in both
 *  directions. Eyes adjusting to a room, not a switch being thrown; and
 *  because it ramps symmetrically there is no pop when a scrub crosses the
 *  dock and back. */
const LIFT_RATE = 2.5;

export function Lighting({
  screenPosition = [-0.22, 1.06, -0.5] as [number, number, number],
}: {
  screenPosition?: [number, number, number];
}) {
  const cast = useRef<PointLight>(null);
  const ambient = useRef<AmbientLight>(null);
  const shaft = useRef<DirectionalLight>(null);
  const bounce = useRef<DirectionalLight>(null);
  const lamp = useRef<PointLight>(null);
  /** 0..1, eased in the frame loop toward `liftTarget`. */
  const lift = useRef(0);
  const liftTarget = useRef(0);

  // Event-driven, never a per-frame store read — the same shape as
  // `TowerPower.tsx:80-86`. The target changes only when the boot machine
  // changes phase; the frame loop below just walks toward it.
  useEffect(() => {
    const sync = () => {
      liftTarget.current = win98State.phase === "shutdown" ? 1 : 0;
    };
    sync();
    return subscribeWin98(sync);
  }, []);

  useFrame((_, delta) => {
    const light = cast.current;
    if (!light) return;
    const target = Math.min(
      CAST_BASE + screenLight.luminance * CAST_SCALE,
      CAST_MAX,
    );
    if (effectsState.castFlicker) {
      light.intensity = target;
      light.color.copy(screenLight.tint);
    } else {
      // Shed tier: ease toward the target so the room never strobes.
      const k = Math.min(1, SMOOTH_RATE * delta);
      light.intensity += (target - light.intensity) * k;
      light.color.lerp(screenLight.tint, k);
    }

    // Ch. 5 dusk deepening (4.1): the cool fill sinks with the scrub;
    // the CRT cast is untouched, so the screen becomes the last light.
    const dusk = 1 - 0.55 * experienceState.duskDeepen;

    // Shutdown lift, eased toward its target so it reads as eyes adjusting.
    lift.current +=
      (liftTarget.current - lift.current) * (1 - Math.exp(-LIFT_RATE * delta));

    // **`duskDeepen` wins.** Gating the lift on `1 - duskDeepen` is what
    // stops the two fighting: the lift is at full strength through chapters
    // 0–4, where a shutdown actually happens, and is gone by the end of
    // chapter 5. That matters for more than taste — `LAMP_BASE`'s doc above
    // bounds the lamp so `LAMP_BASE * 0.45 < CAST_BASE` keeps the screen the
    // last light standing at chapter 5, and a lift still applied there would
    // break exactly that inequality. At `duskDeepen === 1` the lift is zero
    // and the bound holds as written.
    const shutdownLift = lift.current * (1 - experienceState.duskDeepen);

    if (ambient.current) {
      ambient.current.intensity = 0.5 * (1 + LIFT_AMBIENT * shutdownLift) * dusk;
    }
    if (shaft.current) shaft.current.intensity = 0.85 * dusk;
    if (bounce.current) bounce.current.intensity = 0.25 * dusk;
    // ADR-014 §5: the corner lamp sinks with the others. It is NOT a shed
    // rung — a corner going dark is a conspicuous pop, and a garnish rung
    // has to shed invisibly.
    if (lamp.current) {
      lamp.current.intensity = LAMP_BASE * (1 + LIFT_LAMP * shutdownLift) * dusk;
    }
  });

  return (
    <>
      <ambientLight ref={ambient} color="#2c3d5c" intensity={0.5} />
      {/* Blue-hour shaft through the +X window. */}
      <directionalLight
        ref={shaft}
        color="#7a9bd8"
        position={[2.5, 2.2, 0.6]}
        intensity={0.85}
      />
      {/* Faint bounce so the room's dark side never clips to black. */}
      <directionalLight
        ref={bounce}
        color="#40465c"
        position={[-1.5, 1.2, 1.8]}
        intensity={0.25}
      />
      {/* The corner lamp's light. The bulb MESH lives in `builders/lamp.ts`
          — no builder here returns a light, and this light has to ride
          `duskDeepen` with the fills above. Its position is imported from
          the builder so the glow and the geometry cannot drift apart. */}
      <pointLight
        ref={lamp}
        color="#ffbf7a"
        position={LAMP_LIGHT_POSITION}
        intensity={LAMP_BASE}
        distance={LAMP_DISTANCE}
        decay={LAMP_DECAY}
      />
      <pointLight
        ref={cast}
        color="#ffb066"
        position={screenPosition}
        intensity={2.2}
        distance={3.8}
        decay={1.6}
      />
    </>
  );
}

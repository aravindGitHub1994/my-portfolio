"use client";

import { useEffect, useMemo } from "react";
import { Group, InstancedMesh, Mesh } from "three";
import { Lighting } from "../scene/Lighting";
import { Atmosphere } from "../scene/Atmosphere";
import { Steam } from "../scene/Steam";
import { Postprocessing } from "../scene/postprocessing";
import { CrtScreen } from "../crt/CrtScreen";
import { TowerPower } from "./TowerPower";
import { CatMotion } from "./CatMotion";
import { publishMug } from "../scene/propHandles";
import { markLoad } from "@/lib/loadProgress";
import { createRoomMaterials, type RoomBuilderOptions } from "./materials";
import { buildRoom } from "./room";
import { buildDesk, DESK_CENTER_Z, DESK_TOP_Y } from "./desk";
import { buildTower, TOWER_SIZE } from "./tower";
import { buildCrt } from "./crt";
import { buildKeyboard } from "./keyboard";
import { buildMouse } from "./mouse";
import { buildSpeaker } from "./speaker";
import { buildMug } from "./mug";
import { buildNotebook } from "./notebook";
import { buildCdStack } from "./cdStack";
import { buildFloppies } from "./floppies";
import { buildCables } from "./cables";
import { buildChair } from "./chair";
import { buildPoster } from "./poster";
import { buildCatTree, CAT_TREE_X, CAT_PERCHES } from "./catTree";
import { buildLamp, LAMP_X, LAMP_Z } from "./lamp";
import { buildAmp, AMP_X, AMP_Z } from "./amp";
import { buildGuitarStand } from "./guitarStand";
import {
  buildGuitarAcoustic,
  GUITAR_ACOUSTIC_X,
  GUITAR_ACOUSTIC_Z,
} from "./guitarAcoustic";
import {
  buildGuitarElectric,
  GUITAR_ELECTRIC_POSITION,
} from "./guitarElectric";
import { buildPlant, PLANT_X, PLANT_Z } from "./plant";
import { buildCat } from "./cat";
import { WINDOW } from "./room";

/**
 * `?scene=room` harness (plan-0009 §2.1): the dressed set, no figure.
 * Layout per the concept sheets — CRT on the desktop case (left), keyboard
 * front-centre, mouse right, speaker right of the tower, CD stack far
 * right, mug left, notebook front-left, poster on the back wall, window on
 * the +X fill side. The dusk preview lights mirror CharacterScene; the
 * real rig lands in 2.2.
 */
export const ROOM_CAMERA = {
  position: [1.15, 1.6, 0.95] as [number, number, number],
  target: [-0.1, 0.85, -0.6] as [number, number, number],
};

const TOWER_TOP = DESK_TOP_Y + TOWER_SIZE.height + 0.008;

export function RoomScene({
  seed = 1998,
  detail = "high",
  autoBoot = true,
}: {
  seed?: number;
  detail?: "low" | "high";
  /** Journey mode passes false — 4.1's power press owns the boot. */
  autoBoot?: boolean;
}) {
  const scene = useMemo(() => {
    const materials = createRoomMaterials(seed);
    const opts: RoomBuilderOptions = { seed, detail, materials };
    const root = new Group();
    root.name = "roomSet";

    // [builder, x, y, z, rotY] — laid out per the concept sheets.
    const placements: [Group, number, number, number, number][] = [
      [buildRoom(opts), 0, 0, 0, 0],
      [buildDesk(opts), 0, 0, DESK_CENTER_Z, 0],
      [buildTower(opts), -0.22, DESK_TOP_Y, -0.72, 0],
      [buildCrt(opts), -0.22, TOWER_TOP, -0.7, 0],
      [buildKeyboard(opts), 0.03, DESK_TOP_Y, -0.42, 0],
      [buildMouse(opts), 0.42, DESK_TOP_Y, -0.46, 0],
      [buildSpeaker(opts), 0.28, DESK_TOP_Y, -0.8, 0],
      [buildCdStack(opts), 0.6, DESK_TOP_Y, -0.78, 0],
      [buildMug(opts), -0.62, DESK_TOP_Y, -0.46, -0.5],
      [buildNotebook(opts), -0.42, DESK_TOP_Y, -0.33, 0.18],
      [buildFloppies(opts), -0.36, TOWER_TOP, -0.6, 0.3],
      // Slice 8, item 9: the desk's back-right corner, by the window wall —
      // out of the mug's sip arc, well right of the chapter 4 dock approach,
      // and the one patch of desk nothing else is using. Its x/z are DERIVED
      // in `plant.ts` off `DESK_SIZE`/`DESK_CENTER_Z` and the plant's own
      // spread, not chosen here, so a wider plant backs off the edges by
      // itself rather than hanging leaves over them.
      [buildPlant(opts), PLANT_X, DESK_TOP_Y, PLANT_Z, 0],
      [buildCables(opts), 0, 0, 0, 0],
      [buildChair(opts), 0, 0, 0.1, 0],
      [buildPoster(opts), 0.35, 1.6, -1.044, 0],
      // ADR-014 §5: the back-left corner, the one corner of the three built
      // walls nothing occupies. Its x/z are derived in `lamp.ts` from the
      // room and its baseboards, not chosen here.
      [buildLamp(opts), LAMP_X, 0, LAMP_Z, 0],
      // Slice 7, item 8: the guitar corner, down the -X wall forward of the
      // lamp. Every x/z below is DERIVED in its builder off `ROOM.leftX`,
      // `BASEBOARD.proud` and `LAMP_Z` — nothing here is a chosen number, so
      // moving the lamp or resizing the amp moves the whole corner together.
      //
      // It reads in **chapter 5's pull-back**, not chapter 3's wide. The
      // plan assumed both; projecting these positions through the real
      // cameras says chapter 3 looks the other way — ADR-014 §3 recomposed
      // it onto the +X window wall so the cat tree reads. Measurements are
      // in plan-0012 slice 7.
      [buildAmp(opts), AMP_X, 0, AMP_Z, 0],
      [buildGuitarStand(opts), GUITAR_ACOUSTIC_X, 0, GUITAR_ACOUSTIC_Z, 0],
      [buildGuitarAcoustic(opts), GUITAR_ACOUSTIC_X, 0, GUITAR_ACOUSTIC_Z, 0],
      [
        buildGuitarElectric(opts),
        GUITAR_ELECTRIC_POSITION[0],
        GUITAR_ELECTRIC_POSITION[1],
        GUITAR_ELECTRIC_POSITION[2],
        0,
      ],
      // 5.1: the cat tree stands against the +X wall beside the window, its
      // x derived from the sill so it cannot grow into the ledge. Ivy takes
      // the perch — she is the bigger cat and it is her spot in the
      // photographs; Nimbus is a platform down. Both yaw to face +X, which
      // is the glass: the builder faces them -Z like the figure.
      [buildCatTree(opts), CAT_TREE_X, 0, WINDOW.z, 0],
      [
        buildCat({ ...opts, cat: "ivy", index: 0 }),
        CAT_PERCHES[2].x,
        CAT_PERCHES[2].y,
        CAT_PERCHES[2].z,
        -Math.PI / 2,
      ],
      [
        buildCat({ ...opts, cat: "nimbus", index: 1 }),
        CAT_PERCHES[1].x,
        CAT_PERCHES[1].y,
        CAT_PERCHES[1].z,
        // A few degrees off his sister's line — two cats staring on exactly
        // the same axis reads as a pair of ornaments.
        -Math.PI / 2 + 0.22,
      ],
    ];
    for (const [group, x, y, z, rotY] of placements) {
      group.position.set(x, y, z);
      group.rotation.y = rotY;
      root.add(group);
    }

    return { root, materials };
  }, [seed, detail]);

  useEffect(() => {
    const { root, materials } = scene;

    // ADR-015 milestone 2a: the memo above has run, so the set is built.
    // Marked from the effect rather than inside the memo because a memo is
    // render, and render does not get side effects (React-compiler lint).
    markLoad("room");

    // Hand the mug to whoever can lift it (ADR-013 §6). Publishing a prop
    // is the only thing this component knows about the character, and it
    // does not know even that — it puts the object on a noticeboard and
    // never asks who reads it. `?scene=room` publishes to nobody.
    const mug = root.getObjectByName("mug");
    const retractMug = mug instanceof Group ? publishMug(mug) : undefined;

    // Poly budget (2.1 acceptance: props total < 150 k tris at high).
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
      `[room] ~${Math.round(tris).toLocaleString()} tris (detail: ${detail})`,
    );

    return () => {
      // Retract before disposing: a handle outliving its geometry is how a
      // "harmless" singleton keeps a whole scene alive.
      retractMug?.();
      root.traverse((obj) => {
        if (obj instanceof Mesh) obj.geometry.dispose();
      });
      materials.dispose();
    };
  }, [scene, detail]);

  return (
    <>
      <Lighting screenPosition={[-0.22, TOWER_TOP + 0.19, -0.5]} />
      <Atmosphere />
      {/* 4.3: steam off the mug. Reads `propHandles.mug` lazily each frame,
          so it does not care that the publish happens in an effect below —
          and it emits in world space, so the wisps stay put when the sip
          carries the mug away. */}
      <Steam detail={detail} />
      <Postprocessing />
      {/* 3.1: real Win98 feed on the crtScreen mesh (painter + CRT
          shader + screenLight); replaced the 2.2 ScreenTestPattern. */}
      <CrtScreen root={scene.root} autoBoot={autoBoot} />
      {/* 2.3: the power switch and its lamp. Lives with the set rather
          than with the figure — an auto-booting harness lights its LED
          without a person in the room. */}
      <TowerPower root={scene.root} />
      {/* 5.2: the tails, and a rare ear flick. Its own leaf so the static
          set keeps its static memo, and so the tails can ride the shed
          ladder without this component knowing the ladder exists. */}
      <CatMotion root={scene.root} seed={seed} />
      <primitive object={scene.root} />
    </>
  );
}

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
import { mergeFixed } from "../scene/mergeFixed";
import { publishMug, publishWayOut } from "../scene/propHandles";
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
import { buildLamp, LAMP_SWITCH_Y, LAMP_X, LAMP_Z } from "./lamp";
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
import { buildFrame, disposeFrames } from "./frame";
import { buildDoor, disposeDoor, DOORWAY } from "./door";
import { buildCat } from "./cat";
import { buildCatToy } from "./catToy";
import { ROOM, WINDOW } from "./room";
import { PICTURES, THUMB_H, THUMB_W, pictureSrc, thumbSrc } from "@/lib/pictures";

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

/** How far a wall-hung thing stands off its wall plane — the poster's 6 mm,
 *  quoted so the frames hang in the same plane as it rather than near it. */
const WALL_PROUD = 0.006;

/**
 * The three framed photographs (slice 9, item 10; ADR-015).
 *
 * **The ids are the owner's**, the only content decision in this file;
 * `src/lib/pictures.ts` remains the authority on what may hang, and the
 * dimensions come from it rather than being typed here — the manifest owns
 * those, and a hand-typed aspect ratio is a stretched photograph waiting to
 * happen.
 *
 * `portrait-01` is the one frame that samples the **viewer** copy rather
 * than the thumbnail. Every thumbnail is cover-cropped to a uniform 4:3
 * (`scripts/build-pictures.mjs`), and that photograph is a 457 × 800
 * portrait — its thumb is a headless torso, which is fine as a grid teaser
 * and reads as a mistake at 30 cm on a wall. The viewer copy already ships,
 * so ADR-015's actual constraint ("no new image file is added to `public/`
 * for the scene") holds; it is the wording about thumbnails that this bends,
 * and the ADR carries a note saying so.
 *
 * `long` is the photo opening's long edge in metres; the short edge follows
 * from the picture's own aspect. The mat and moulding are added around it.
 */
const HANGINGS: {
  id: string;
  /** Sample the full viewer copy instead of the 192 × 144 thumbnail. */
  viewer?: boolean;
  long: number;
  position: [number, number, number];
  rotY: number;
}[] = [
  // Back wall, left of the poster and nearest the desk.
  {
    id: "portrait-01",
    viewer: true,
    long: 0.28,
    // Moved 17 cm toward the desk for the door (ADR-016 §5).
    position: [-0.73, 1.5, ROOM.backZ + WALL_PROUD],
    rotY: 0,
  },
  // Back wall, but on the poster's RIGHT — not its left, where the plan put
  // it. Chapter 3's wide is composed toward the +X window wall (ADR-014 §3),
  // and its left edge cuts the back wall at about x -1.05: a second frame
  // beside the first is off-frame in the one shot that is meant to show the
  // room. Swept in 5 cm steps to find that edge, then swept the poster's
  // right, where a frame reads in all three shots that see this wall. It
  // also spaces the wall better — poster between two photographs rather than
  // three objects crowded into one corner.
  {
    id: "cat-07-both",
    long: 0.28,
    position: [1.0, 1.5, ROOM.backZ + WALL_PROUD],
    rotY: 0,
  },
  // The -X wall, above the guitar corner and forward of it, facing +X.
  //
  // **This one is not in chapter 3's wide, and cannot be.** The plan asked
  // for it there; ADR-014 §3 recomposed chapter 3 onto the +X window wall,
  // so it looks away from this one — the identical correction slice 7 needed
  // for the guitar corner. Measured at five z positions and two heights: out
  // of frame at every one. It reads in **chapter 5's pull-back**, where it
  // lands 88 × 67 px at 1440×900.
  {
    id: "ride-03-ladakh",
    long: 0.28,
    position: [ROOM.leftX + WALL_PROUD, 1.45, 0.4],
    rotY: Math.PI / 2,
  },
];

/** Photo opening for a hanging, from the shipped pixel dimensions of
 *  whichever copy it samples. Never from a typed aspect ratio. */
function openingFor(hanging: (typeof HANGINGS)[number]): {
  src: string;
  w: number;
  h: number;
} {
  const picture = PICTURES.find((p) => p.id === hanging.id);
  const [pxW, pxH] = hanging.viewer
    ? [picture?.width ?? THUMB_W, picture?.height ?? THUMB_H]
    : [THUMB_W, THUMB_H];
  const aspect = pxW / pxH;
  return {
    src: hanging.viewer ? pictureSrc(hanging.id) : thumbSrc(hanging.id),
    w: aspect >= 1 ? hanging.long : hanging.long * aspect,
    h: aspect >= 1 ? hanging.long / aspect : hanging.long,
  };
}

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
      [buildPoster(opts), 0.35, 1.6, ROOM.backZ + WALL_PROUD, 0],
      // Slice 9, item 10: the framed photographs. Their textures are the
      // only rasters this scene samples (ADR-015) and they do NOT come from
      // `createRoomMaterials`, so the teardown below frees them separately.
      ...HANGINGS.map(
        (hanging) =>
          [
            buildFrame(openingFor(hanging), opts),
            ...hanging.position,
            hanging.rotY,
          ] as [Group, number, number, number, number],
      ),
      // ADR-014 §5: the back-left corner, the one corner of the three built
      // walls nothing occupies. Its x/z are derived in `lamp.ts` from the
      // room and its baseboards, not chosen here.
      [buildLamp(opts), LAMP_X, 0, LAMP_Z, 0],
      [buildDoor(opts), DOORWAY.x, 0, ROOM.backZ, 0],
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
      // Built in world space: it spans the window and the perch.
      [buildCatToy(opts), 0, 0, 0, 0],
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
        // Three-quarters on to the cats' own shot, so his face and his grooming
        // can be seen, and well off his sister's line: two cats on one axis read
        // as ornaments.
        -2.9,
      ],
    ];
    for (const [group, x, y, z, rotY] of placements) {
      group.position.set(x, y, z);
      group.rotation.y = rotY;
      root.add(group);
    }

    // Last, so that it sees the whole set.
    const disposeMerged = mergeFixed(root);
    return { root, materials, disposeMerged };
  }, [seed, detail]);

  useEffect(() => {
    const { root, materials, disposeMerged } = scene;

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

    // And the way out, for the ending: same noticeboard, same ignorance of who
    // reads it.
    const chair = root.getObjectByName("chair");
    const doorLeaf = root.getObjectByName("doorLeaf");
    const retractWayOut =
      chair && doorLeaf
        ? publishWayOut({
            chair,
            doorLeaf,
            door: { x: DOORWAY.x, z: ROOM.backZ },
            lampSwitch: { x: LAMP_X, y: LAMP_SWITCH_Y, z: LAMP_Z },
          })
        : undefined;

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
      retractWayOut?.();
      root.traverse((obj) => {
        if (obj instanceof Mesh) obj.geometry.dispose();
      });
      // The framed photographs first (ADR-015): their materials and textures
      // are built in `frame.ts`, not by `createRoomMaterials`, so the call
      // below cannot see them. This also cancels any load still in flight,
      // which would otherwise hand a texture to a material nobody holds.
      disposeFrames(root);
      disposeDoor(root);
      disposeMerged();
      materials.dispose();
    };
  }, [scene, detail]);

  return (
    <>
      <Lighting
        root={scene.root}
        screenPosition={[-0.22, TOWER_TOP + 0.19, -0.5]}
        moonShadow={detail === "high"}
      />
      <Atmosphere root={scene.root} />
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
      <CatMotion root={scene.root} seed={seed} models={detail === "high"} />
      <primitive object={scene.root} />
    </>
  );
}

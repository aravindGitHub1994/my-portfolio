// The door he leaves by (ADR-016 §5), on the back wall between the corner lamp
// and the desk.
//
// **Not on the left wall, where plan-0013 put it.** What the ending's camera can
// see of that wall is taken by the guitars, the amp and a photograph; a door
// clear of them is out of frame. This gap is in full view from the opening wide,
// has a clear lane to it past the end of the desk, and has the lamp's switch
// beside it. `room.ts` cuts the opening from `DOORWAY`, so the hole and the door
// cannot disagree.
//
// The leaf hangs from `doorLeaf`, a pivot at the hinge, and opens AWAY from the
// room, so nothing in here has to be cleared for it. It is shut at rest.

import {
  BoxGeometry,
  BackSide,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
} from "three";
import type { RoomBuilderOptions } from "./materials";

export const DOORWAY = {
  /** Centre of the opening, on the back wall. */
  x: -1.355,
  width: 0.7,
  height: 1.98,
} as const;
const TRIM = 0.055;
const LEAF_T = 0.035;
/** The dark beyond: deep enough to be walked into. */
const HALL = { width: 1.5, depth: 1.3, height: 2.2 } as const;

/** The trim's outer edges, for whatever hangs or runs along that wall. */
export const DOOR_EDGES = {
  left: DOORWAY.x - DOORWAY.width / 2 - TRIM,
  right: DOORWAY.x + DOORWAY.width / 2 + TRIM,
} as const;

/** Local origin on the floor at the centre of the opening, in the wall's plane,
 *  the room at +Z. */
export function buildDoor({ detail, materials }: RoomBuilderOptions): Group {
  const group = new Group();
  group.name = "door";
  const { width, height } = DOORWAY;

  const post = (x: number) => {
    const mesh = new Mesh(
      new BoxGeometry(TRIM, height + TRIM, 0.05),
      materials.wood,
    );
    mesh.position.set(x, (height + TRIM) / 2, 0.012);
    return mesh;
  };
  const lintel = new Mesh(
    new BoxGeometry(width + TRIM * 2, TRIM, 0.05),
    materials.wood,
  );
  lintel.position.set(0, height + TRIM / 2, 0.012);
  group.add(post(-(width + TRIM) / 2), post((width + TRIM) / 2), lintel);

  // Hinged on the lamp's side, so the open leaf does not hide who goes through.
  const leaf = new Group();
  leaf.name = "doorLeaf";
  leaf.position.set(-width / 2, 0, -LEAF_T / 2);
  const slab = new Mesh(
    new BoxGeometry(width - 0.008, height - 0.008, LEAF_T),
    materials.door,
  );
  slab.position.set(width / 2, height / 2, 0);
  leaf.add(slab);
  // Two raised panels: a plain slab reads as a cupboard from across the room.
  for (const [y, h] of [
    [height * 0.71, height * 0.44],
    [height * 0.25, height * 0.32],
  ]) {
    const panel = new Mesh(
      new BoxGeometry(width * 0.66, h, 0.012),
      materials.door,
    );
    panel.position.set(width / 2, y, LEAF_T / 2 + 0.004);
    leaf.add(panel);
  }
  const knob = new Mesh(
    new CylinderGeometry(0.022, 0.018, 0.05, detail === "high" ? 12 : 7),
    materials.metal,
  );
  knob.rotation.x = Math.PI / 2;
  knob.position.set(width - 0.06, 0.96, LEAF_T / 2 + 0.03);
  leaf.add(knob);
  group.add(leaf);

  // The hall is a box seen from inside and lit by nothing. Its own material,
  // freed by the room's teardown through `disposeDoor`.
  const hall = new Mesh(
    new BoxGeometry(HALL.width, HALL.height, HALL.depth),
    new MeshBasicMaterial({ color: "#07090f", side: BackSide }),
  );
  hall.name = "doorHall";
  hall.position.set(0, HALL.height / 2 - 0.002, -HALL.depth / 2 - 0.004);
  group.add(hall);

  return group;
}

/** `createRoomMaterials` does not own the hall's material, so its `dispose()`
 *  will not find it. */
export function disposeDoor(root: Group): void {
  const hall = root.getObjectByName("doorHall");
  if (hall instanceof Mesh) (hall.material as MeshBasicMaterial).dispose();
}

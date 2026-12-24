// The cats' Blender bodies (ADR-018, ADR-020), in two steps for each: the studio
// model, with all its fur and a skeleton to pose, then the light one the room loads.
// `npm run cats`, or `npm run cats -- room` for the second step alone.
//
// Blender is a portable copy, not an install, so say where it is:
//   BLENDER="C:/…/blender.exe" npm run cats
// The base mesh is a download that may not be passed on, so it stays in gitignored
// `assets-src/reference/Cat.obj` (ADR-020 says where from), as do the studio models.

import { execFileSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const studio = at("../assets-src/cats-rigged");
const models = at("../public/models");
mkdirSync(studio, { recursive: true });
mkdirSync(models, { recursive: true });

const blender = (script, ...args) =>
  execFileSync(
    process.env.BLENDER ?? "blender",
    ["--background", "--factory-startup", "--python-exit-code", "1", "--python", at(`blender/${script}`), "--", ...args],
    { stdio: ["ignore", "ignore", "inherit"] },
  );

for (const cat of ["nimbus", "ivy"]) {
  if (process.argv[2] !== "room")
    blender("rigged_cats.py", cat, at("../assets-src/reference/Cat.obj"), studio, "all");
  blender("room_cats.py", cat, studio, models);
  console.log(cat, `${(statSync(`${models}/${cat}.bin`).size / 1024).toFixed(0)} KB`);
}

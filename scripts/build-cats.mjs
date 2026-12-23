// The cats' Blender bodies (ADR-018): runs `scripts/blender/build_cats.py` for
// each and keeps only the file the room loads. `npm run cats`.
//
// Blender is a portable copy, not an install, so say where it is:
//   BLENDER="C:/…/blender.exe" npm run cats
// The preview pictures stay in gitignored `assets-src/previews/`.

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const previews = at("../assets-src/previews");
const models = at("../public/models");
mkdirSync(previews, { recursive: true });
mkdirSync(models, { recursive: true });

for (const cat of ["nimbus", "ivy"]) {
  execFileSync(
    process.env.BLENDER ?? "blender",
    [
      "--background",
      "--factory-startup",
      "--python-exit-code",
      "1",
      "--python",
      at("blender/build_cats.py"),
      "--",
      cat,
      previews,
    ],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
  copyFileSync(`${previews}/${cat}.bin`, `${models}/${cat}.bin`);
  rmSync(`${previews}/${cat}.bin`);
  console.log(cat, `${(statSync(`${models}/${cat}.bin`).size / 1024).toFixed(0)} KB`);
}

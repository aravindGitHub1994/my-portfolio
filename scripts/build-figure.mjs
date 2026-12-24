// The figure's Blender body (ADR-019). `man_head.py` makes his body and head, then
// `man_room.py` sits him at the desk and writes the one file the room loads.
// `npm run figure`, with BLENDER set as in `build-cats.mjs`. About five minutes.
//
// Needs two things that are not in the repo, both free (CC0):
// - the MPFB extension, installed in that Blender, which is why neither step starts
//   it with `--factory-startup`;
// - MakeHuman's "system assets" pack, unpacked into `assets-src/makehuman/`, or
//   wherever MAKEHUMAN_ASSETS says. Only one skin, one eye and one set of lashes
//   are used.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const assets = process.env.MAKEHUMAN_ASSETS ?? at("../assets-src/makehuman");
// Another place than the live file, to look before replacing it.
const to = process.argv[2] ?? at("../public/models/figure.bin");
if (!existsSync(join(assets, "skins"))) {
  console.error(`No MakeHuman assets in ${assets}: see the top of this script.`);
  process.exit(1);
}

const blender = (script, ...args) =>
  execFileSync(
    process.env.BLENDER ?? "blender",
    ["--background", "--python-exit-code", "1", "--python", at(`blender/${script}`), "--", ...args],
    { stdio: ["ignore", "ignore", "inherit"] },
  );

const work = mkdtempSync(join(tmpdir(), "figure-"));
try {
  const man = join(work, "man.blend");
  blender("man_head.py", assets, man);
  blender("man_room.py", man, to);
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log("figure", `${(statSync(to).size / 1024).toFixed(0)} KB`);

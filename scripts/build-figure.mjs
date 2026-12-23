// The figure's Blender body (ADR-018): runs `scripts/blender/build_owner.py` and
// keeps only the file the room loads. `npm run figure`, with BLENDER set as in
// `build-cats.mjs`. About a minute.

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const previews = at("../assets-src/previews");
const to = at("../public/models/figure.bin");
mkdirSync(previews, { recursive: true });
mkdirSync(at("../public/models"), { recursive: true });

execFileSync(
  process.env.BLENDER ?? "blender",
  [
    "--background",
    "--factory-startup",
    "--python-exit-code",
    "1",
    "--python",
    at("blender/build_owner.py"),
    "--",
    previews,
  ],
  {
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, WEB: "1" },
  },
);
copyFileSync(`${previews}/figure.bin`, to);
rmSync(`${previews}/figure.bin`);
console.log("figure", `${(statSync(to).size / 1024).toFixed(0)} KB`);

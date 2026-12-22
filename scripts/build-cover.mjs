// The record card's album cover (ADR-017 §5), as a small web copy of the
// owner's original in gitignored `assets-src/cover/`. `npm run cover`.
//
// 480 px is three times the card's widest, for the sharpest phones. sharp
// drops the original's metadata by default.

import { mkdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const from = fileURLToPath(
  new URL("../assets-src/cover/nine-lives.png", import.meta.url),
);
const to = fileURLToPath(new URL("../public/record/", import.meta.url));
mkdirSync(to, { recursive: true });
await sharp(from)
  .resize(480, 480)
  .sharpen({ sigma: 0.6 })
  .webp({ quality: 80 })
  .toFile(`${to}nine-lives.webp`);
console.log(`${(statSync(`${to}nine-lives.webp`).size / 1024).toFixed(0)} KB`);

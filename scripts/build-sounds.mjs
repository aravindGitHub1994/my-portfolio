// Cut the shipped sound clips (ADR-017 §4) out of the originals in gitignored
// `assets-src/audio/`. `npm run sounds`; needs ffmpeg on the PATH.
//
// Script and output are both committed, as with the pictures, so the build
// stays a plain static export. The list is explicit and never a glob: that is
// what keeps the NonCommercial original (866038) off the site. Every source
// here needs its row in `public/audio/LICENSES.md` and in `src/lib/sounds.ts`.
//
// Keys and clicks are WAV: they are tiny, and an MP3 may start a few
// hundredths late, which is audible against a finger. Everything is mono and
// levelled to one peak, so the mix is decided in `src/lib/audio.ts` alone.

import { spawnSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const FROM = fileURLToPath(new URL("../assets-src/audio/", import.meta.url));
const TO = fileURLToPath(new URL("../public/audio/", import.meta.url));
const RATE = 44100;
const PEAK = 0.7;

const STEPS = "459970__florianreichelt__footsteps-on-hollow-wood.mp3";
const CLICKS = "45646__firefreak__mousebuttonright.wav";
const DOUBLE = "690301__ralph0o7__double-click-on-computer-mouse.wav";
const DRIVE = "432147__danwardvs__harddrivespinup.ogg";
const CAT = "177615__aminut__01-cat-miauing.wav";
/** The cat was recorded in a noisy room; the meow survives this, the hiss does not. */
const QUIET_ROOM = "highpass=f=300,afftdn=nr=24:nf=-35";

/** [file, original, start s, length s, fade-out s, extra filter] */
const CLIPS = [
  // The regular key, then three space bars.
  ["key-1.wav", "766639__stavsounds__keyboard_tactile_8.ogg", 0, 0.218, 0.01],
  ["key-2.wav", "380144__yottasounds__computer-keyboard-single-key-type-6-space-bar.wav", 0, 0.237, 0.03],
  ["key-3.wav", "841435__hanasmusic__laptopkeyboard_type_4_click.wav", 0.065, 0.2, 0.06],
  ["key-4.wav", "867745__cb9382__keyboard-key.flac", 0.062, 0.19, 0.04],
  ["click-1.wav", CLICKS, 1.002, 0.07, 0.03],
  ["click-2.wav", CLICKS, 2.945, 0.07, 0.03],
  ["click-3.wav", CLICKS, 4.983, 0.07, 0.03],
  ["click-4.wav", CLICKS, 7.391, 0.07, 0.03],
  // The same four presses, letting go.
  ["release-1.wav", CLICKS, 1.469, 0.06, 0.03],
  ["release-2.wav", CLICKS, 3.302, 0.06, 0.03],
  ["release-3.wav", CLICKS, 5.388, 0.06, 0.03],
  ["release-4.wav", CLICKS, 7.88, 0.06, 0.03],
  // The second press of a double click, and its release. The first press cannot
  // know there will be another, so it is an ordinary click.
  ["double.wav", DOUBLE, 0.172, 0.08, 0.03],
  ["double-release.wav", DOUBLE, 0.311, 0.08, 0.03],
  ["power.wav", DRIVE, 0.03, 0.14, 0.05],
  ["drive.mp3", DRIVE, 0.73, 5.33, 0.8],
  // The push is the spike 2.2 s in; the rolling after it lasts as long as the
  // chair does in `walk.ts`.
  ["chair.mp3", "863213__alexarje__rolling-chair-soundaction-235.wav", 2.15, 2.35, 0.45, "afftdn=nr=12:nf=-38"],
  // Single footfalls with quiet after them.
  ["step-1.mp3", STEPS, 13.625, 0.3, 0.12],
  ["step-2.mp3", STEPS, 16.385, 0.3, 0.12],
  ["step-3.mp3", STEPS, 17.495, 0.3, 0.12],
  ["step-4.mp3", STEPS, 17.925, 0.3, 0.12],
  ["step-5.mp3", STEPS, 20.45, 0.3, 0.12],
  ["step-6.mp3", STEPS, 21.31, 0.3, 0.12],
  // Ends before a faint murmur at 2 s: its page mentions a voice.
  ["door.mp3", "418215__bowen707__door-opening-1.mp3", 0.02, 1.75, 0.2],
  // The second of three presses. WAV, because the light goes out on it.
  ["lamp.wav", "828773__filmscore__floor-lamp-switch.wav", 5.255, 0.3, 0.1],
  ["cat-1.mp3", CAT, 0.18, 0.84, 0.2, QUIET_ROOM],
  ["cat-2.mp3", CAT, 2.62, 0.62, 0.12, QUIET_ROOM],
];

function ffmpeg(args, input) {
  const run = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], {
    input,
    maxBuffer: 1 << 28,
  });
  if (run.status !== 0) {
    throw new Error(run.error?.message ?? run.stderr.toString());
  }
  return run.stdout;
}

mkdirSync(TO, { recursive: true });
let total = 0;
for (const [name, from, start, length, fade, filter] of CLIPS) {
  const raw = ffmpeg([
    "-i", FROM + from,
    "-af",
    [
      ...(filter ? [filter] : []),
      `atrim=${start}:${start + length}`,
      "asetpts=PTS-STARTPTS",
      "afade=t=in:d=0.002",
      `afade=t=out:st=${length - fade}:d=${fade}`,
    ].join(","),
    "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-",
  ]);
  const samples = new Float32Array(new Uint8Array(raw).buffer);
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  if (peak === 0) throw new Error(`${name} is silent`);
  for (let i = 0; i < samples.length; i++) samples[i] *= PEAK / peak;
  ffmpeg(
    [
      "-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "-",
      "-map_metadata", "-1",
      ...(name.endsWith(".mp3") ? ["-b:a", "96k"] : ["-c:a", "pcm_s16le"]),
      TO + name,
    ],
    Buffer.from(samples.buffer),
  );
  const { size } = statSync(TO + name);
  total += size;
  console.log(`${name.padEnd(12)} ${length.toFixed(2)} s  ${(size / 1024).toFixed(1)} KB`);
}
// The metal track (ADR-017 §5, §6): two steady minutes of it, in stereo and
// streamed rather than decoded, so it is encoded here on its own. Faded at both
// ends, because it loops and an MP3 leaves a small gap where it does.
const TRACK_S = 120;
ffmpeg([
  "-ss", "20", "-t", String(TRACK_S), "-i", FROM + "metalTrack-289729.mp3",
  "-af", `afade=t=in:d=0.4,afade=t=out:st=${TRACK_S - 1.2}:d=1.2`,
  "-map", "0:a", "-map_metadata", "-1", "-ar", "44100", "-b:a", "96k",
  TO + "track.mp3",
]);
console.log(`track.mp3 ${(statSync(TO + "track.mp3").size / 1024).toFixed(0)} KB`);

console.log(`${CLIPS.length} clips, ${(total / 1024).toFixed(0)} KB`);

// Audio engine (plan-0009 §6.1, ADR-012 §7 / §10).
//
// Recordings where realism matters, synthesis where character does (ADR-017
// §4). Keys, clicks, the power switch, the drive, footsteps, the door and the
// cats are short clips from `public/audio/`; everything else is generated here.
// No clip is a Microsoft sound, and the startup chime is an original
// composition in the era's spirit (a rising major-ninth figure on FM bells),
// deliberately not a transcription of any shipped operating-system sound.
//
// Contracts this module keeps:
//  - **No context before the gesture.** The AudioContext is constructed
//    inside `unlockAudio()`, which only the ch. 0 power press calls.
//    Nothing here touches `window` at module scope, so the prerender and
//    the ssr:false boundary both stay safe.
//  - **No engine at all for static-floor visitors.** Guaranteed upstream:
//    the only `unlockAudio()` caller lives under WorkstationExperience,
//    which returns null for tier "static"/"none" before mounting anything.
//  - **No download before the gesture either.** `unlockAudio()` starts the
//    clips loading. One that is late or fails plays its synthesized version
//    where there is one, and nothing where there is not.
//  - **Mute persists** in localStorage and is applied to the master bus
//    the moment the context exists.
//  - This module may import `win98State` but never the reverse — the store
//    stays pure/DOM-free per its own header contract.

import { mulberry32 } from "./prng";
import { subscribeWin98, win98State, type BootPhase } from "./win98State";

const MUTE_KEY = "w98-muted";

/** Bus trims — the room bed sits far under the UI so it never masks speech-
 *  adjacent cues, and machine noise sits between them.
 *
 *  `texture` is keys, drive and fan bed; `music` is the track in his headphones.
 *  A slow device keeps all of them (ADR-017 §5a). */
const BUS_GAIN = {
  ui: 0.5,
  machine: 0.42,
  room: 0.16,
  texture: 0.34,
  music: 0.22,
} as const;

/** Hum level while docked vs. free. Docked is reading, not cinema (§6.1). */
const HUM_FREE = 1;
const HUM_DUCKED = 0.35;
const HUM_DUCK_RAMP = 0.5;

type Bus = keyof typeof BUS_GAIN;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let buses: Record<Bus, GainNode> | null = null;
let humGain: GainNode | null = null;
let humTone: BiquadFilterNode | null = null;
let fanGain: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let detachCues: (() => void) | null = null;

/** The recordings, by file. Cut and levelled to one peak by
 *  `scripts/build-sounds.mjs`; credited in `sounds.ts`. */
const CLIP_FILES = {
  power: "power.wav",
  key1: "key-1.wav",
  key2: "key-2.wav",
  key3: "key-3.wav",
  key4: "key-4.wav",
  drive: "drive.mp3",
  click1: "click-1.wav",
  click2: "click-2.wav",
  click3: "click-3.wav",
  click4: "click-4.wav",
  release1: "release-1.wav",
  release2: "release-2.wav",
  release3: "release-3.wav",
  release4: "release-4.wav",
  double: "double.wav",
  doubleRelease: "double-release.wav",
  chair: "chair.mp3",
  step1: "step-1.mp3",
  step2: "step-2.mp3",
  step3: "step-3.mp3",
  step4: "step-4.mp3",
  step5: "step-5.mp3",
  step6: "step-6.mp3",
  door: "door.mp3",
  lamp: "lamp.wav",
  cat1: "cat-1.mp3",
  cat2: "cat-2.mp3",
} as const;
type Clip = keyof typeof CLIP_FILES;
const clips = new Map<Clip, AudioBuffer>();
/** Called once each when a clip that was wanted too early arrives. */
const waiting = new Map<Clip, () => void>();
/** The drive while it is running, so a skipped boot can stop it. */
let drive: ClipVoice | null = null;
/** What the ending has playing, so skipping to the card can end it. */
let endingVoices: ClipVoice[] = [];

/** What his headphones are playing (ADR-017 §5). */
interface Track {
  el: HTMLAudioElement;
  /** How much of the top end gets out of the cups. */
  tone: BiquadFilterNode;
  gain: GainNode;
  /** Dips under his voice. */
  duck: GainNode;
  /** Listens to the bass, before any muffling, for `trackBeat`. */
  ear: AnalyserNode;
  bins: Uint8Array<ArrayBuffer>;
  /** Running average of the bass, and the pulse on top of it. */
  bass: number;
  beat: number;
  /** Where in the track he was, and when: he never stops listening, so its
   *  position runs on whether or not anything can be heard. */
  from: number;
  since: number;
  /** When it was last wanted, for the fade before it is paused. */
  wantedAt: number;
  onHide: () => void;
}
let track: Track | null = null;
let trackLevel = 0;

let muted = false;
const muteListeners = new Set<() => void>();

// ------------------------------------------------------------------ mute

/** Read the persisted mute preference. Safe before unlock; browser-only. */
export function loadMutePreference(): boolean {
  try {
    muted = window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    // Private-mode / blocked storage: default to audible, never throw.
    muted = false;
  }
  return muted;
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(next: boolean): void {
  muted = next;
  try {
    window.localStorage.setItem(MUTE_KEY, next ? "1" : "0");
  } catch {
    // Preference simply won't persist; the session still honours it.
  }
  applyMute();
  for (const listener of muteListeners) listener();
}

export function toggleMuted(): void {
  setMuted(!muted);
}

/** Subscribe to mute changes (the toggle control's useSyncExternalStore). */
export function subscribeMute(listener: () => void): () => void {
  muteListeners.add(listener);
  return () => muteListeners.delete(listener);
}

function applyMute(): void {
  if (!master || !ctx) return;
  // Short ramp rather than a hard set — an instant gain step on a running
  // hum is an audible click.
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
}

// ---------------------------------------------------------------- unlock

/**
 * Build the graph and start the room bed. Called from the ch. 0 power
 * press — the visitor's one deliberate gesture, which is what satisfies
 * the autoplay policy. Idempotent: a second press just resumes.
 */
export function unlockAudio(): void {
  if (ctx) {
    void ctx.resume();
    return;
  }
  const Ctor =
    window.AudioContext ??
    (window as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  // No WebAudio (old Safari, locked-down browser): the experience is
  // silent but must not break.
  if (!Ctor) return;

  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(ctx.destination);

  // Built from BUS_GAIN's keys rather than listed twice — adding a bus is
  // then a one-line change and cannot leave a node uncreated.
  buses = {} as Record<Bus, GainNode>;
  for (const name of Object.keys(BUS_GAIN) as Bus[]) {
    const gain = ctx.createGain();
    gain.gain.value = BUS_GAIN[name];
    gain.connect(master);
    buses[name] = gain;
  }

  loadClips(ctx);
  noiseBuffer = makeNoiseBuffer(ctx);
  startHum();
  startTextureBeds();
  startTrack();
  // Context can start "suspended" even from a gesture on some browsers.
  void ctx.resume();
}

/** Tear down (experience unmount). Safe to call when never unlocked. */
export function disposeAudio(): void {
  detachCues?.();
  detachCues = null;
  humGain = null;
  humTone = null;
  fanGain = null;
  stopTrack();
  buses = null;
  master = null;
  noiseBuffer = null;
  clips.clear();
  waiting.clear();
  clickedAt = -Infinity;
  drive = null;
  endingVoices = [];
  void ctx?.close();
  ctx = null;
}

// ------------------------------------------------------------ recordings

function loadClips(context: AudioContext): void {
  for (const [name, file] of Object.entries(CLIP_FILES) as [Clip, string][]) {
    fetch(`/audio/${file}`)
      .then((response) => {
        if (!response.ok) throw new Error(`${file}: ${response.status}`);
        return response.arrayBuffer();
      })
      .then((bytes) => context.decodeAudioData(bytes))
      .then((buffer) => {
        // The experience may have been torn down while this was on its way.
        if (ctx !== context) return;
        clips.set(name, buffer);
        waiting.get(name)?.();
        waiting.delete(name);
      })
      .catch(() => {
        // Missing is a supported state: see `playClip`.
      });
  }
}

interface ClipVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/** Play a recording, or return null if it is not here, so that the caller can
 *  fall back. `rate` moves pitch and length together. */
function playClip(
  name: Clip,
  bus: Bus,
  level: number,
  { rate = 1, delay = 0 } = {},
): ClipVoice | null {
  const buffer = clips.get(name);
  if (!ctx || !buses || !buffer) return null;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const gain = ctx.createGain();
  gain.gain.value = level;
  source.connect(gain).connect(buses[bus]);
  source.start(ctx.currentTime + delay);
  return { source, gain };
}

/** Fade a recording out and end it. Harmless if it has already finished. */
function stopClip(voice: ClipVoice, seconds: number): void {
  if (!ctx) return;
  voice.gain.gain.setTargetAtTime(0, ctx.currentTime, seconds / 4);
  voice.source.stop(ctx.currentTime + seconds * 1.5);
}

/** One of several takes, never the same one twice running. */
function pickTake(count: number, last: number): number {
  const next = Math.floor(textureRand() * (count - 1));
  return next >= last ? next + 1 : next;
}

// ------------------------------------------------------------- synthesis

/** One second of deterministic white noise, reused by every noisy cue. */
function makeNoiseBuffer(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = buffer.getChannelData(0);
  // Seeded, per the repo's no-Math.random house rule — also makes the
  // texture identical run to run, which QA can rely on.
  const rand = mulberry32(0x9815);
  for (let i = 0; i < data.length; i++) data[i] = rand() * 2 - 1;
  return buffer;
}

/** A gain envelope: attack to `peak`, then exponential-ish decay to zero. */
function envelope(
  bus: Bus,
  start: number,
  peak: number,
  attack: number,
  decay: number,
): GainNode | null {
  if (!ctx || !buses) return null;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peak, start + attack);
  // setTargetAtTime tails smoothly; stop the source well past the audible
  // floor so no click survives.
  gain.gain.setTargetAtTime(0.0001, start + attack, decay / 3);
  gain.connect(buses[bus]);
  return gain;
}

interface ToneSpec {
  bus: Bus;
  freq: number;
  /** Optional glide target — the pitch-drop cues use this. */
  toFreq?: number;
  type?: OscillatorType;
  peak?: number;
  attack?: number;
  decay?: number;
  /** Seconds from now. */
  delay?: number;
}

function tone({
  bus,
  freq,
  toFreq,
  type = "sine",
  peak = 0.6,
  attack = 0.004,
  decay = 0.18,
  delay = 0,
}: ToneSpec): void {
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const gain = envelope(bus, start, peak, attack, decay);
  if (!gain) return;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (toFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(toFreq, start + attack + decay);
  }
  osc.connect(gain);
  osc.start(start);
  osc.stop(start + attack + decay + 0.4);
}

interface NoiseSpec {
  bus: Bus;
  peak?: number;
  attack?: number;
  decay?: number;
  delay?: number;
  filter?: BiquadFilterType;
  freq?: number;
  q?: number;
}

function noise({
  bus,
  peak = 0.4,
  attack = 0.002,
  decay = 0.08,
  delay = 0,
  filter = "lowpass",
  freq = 1200,
  q = 1,
}: NoiseSpec): void {
  if (!ctx || !noiseBuffer) return;
  const start = ctx.currentTime + delay;
  const gain = envelope(bus, start, peak, attack, decay);
  if (!gain) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const biquad = ctx.createBiquadFilter();
  biquad.type = filter;
  biquad.frequency.value = freq;
  biquad.Q.value = q;
  src.connect(biquad).connect(gain);
  src.start(start);
  src.stop(start + attack + decay + 0.4);
}

/** FM bell voice — the chime's timbre. Modulator at a non-integer ratio
 *  gives the struck-metal edge without a sample. */
function bell(freq: number, delay: number, peak: number, decay: number): void {
  if (!ctx || !buses) return;
  const start = ctx.currentTime + delay;
  const gain = envelope("machine", start, peak, 0.01, decay);
  if (!gain) return;
  const carrier = ctx.createOscillator();
  carrier.frequency.value = freq;
  const mod = ctx.createOscillator();
  mod.frequency.value = freq * 1.41;
  const modDepth = ctx.createGain();
  modDepth.gain.setValueAtTime(freq * 1.2, start);
  modDepth.gain.setTargetAtTime(0.0001, start, decay / 4);
  mod.connect(modDepth).connect(carrier.frequency);
  carrier.connect(gain);
  carrier.start(start);
  mod.start(start);
  carrier.stop(start + decay + 0.6);
  mod.stop(start + decay + 0.6);
}

// ------------------------------------------------------------ tier-1 cues

/**
 * Degauss thunk — the CRT's magnetic shudder as it wakes.
 *
 * Three layers, and the middle one exists because of what small speakers
 * do: the 92→38 Hz drop is the *feel* of the thunk and a laptop driver
 * reproduces almost none of it, so a mid-band clunk and a wider noise band
 * carry the cue where it is actually heard. Session 19: the owner could not
 * hear the boot at all, and this was the loudest thing in it — a measured
 * 0.36 of output, every bit of it under 100 Hz.
 */
export function playDegauss(): void {
  tone({ bus: "machine", freq: 92, toFreq: 38, type: "triangle", peak: 0.85, decay: 0.5 });
  // The body — the part a laptop can actually move air with.
  tone({ bus: "machine", freq: 232, toFreq: 104, type: "triangle", peak: 0.55, decay: 0.26 });
  noise({ bus: "machine", peak: 0.6, decay: 0.3, filter: "lowpass", freq: 800 });
}

/** Single POST beep — square, sharp, unmistakably a BIOS. Levelled with
 *  the startup chime (≈0.21 at the output): it is one 140 ms event in a
 *  ~2.7 s POST, so if it is merely *present* it is missed. */
export function playBiosBeep(): void {
  tone({ bus: "machine", freq: 1046, type: "square", peak: 0.5, attack: 0.002, decay: 0.14 });
}

/** Startup chime — original rising figure, F–A–C–G' on FM bells. */
export function playStartupChime(): void {
  bell(349.23, 0.0, 0.5, 1.1); // F4
  bell(440.0, 0.12, 0.45, 1.2); // A4
  bell(523.25, 0.24, 0.42, 1.4); // C5
  bell(783.99, 0.38, 0.5, 2.0); // G5 — the ninth, left ringing
}

const CLICKS: Clip[] = ["click1", "click2", "click3", "click4"];
const RELEASES: Clip[] = ["release1", "release2", "release3", "release4"];
let lastClick = -1;
/** Is the button that is down on the second press of a double click? */
let doubled = false;
/** When a mouse button last moved, in ctx time. */
let clickedAt = -Infinity;
/** A window that opens or closes this soon after a click was clicked. */
const CLICKED_S = 0.3;

/** UI click — the shell's mouse button. */
export function playClick(): void {
  if (ctx) clickedAt = ctx.currentTime;
  doubled = false;
  lastClick = pickTake(CLICKS.length, lastClick);
  if (playClip(CLICKS[lastClick], "ui", 0.6)) return;
  noise({ bus: "ui", peak: 0.22, attack: 0.001, decay: 0.014, filter: "bandpass", freq: 2600, q: 0.8 });
}

/** The second press of a double click, on something that a double click opens. */
export function playDoubleClick(): void {
  if (ctx) clickedAt = ctx.currentTime;
  doubled = true;
  if (!playClip("double", "ui", 0.6)) playClick();
}

/** The button coming back up: the same take, quieter. */
export function playClickRelease(): void {
  if (ctx) clickedAt = ctx.currentTime;
  if (doubled) {
    doubled = false;
    if (playClip("doubleRelease", "ui", 0.4)) return;
  }
  if (lastClick >= 0) playClip(RELEASES[lastClick], "ui", 0.35);
}

let hisClick = -1;

/** The figure's own mouse, across the room from the visitor's: the same button,
 *  further away, on the bus his keys are on. */
export function playHisClick(): void {
  hisClick = pickTake(CLICKS.length, hisClick);
  playClip(CLICKS[hisClick], "texture", 0.4);
}

export function playHisRelease(): void {
  if (hisClick >= 0) playClip(RELEASES[hisClick], "texture", 0.24);
}

/** The click is the sound of a click. The glides are for windows opened and
 *  closed from the keyboard, which would otherwise be silent. */
const justClicked = () => !!ctx && ctx.currentTime - clickedAt < CLICKED_S;

export function playWindowOpen(): void {
  if (justClicked()) return;
  tone({ bus: "ui", freq: 420, toFreq: 660, type: "triangle", peak: 0.18, decay: 0.1 });
}

export function playWindowClose(): void {
  if (justClicked()) return;
  tone({ bus: "ui", freq: 620, toFreq: 380, type: "triangle", peak: 0.16, decay: 0.09 });
}

/** Error ding — two-tone, the "you did a wrong" bell. */
export function playErrorDing(): void {
  bell(880, 0, 0.4, 0.5);
  bell(659.25, 0.09, 0.36, 0.8);
}

/** Shutdown — the chime's shape inverted and slowed. */
export function playShutdown(): void {
  bell(523.25, 0.0, 0.42, 1.0);
  bell(392.0, 0.16, 0.4, 1.2);
  bell(261.63, 0.34, 0.45, 1.9);
}

// --------------------------------------------------------------- room bed

/** Low CRT hum bed: mains 60 Hz + its 120 Hz harmonic, plus a whisper of
 *  filtered noise for the room. Runs for the life of the context; level is
 *  what changes (ducking), never the node graph. */
function startHum(): void {
  if (!ctx || !buses) return;
  humGain = ctx.createGain();
  humGain.gain.value = HUM_FREE;
  humGain.connect(buses.room);

  for (const [freq, level] of [
    [60, 0.5],
    [120, 0.22],
  ] as const) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = level;
    osc.connect(gain).connect(humGain);
    osc.start();
  }

  if (noiseBuffer) {
    // Room hiss routed through the tone filter the screen brightness
    // modulates (6.2) — a brighter raster reads as a slightly brighter
    // bed. The sines above stay unfiltered so the 60 Hz floor is constant.
    humTone = ctx.createBiquadFilter();
    humTone.type = "lowpass";
    humTone.frequency.value = 420;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0.12;
    src.connect(humTone).connect(gain).connect(humGain);
    src.start();
  }
}

/** The continuous fan bed (6.2). */
function startTextureBeds(): void {
  if (!ctx || !buses || !noiseBuffer) return;

  // Dusk fan bed — low, slow, felt more than heard; level rides duskDeepen.
  fanGain = ctx.createGain();
  fanGain.gain.value = 0.25;
  fanGain.connect(buses.texture);
  const fan = ctx.createBufferSource();
  fan.buffer = noiseBuffer;
  fan.loop = true;
  const fanFilter = ctx.createBiquadFilter();
  fanFilter.type = "lowpass";
  fanFilter.frequency.value = 190;
  const fanTrim = ctx.createGain();
  fanTrim.gain.value = 0.35;
  fan.connect(fanFilter).connect(fanTrim).connect(fanGain);
  fan.start();
}

/** Duck the room bed while docked (§6.1) — reading music, not cinema. */
export function setHumDucked(ducked: boolean): void {
  if (!ctx || !humGain) return;
  humGain.gain.setTargetAtTime(
    ducked ? HUM_DUCKED : HUM_FREE,
    ctx.currentTime,
    HUM_DUCK_RAMP,
  );
}

/** The machine is off (the ending) or on again: the hum goes with it. */
function setHumOff(off: boolean): void {
  if (!ctx || !humGain) return;
  humGain.gain.setTargetAtTime(off ? 0 : HUM_FREE, ctx.currentTime, 0.12);
}

/** The picture collapsing: a falling whine and the tube's small tick. */
function playTubeOff(): void {
  tone({ bus: "machine", freq: 900, toFreq: 60, type: "sine", peak: 0.16, decay: 0.32 });
  noise({ bus: "machine", peak: 0.2, attack: 0.001, decay: 0.05, filter: "bandpass", freq: 1500 });
}

/** The corner lamp's switch, on his way out. */
export function playLampSwitch(): void {
  if (playInEnding("lamp", 0.55)) return;
  noise({ bus: "ui", peak: 0.4, attack: 0.001, decay: 0.022, filter: "bandpass", freq: 1900, q: 1.2 });
  tone({ bus: "ui", freq: 210, toFreq: 120, type: "triangle", peak: 0.2, attack: 0.001, decay: 0.04 });
}

// -------------------------------------------------- tier-2/3 texture (6.2)

/** Seeded variation so repeated cues aren't machine-identical. */
const textureRand = mulberry32(0x6c1a);

/** Share of presses that are the regular key; the rest are space bars. */
const MAIN_KEY = 0.82;
const SPACE_BARS: Clip[] = ["key2", "key3", "key4"];

/**
 * One key clack. Called on the typing rig's tap events (never a parallel
 * timer — 6.2 acceptance): the caller watches `typingState.taps` and fires
 * once per increment, so the sound cannot drift from the finger motion.
 */
export function playClack(): void {
  const r = textureRand();
  const key =
    textureRand() < MAIN_KEY
      ? "key1"
      : SPACE_BARS[Math.floor(textureRand() * SPACE_BARS.length)];
  // Every finger and every key a little different.
  const level = 0.42 + textureRand() * 0.2;
  if (playClip(key, "texture", level, { rate: 0.94 + r * 0.13 })) return;
  // Two layers: the keycap's plastic knock and the switch's click.
  tone({
    bus: "texture",
    freq: 150 + r * 60,
    toFreq: 70,
    type: "triangle",
    peak: 0.3,
    attack: 0.001,
    decay: 0.035,
  });
  noise({
    bus: "texture",
    peak: 0.16,
    attack: 0.001,
    decay: 0.018,
    filter: "bandpass",
    freq: 1900 + r * 900,
    q: 1.4,
  });
}

/**
 * One syllable of the figure's voice (ADR-016 §1): a soft rounded blip, a few
 * to a line, wandering in pitch so a sentence does not read as a beep. On the
 * `ui` bus because it is a cue and not garnish.
 */
export function playVoiceBlip(): void {
  const r = textureRand();
  // Over the track he speaks up a little, and the track makes way.
  const over = trackLevel > 0;
  if (over) duckTrack();
  tone({
    bus: "ui",
    freq: 165 + r * 55,
    toFreq: 140 + r * 40,
    type: "triangle",
    peak: over ? 0.17 : 0.1,
    attack: 0.008,
    decay: 0.055,
  });
}

/**
 * Hard-drive seek chatter — paced by the 3.3 boot lines (one burst per
 * POST line), not by a timer of its own, so the drive "works" exactly when
 * the sequencer says the machine is working.
 *
 * This is what fills the POST: nine bursts across ~2.7 s, and the only
 * continuous sound the phase has. It was voiced at 0.041 of output — 2.5×
 * quieter than a key clack, in 20–50 ms grains, under the hum bed — which
 * is to say not voiced at all. `texture` is a whole tier's bus and its trim
 * belongs to the whole tier, so the level is corrected per cue.
 */
export function playHddSeek(): void {
  if (drive) return; // the recording is already running through the POST
  const bursts = 3 + Math.floor(textureRand() * 3);
  for (let i = 0; i < bursts; i++) {
    noise({
      bus: "texture",
      peak: 0.34,
      attack: 0.001,
      decay: 0.02 + textureRand() * 0.03,
      delay: i * (0.045 + textureRand() * 0.05),
      filter: "bandpass",
      freq: 700 + textureRand() * 1500,
      q: 2.5,
    });
  }
}

/** The switch under his finger, and the drive spinning up behind it. The drive
 *  runs through the POST and the splash; `stopDrive` ends it at the desktop. */
function playPowerSwitch(): void {
  const pressed = performance.now();
  const since = () => (performance.now() - pressed) / 1000;
  // The finger lands about half a second after loading begins, so these two
  // may still be on their way. Late is fine for a moment; after that the switch
  // is dropped, and the seeks carry on in place of the drive.
  whenLoaded("power", () => {
    if (since() < 0.35) playClip("power", "machine", 1);
  });
  whenLoaded("drive", () => {
    if (since() > 2) return;
    drive = playClip("drive", "texture", 0.8, {
      delay: Math.max(0.25 - since(), 0),
    });
  });
}

function whenLoaded(name: Clip, play: () => void): void {
  if (clips.has(name)) play();
  else waiting.set(name, play);
}

function stopDrive(): void {
  waiting.delete("power");
  waiting.delete("drive");
  if (drive) stopClip(drive, 0.8);
  drive = null;
}

// ---------------------------------------------------------------- ending
//
// On the `ui` bus, like the lamp's switch: they tell the story, like it.
// `AudioTextures` and `CatMotion` call them off the figures'
// own clocks.

const STEPS: Clip[] = ["step1", "step2", "step3", "step4", "step5", "step6"];
let lastStep = -1;

function playInEnding(name: Clip, level: number, rate = 1): boolean {
  const voice = playClip(name, "ui", level, { rate });
  if (voice) endingVoices.push(voice);
  return voice !== null;
}

/** A foot coming down. `level` falls as he goes off down the hall. */
export function playFootstep(level: number): void {
  lastStep = pickTake(STEPS.length, lastStep);
  playInEnding(STEPS[lastStep], 0.5 * level, 0.96 + textureRand() * 0.08);
}

/** The chair pushed back from the desk, and rolling on as he gets up. */
export function playChair(): void {
  playInEnding("chair", 0.55);
}

export function playDoor(): void {
  playInEnding("door", 0.55);
}

/** Nimbus as he stirs, Ivy at her look back. */
export function playMeow(cat: "nimbus" | "ivy"): void {
  playInEnding(cat === "nimbus" ? "cat1" : "cat2", 0.32);
}

/** Skipped to the card: whatever the ending had playing goes with it. */
export function stopEndingSounds(): void {
  for (const voice of endingVoices) stopClip(voice, 0.25);
  endingVoices = [];
}

/**
 * Egg stinger for the 8.x easter eggs — a short bright arpeggio. Provided
 * now so P8 has the cue ready; nothing calls it yet.
 */
export function playEggStinger(): void {
  bell(1174.66, 0, 0.3, 0.4);
  bell(1567.98, 0.07, 0.28, 0.5);
  bell(2093.0, 0.14, 0.24, 0.7);
}

/**
 * Hum shifts with screen brightness (6.2): a brighter raster draws more
 * beam current, so the flyback sings a little louder and brighter. Driven
 * per frame from `screenLight.luminance`.
 */
export function setHumBrightness(luminance: number): void {
  if (!ctx || !humTone) return;
  const k = Math.min(Math.max(luminance, 0), 1);
  // Gentle range — this is a bed, not an effect the visitor should notice
  // as "reacting". setTargetAtTime smooths the per-frame writes.
  humTone.frequency.setTargetAtTime(300 + k * 520, ctx.currentTime, 0.3);
}

/** Dusk room tone + fan bed, driven by `experienceState.duskDeepen`. */
export function setDuskTone(deepen: number): void {
  if (!ctx || !fanGain) return;
  const k = Math.min(Math.max(deepen, 0), 1);
  fanGain.gain.setTargetAtTime(0.25 + k * 0.55, ctx.currentTime, 0.6);
}

// ----------------------------------------------------------------- track

/** Full level beside his head. Comfortable, not loud (ADR-017 §5). */
const TRACK_GAIN = 1.2;
/** Low-pass at the edge of hearing, and beside his head. */
const TRACK_MUFFLED_HZ = 350;
const TRACK_CLEAR_HZ = 14000;
/** Length of `track.mp3`, until the file itself says. */
const TRACK_S = 120;
/** Kept clear of when joining, since the file fades at both ends. */
const TRACK_EDGE_S = 6;
/** Long enough after silence for the fade to have finished. */
const TRACK_REST_S = 1.2;

/**
 * Streamed through a media element, so two minutes of music are never held
 * decoded. It has to be played once inside the visitor's own press, or an
 * iPhone refuses to start it later from the frame loop; `setTrackLevel` pauses
 * it again until the camera is near.
 */
function startTrack(): void {
  if (!ctx || !buses) return;
  const el = new Audio("/audio/track.mp3");
  el.loop = true;
  el.preload = "auto";
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = TRACK_MUFFLED_HZ;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  const duck = ctx.createGain();
  const source = ctx.createMediaElementSource(el);
  const ear = ctx.createAnalyser();
  ear.fftSize = 512;
  ear.smoothingTimeConstant = 0.3;
  source.connect(ear);
  source
    .connect(tone)
    .connect(gain)
    .connect(duck)
    .connect(buses.music);
  // The frame loop stops with the tab; the music must not play on without it.
  const onHide = () => {
    if (document.hidden) el.pause();
  };
  document.addEventListener("visibilitychange", onHide);
  track = {
    el,
    tone,
    gain,
    duck,
    ear,
    bins: new Uint8Array(ear.frequencyBinCount),
    bass: 0,
    beat: 0,
    // Somewhere different every visit, which nothing else here should be.
    from: Math.random() * TRACK_S,
    since: performance.now(),
    wantedAt: ctx.currentTime,
    onHide,
  };
  el.currentTime = trackPosition(track);
  // A refusal or a missing file leaves the headphones silent, nothing more.
  el.play().catch(() => {});
}

function stopTrack(): void {
  if (track) {
    document.removeEventListener("visibilitychange", track.onHide);
    track.el.pause();
    track.el.removeAttribute("src");
    track.el.load();
  }
  track = null;
  trackLevel = 0;
}

/** Where he has got to by now. */
function trackPosition({ el, from, since }: Track): number {
  const length = Number.isFinite(el.duration) ? el.duration : TRACK_S;
  const at = (from + (performance.now() - since) / 1000) % length;
  return Math.min(Math.max(at, TRACK_EDGE_S / 6), length - TRACK_EDGE_S);
}

/**
 * How near the camera is to his head, 0 to 1, every frame. It gets louder and
 * clearer together: a murmur from across the desk, all of it beside his ear.
 */
export function setTrackLevel(nearness: number): void {
  if (!ctx || !track) return;
  // A page at rest can sit a fraction of a pixel into the next move.
  const level = nearness < 0.02 ? 0 : nearness;
  const { el, tone, gain } = track;
  const now = ctx.currentTime;
  const wanted = level > 0 && !muted;
  if (wanted) {
    track.wantedAt = now;
    if (el.paused) {
      el.currentTime = trackPosition(track);
      el.play().catch(() => {});
    }
  } else if (!el.paused && now - track.wantedAt > TRACK_REST_S) {
    el.pause();
  }
  if (Math.abs(level - trackLevel) < 0.005 && (level > 0 || trackLevel === 0))
    return;
  trackLevel = level;
  gain.gain.setTargetAtTime(level * TRACK_GAIN, now, 0.15);
  tone.frequency.setTargetAtTime(
    TRACK_MUFFLED_HZ * (TRACK_CLEAR_HZ / TRACK_MUFFLED_HZ) ** (level * level),
    now,
    0.15,
  );
}

/** The track's level as far as a visitor can tell: 0 while muted, still
 *  loading, or refused by the browser. */
export function trackAudible(): number {
  if (!track || muted || ctx?.state !== "running") return 0;
  const { el } = track;
  return el.paused || el.readyState < 3 ? 0 : trackLevel;
}

/** How hard the track is hitting right now, 0 to 1: a quick rise on each kick
 *  and a slower fall. Call it once a frame; `ms` is the time since the last. */
export function trackBeat(ms: number): number {
  if (!track || trackAudible() === 0) return 0;
  const { ear, bins } = track;
  ear.getByteFrequencyData(bins);
  // The lowest bins, about 90 to 260 Hz: kick drum and bass.
  const bass = (bins[1] + bins[2] + bins[3]) / (3 * 255);
  const hit = Math.min(Math.max((bass - track.bass) * 7, 0), 1);
  track.bass += (bass - track.bass) * Math.min(ms / 350, 1);
  track.beat = Math.max(hit, track.beat * Math.exp(-ms / 130));
  return track.beat;
}

/** Out of the way of a syllable, and back once he has finished talking. */
function duckTrack(): void {
  if (!ctx || !track) return;
  const { gain } = track.duck;
  const now = ctx.currentTime;
  gain.cancelScheduledValues(now);
  gain.setTargetAtTime(0.35, now, 0.04);
  gain.setTargetAtTime(1, now + 0.45, 0.3);
}

// ------------------------------------------------------------- shell cues

/**
 * Wire boot-phase and window cues by *observing* win98State rather than
 * calling into it from every mutation site — the store keeps its purity
 * and no app/shell component grows an audio import. Returns a detach fn.
 */
export function attachShellCues(): () => void {
  let lastPhase: BootPhase = win98State.phase;
  let lastWindowIds = win98State.windows.map((w) => w.id).join("|");
  let lastWindowCount = win98State.windows.length;
  let lastPostCount = win98State.postLines.length;

  const unsubscribe = subscribeWin98(() => {
    const { phase, windows, postLines } = win98State;

    if (phase !== lastPhase) {
      // POST begins with the tube waking: thunk, then the BIOS beep on the
      // first line's beat (bootSequencer pushes it immediately after).
      if (phase === "post") {
        playPowerSwitch();
        playDegauss();
        window.setTimeout(playBiosBeep, 220);
      } else if (phase === "splash") {
        playStartupChime();
      } else if (phase === "shutdown") {
        playShutdown();
      } else if (phase === "off") {
        playTubeOff();
      }
      // A dead tube does not hum, and waking it brings the hum back.
      if (phase === "off" || phase === "post") setHumOff(phase === "off");
      // However the desktop was reached, a skip included.
      if (phase === "desktop" || phase === "off") stopDrive();
      lastPhase = phase;
    }

    // Drive chatter (6.2) paced by the POST lines themselves — one burst
    // per line the sequencer pushes, so the drive works when the machine
    // says it is working. clearPostLines() resets rather than fires.
    if (postLines.length !== lastPostCount) {
      if (postLines.length > lastPostCount) playHddSeek();
      lastPostCount = postLines.length;
    }

    // Compare identity, not just length: close-then-open inside one
    // notify batch would net to zero on a count-only check.
    const ids = windows.map((w) => w.id).join("|");
    if (ids !== lastWindowIds) {
      if (windows.length > lastWindowCount) playWindowOpen();
      else if (windows.length < lastWindowCount) playWindowClose();
      lastWindowIds = ids;
      lastWindowCount = windows.length;
    }
  });

  detachCues = unsubscribe;
  return unsubscribe;
}

"use client";

// What his headphones are playing (ADR-017 §5): the record, thrown out of the
// ear cup and spinning beside his head, and pixel notes drifting after it. Both
// follow what can actually be heard, so muted or still loading, neither
// is there, and the record jumps to the track's own beat.
//
// Page elements placed from `headAnchor`, like the speech bubble, and never in
// its way: a spot that would touch the bubble, his head or a control is not
// used, and with no spot left the card stays away.

import { useEffect, useRef, useState } from "react";
import { trackAudible, trackBeat } from "@/lib/audio";
import { stopProgress } from "@/lib/chapters";
import { experienceState } from "@/lib/experienceState";
import { mulberry32 } from "@/lib/prng";

/** Up once the music is properly there, down before it has quite gone. */
const SHOW_AT = 0.35;
const HIDE_AT = 0.22;
const POP_MS = 1050;
/** Share of that spent squeezing out of the ear cup, before it flies. */
const SQUEEZE = 0.34;
/** How big it has got by then. */
const SQUEEZED = 0.3;
const DROP_MS = 380;
/** The disc comes out of the sleeve once the sleeve has nearly landed. */
const DISC_MS = 520;
/** The record belongs to the reveal. The track is heard again on the way to the
 *  desktop, past his other ear, and only the notes come out then. */
const RECORD_UNTIL = stopProgress("keyboard");
/** It waits for the shot: his head holding still, slower than this in px per ms,
 *  for this long. By then the bubble is up too, and the free spots are final. */
const STILL_SPEED = 0.12;
const STILL_MS = 180;
/** 33 1/3 a minute, in degrees per ms. */
const SPIN = 0.2;

const MARGIN = 16;
/** Between the card and his hair, and between the card and the bubble. */
const HEAD_GAP = 24;
const BUBBLE_GAP = 14;

/** The two shapes it comes in, in px: sleeve over name, or side by side.
 *  `disc` is how much of the record shows past the sleeve. The stylesheet lays
 *  `.record` out to exactly these. */
const TALL = { w: 196, h: 204, sleeve: 150, disc: 46 };
const ROW = { w: 218, h: 74, sleeve: 74, disc: 24 };

interface Spot {
  row: boolean;
  /** Left of his head: the disc comes out on the far side, so to the left. */
  flip: boolean;
  x: number;
  y: number;
}
interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Everything the card must miss, in px. Filled in place every frame. */
const blocked: Rect[] = Array.from({ length: 5 }, () => ({
  left: 0,
  top: 0,
  right: 0,
  bottom: 0,
}));
function setRect(r: Rect, left: number, top: number, right: number, bottom: number) {
  r.left = left;
  r.top = top;
  r.right = right;
  r.bottom = bottom;
}

/** Spot number `i` for this frame, best first, or false when there are no more. */
function spotAt(i: number, vw: number, vh: number, out: Spot): boolean {
  const head = experienceState.headAnchor;
  const hx = head.x * vw;
  const hy = head.y * vh;
  const reach = head.radius * vh + HEAD_GAP;
  // The bubble takes the roomier side of his head, so this is the other one.
  const side = hx < vw / 2 ? -1 : 1;
  const beside = (row: boolean, dir: number) => {
    const { w, h } = row ? ROW : TALL;
    out.row = row;
    out.flip = dir < 0;
    out.x = dir > 0 ? hx + reach : hx - reach - w;
    out.y = Math.min(Math.max(hy - h * 0.45, MARGIN), vh - MARGIN - h);
  };
  if (i === 0) beside(false, side);
  else if (i === 1) beside(true, side);
  else if (i === 2) beside(false, -side);
  else if (i === 3 || i === 4) {
    // A phone: the empty wall over the bubble.
    out.row = i === 4;
    out.flip = false;
    out.x = MARGIN;
    out.y = MARGIN;
  } else if (i === 5) {
    // Under the Skip button's level, where the row is too wide to sit beside it.
    out.row = true;
    out.flip = false;
    out.x = MARGIN;
    out.y = 80;
  } else return false;
  return true;
}

function free({ row, x, y }: Spot, vw: number, vh: number): boolean {
  const { w, h } = row ? ROW : TALL;
  if (x < MARGIN || y < MARGIN || x + w > vw - MARGIN || y + h > vh - MARGIN)
    return false;
  for (const r of blocked) {
    if (x < r.right && x + w > r.left && y < r.bottom && y + h > r.top)
      return false;
  }
  return true;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
/** Arrives a little past the mark and settles back. */
const land = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

// --- The notes ----------------------------------------------------------------

/** Pixel grids: a quaver, a pair, and a semiquaver. */
const NOTES = [
  ["...##..", "...###.", "...#.##", "...#..#", "...#...", ".###...", "####...", ".##...."],
  ["..#####", "..#####", "..#...#", "..#...#", "..#...#", ".##..##", "###.###", ".#...#."],
  ["...##..", "...###.", "...##.#", "...###.", "...#.##", ".###..#", "####...", ".##...."],
].map((rows) =>
  rows
    .flatMap((row, y) =>
      [...row].map((cell, x) => (cell === "#" ? `M${x} ${y}h1v1h-1z` : "")),
    )
    .join(""),
);
const NOTE_COUNT = 4;
const NOTE_LIFE_S = 2.8;
/** Whole steps of this many px, so they move like the pixels they are. */
const NOTE_STEP = 3;

export function RecordCard() {
  // The cover is not fetched until there is music to go with it.
  const [heard, setHeard] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLImageElement>(null);
  const disc = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const gloss = useRef<HTMLDivElement>(null);
  const glow = useRef<HTMLDivElement>(null);
  const rings = useRef<(HTMLDivElement | null)[]>([]);
  const notes = useRef<(SVGSVGElement | null)[]>([]);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rand = mulberry32(0x9e11);
    const flights = Array.from({ length: NOTE_COUNT }, (_, i) => ({
      // Spread over one life, so they leave the headphones one at a time.
      age: -(i / NOTE_COUNT) * NOTE_LIFE_S,
      x: 0,
      y: 0,
      drift: 0,
      sway: 0,
    }));
    const spot: Spot = { row: false, flip: false, x: 0, y: 0 };
    const trial: Spot = { row: false, flip: false, x: 0, y: 0 };
    let chosen = -1;
    let open = 0;
    let out = 0;
    let angle = 0;
    let since = 0;
    let lastHx = 0;
    let lastHy = 0;
    let stillFor = 0;
    let on = false;
    let known = false;
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const ms = Math.min(now - last, 100);
      last = now;
      const level = trackAudible();
      if (level > 0 && !known) {
        known = true;
        setHeard(true);
      }
      on = level > (on ? HIDE_AT : SHOW_AT);
      if (!known) return;

      const { innerWidth: vw, innerHeight: vh } = window;
      const { headAnchor: head, bubble } = experienceState;
      const hx = head.x * vw;
      const hy = head.y * vh;
      const r = head.radius * vh;
      const moved = Math.hypot(hx - lastHx, hy - lastHy);
      stillFor = moved > STILL_SPEED * ms ? 0 : stillFor + ms;
      lastHx = hx;
      lastHy = hy;
      setRect(blocked[0], hx - r, hy - r, hx + r, hy + r);
      if (bubble.shown)
        setRect(
          blocked[1],
          bubble.left - BUBBLE_GAP,
          bubble.top - BUBBLE_GAP,
          bubble.right + BUBBLE_GAP,
          bubble.bottom + BUBBLE_GAP,
        );
      else setRect(blocked[1], 0, 0, 0, 0);
      // Skip intro, the mute button, and the scroll cue.
      setRect(blocked[2], vw - 150, 0, vw, 72);
      setRect(blocked[3], vw - 60, vh - 60, vw, vh);
      setRect(blocked[4], vw / 2 - 70, vh - 140, vw / 2 + 70, vh);

      const node = card.current;
      if (node) {
        const ready = !!cover.current?.complete && cover.current.naturalWidth > 0;
        const wanted =
          on &&
          ready &&
          head.onScreen &&
          experienceState.scrollProgress < RECORD_UNTIL;
        // Stay in the spot it has while that is free. A better one coming up
        // does not move it, and a new one is taken only once it has closed.
        let fits = false;
        if (chosen >= 0) {
          spotAt(chosen, vw, vh, trial);
          fits = free(trial, vw, vh);
          if (fits || open > 0) Object.assign(spot, trial);
        }
        if (open === 0 && stillFor < STILL_MS) fits = false;
        else if (wanted && !fits && open === 0) {
          chosen = -1;
          for (let i = 0; spotAt(i, vw, vh, trial); i++) {
            if (!free(trial, vw, vh)) continue;
            chosen = i;
            fits = true;
            Object.assign(spot, trial);
            break;
          }
        }
        // Something has moved onto it: gone at once, not shrinking underneath.
        if (!fits) open = 0;
        else if (still) open = wanted ? 1 : 0;
        else if (wanted) open = Math.min(open + ms / POP_MS, 1);
        else open = Math.max(open - ms / DROP_MS, 0);

        const beat = still ? 0 : trackBeat(ms);
        since = open > 0 ? since + ms : 0;
        if (open === 0) out = 0;
        else if (still) out = 1;
        else if (wanted && open > 0.85) out = Math.min(out + ms / DISC_MS, 1);
        else if (!wanted) out = Math.min(out, open);

        node.style.visibility = open > 0 ? "visible" : "hidden";
        if (open > 0) {
          const size = spot.row ? ROW : TALL;
          const dir = spot.flip ? -1 : 1;
          node.toggleAttribute("data-row", spot.row);
          node.toggleAttribute("data-flip", spot.flip);

          // From the ear cup to its place along an arc, growing and unwinding
          // as it comes. Leaving is the same path, taken without the bounce.
          const flight = Math.max((open - SQUEEZE) / (1 - SQUEEZE), 0);
          const t = wanted ? land(flight) : smooth(open);
          const grown = wanted
            ? SQUEEZED * smooth(Math.min(open / SQUEEZE, 1)) +
              (1 - SQUEEZED) * t
            : Math.max(smooth(open), 0.02);
          const homeX = spot.x + size.w / 2;
          const homeY = spot.y + size.h / 2;
          const fromX = head.earX * vw;
          const fromY = head.earY * vh;
          const lift = Math.sin((wanted ? flight : open) * Math.PI) * r * 0.45;
          const x = fromX + (homeX - fromX) * t - size.w / 2;
          const y = fromY + (homeY - fromY) * t - lift - size.h / 2;

          // Hanging there it is never quite still.
          const s = still ? 0 : since / 1000;
          const turn = Math.sin(s * 0.9) * 9 - dir * 17;
          const nod = Math.sin(s * 1.3 + 1) * 4 + 5;
          const roll = Math.sin(s * 0.7) * 1.6 + dir * 2;
          const wound = 1 - smooth(wanted ? flight : open);
          node.style.width = `${size.w}px`;
          node.style.height = `${size.h}px`;
          node.style.transform =
            `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) perspective(620px) ` +
            `scale(${(grown * (1 + beat * 0.035)).toFixed(3)}) ` +
            `rotateZ(${(roll - dir * wound * 200).toFixed(1)}deg) ` +
            `rotateY(${(turn + dir * wound * 150).toFixed(1)}deg) rotateX(${nod.toFixed(1)}deg)`;

          if (disc.current)
            disc.current.style.transform = `translateX(${(land(out) * size.disc * dir).toFixed(1)}px)`;
          if (!still) angle = (angle + ms * SPIN) % 360;
          if (label.current)
            label.current.style.transform = `rotate(${angle.toFixed(1)}deg)`;
          // The light slides over the sleeve as it turns.
          if (gloss.current)
            gloss.current.style.transform = `translateX(${(turn * 7).toFixed(1)}%)`;
          if (glow.current)
            glow.current.style.opacity = (0.35 + beat * 0.65).toFixed(2);
        }

        // Rings off the cup it came out of: hard as it pops, then on the beat.
        for (let i = 0; i < 2; i++) {
          const ring = rings.current[i];
          if (!ring) continue;
          const grow = ((now / 900 + i / 2) % 1 + 1) % 1;
          const loud = open <= 0 || still ? 0 : wanted && open < 1 ? 0.9 : beat * 0.55;
          ring.style.opacity = (loud * (1 - grow)).toFixed(2);
          ring.style.transform = `translate(${(head.earX * vw).toFixed(1)}px, ${(head.earY * vh).toFixed(1)}px) scale(${(r * (0.25 + grow * 0.75)).toFixed(1)})`;
        }
      }

      // Off to the side the ear is on.
      const away = head.earX < head.x ? -1 : 1;
      for (let i = 0; i < NOTE_COUNT; i++) {
        const note = notes.current[i];
        if (!note) continue;
        const flight = flights[i];
        const before = flight.age;
        flight.age += ms / 1000;
        if (flight.age > NOTE_LIFE_S) flight.age -= NOTE_LIFE_S;
        const leaving = flight.age >= 0 && (before < 0 || flight.age < before);
        if (leaving) {
          flight.drift = 0.15 + rand() * 0.75;
          flight.sway = rand() * Math.PI * 2;
          // Decided as it sets off: a note already out finishes its flight.
          flight.x = on && head.onScreen && !still ? 1 : 0;
        }
        const t = flight.age / NOTE_LIFE_S;
        const flying = flight.x > 0 && t >= 0 && level > 0 && head.onScreen;
        note.style.opacity = flying
          ? Math.min(t * 8, (1 - t) * 2.5, 0.9).toFixed(2)
          : "0";
        if (!flying) continue;
        const x =
          head.earX * vw +
          away * flight.drift * t * r +
          Math.sin(t * 7 + flight.sway) * r * 0.09;
        const y = head.earY * vh - r * (0.35 + 1.25 * t);
        note.style.transform = `translate(${Math.round(x / NOTE_STEP) * NOTE_STEP}px, ${Math.round(y / NOTE_STEP) * NOTE_STEP}px)`;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (!heard) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
    >
      {Array.from({ length: NOTE_COUNT }, (_, i) => (
        <svg
          key={i}
          ref={(node) => {
            notes.current[i] = node;
          }}
          viewBox="0 0 7 8"
          width={21}
          height={24}
          shapeRendering="crispEdges"
          className="absolute top-0 left-0 text-w98-amber"
          style={{ opacity: 0 }}
        >
          <path d={NOTES[i % NOTES.length]} fill="currentColor" />
        </svg>
      ))}
      {[0, 1].map((i) => (
        <div
          key={i}
          ref={(node) => {
            rings.current[i] = node;
          }}
          className="record-ring"
          style={{ opacity: 0 }}
        />
      ))}
      <div ref={card} className="record" style={{ visibility: "hidden" }}>
        <div ref={glow} className="record__glow" />
        <div ref={disc} className="record__disc">
          <div ref={label} className="record__label" />
        </div>
        <div className="record__sleeve">
          {/* eslint-disable-next-line @next/next/no-img-element -- static export */}
          <img ref={cover} src="/record/nine-lives.webp" alt="" />
          <div ref={gloss} className="record__gloss" />
        </div>
        <p>
          <span>BROKEN PIPELINE</span>
          <span>Nine Lives</span>
        </p>
      </div>
    </div>
  );
}

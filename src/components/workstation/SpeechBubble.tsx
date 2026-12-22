"use client";

// The figure's speech bubble (ADR-016 §1): white, thick black outline, a tail
// to his beard. One at a time, one per stop.
//
// Two copies of the line, on purpose. The one drawn types itself out and is
// `aria-hidden`; the one announced is whole from the first moment, in a live
// region that is always mounted, so a screen reader hears one sentence once
// rather than a letter at a time.
//
// Frame path: one rAF reads `headAnchor` and writes styles and the outline's
// path straight to the nodes. React state changes only when the line does.

import { useEffect, useRef, useState } from "react";
import { STOPS, vhToProgress } from "@/lib/chapters";
import { endingActive, endingSeconds, endingState } from "@/lib/ending";
import { experienceState } from "@/lib/experienceState";
import { INTRO_LINES, type IntroLine } from "@/lib/introScript";
import { powerPressState } from "@/lib/powerPress";
import { win98State } from "@/lib/win98State";
import { playVoiceBlip } from "@/lib/audio";
import { nod } from "./character/idle";

const SPOKEN = INTRO_LINES.flatMap((line) => {
  const stop = STOPS.find((s) => s.id === line.stop);
  return stop ? [{ line, p: stop.p }] : [];
});
const [HELLO, INVITATION] = INTRO_LINES;
const GOODBYE = INTRO_LINES[INTRO_LINES.length - 1];
/** On his feet and stretched, he turns round to say it; it goes as he does. */
const GOODBYE_AT_S = 4.5;
const GOODBYE_UNTIL_S = 1.1;

/** The two opening lines run on a clock, from the loading panel lifting. The
 *  second one stays until power is pressed: it is the instruction. */
const HELLO_AT_MS = 900;
const HELLO_UNTIL_MS = 3700;
const INVITATION_AT_MS = 4000;

type Clear = keyof typeof experienceState.keepClear;

/**
 * Where a line's bubble goes when beside his face is wrong. `side` fixes the
 * side of his head. `edge` is for frames he is out of: the bubble sits against
 * the screen edge nearest him with its tail running off it, as close to
 * height `y` as `clear` allows.
 */
interface Placement {
  side?: "left" | "above";
  edge?: "left" | "right";
  /** The edge to use only when the frame is too narrow to hold his head. */
  narrowEdge?: "left" | "right";
  y?: number;
  clear?: Clear[];
}
const PLACEMENTS: Record<number, Placement> = {
  // Left, because the power button is on his right.
  1: { side: "left" },
  2: { side: "left" },
  3: { edge: "right", y: 0.5, clear: ["glass", "monitor"] },
  7: { edge: "right", y: 0.2 },
  8: { edge: "right", y: 0.2 },
  9: { edge: "left", y: 0.45, clear: ["cats"] },
  // Above, because the monitor is on his right.
  10: {
    side: "above",
    narrowEdge: "left",
    y: 0.15,
    clear: ["glass", "monitor"],
  },
};

/** The bubble arrives as the camera is coming to rest and leaves once the
 *  page has clearly moved on. The gap stops it flickering in between. */
const SHOW_WITHIN = vhToProgress(1.5);
const HIDE_BEYOND = vhToProgress(7);

const CHARS_PER_S = 48;
/** A voice blip every few letters: a murmur, not a typewriter. */
const BLIP_EVERY = 4;
const POP_MS = 220;
const FADE_MS = 160;

/** Clear space kept to the viewport's edges, in px. */
const MARGIN = 16;
/** Gap between the head's keep-out circle and the bubble. */
const GAP = 30;
/** …and the least of it a tight frame may leave beside him. */
const GAP_MIN = 8;
const CORNER = 24;
/** Room for the tail between an edge bubble and the edge. */
const EDGE_GAP = 40;
/** The Skip button's corner, kept free of bubbles. */
const SKIP_W = 170;
const SKIP_H = 72;
/** Half the tail's width where it leaves the bubble. */
const TAIL_HALF = 13;

/** Overlap in px² between a bubble and the rectangles it must not cover.
 *  Earlier ones weigh more, for screens too small to miss them all. */
function overlap(
  x: number,
  y: number,
  w: number,
  h: number,
  clear: Clear[],
): number {
  let total = 0;
  for (let i = 0; i < clear.length; i++) {
    const r = experienceState.keepClear[clear[i]];
    const across =
      Math.min(x + w, r.right * window.innerWidth) -
      Math.max(x, r.left * window.innerWidth);
    const down =
      Math.min(y + h, r.bottom * window.innerHeight) -
      Math.max(y, r.top * window.innerHeight);
    if (across > 0 && down > 0) total += across * down * (i === 0 ? 20 : 1);
  }
  return total;
}

type Side = "left" | "right" | "above";

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max));

/** Rounded rectangle and tail as ONE outline, so no border line crosses the
 *  mouth of the tail. Coordinates are local to the bubble's top-left. */
function outline(
  w: number,
  h: number,
  side: Side,
  tipX: number,
  tipY: number,
): string {
  const r = Math.min(CORNER, h / 2, w / 2);
  const y = clamp(tipY, r + TAIL_HALF, h - r - TAIL_HALF);
  const x = clamp(tipX, r + TAIL_HALF, w - r - TAIL_HALF);
  const tail = {
    right: `V${y + TAIL_HALF} Q${tipX / 2} ${y + 4} ${tipX} ${tipY} Q${tipX / 2} ${y - 8} 0 ${y - TAIL_HALF}`,
    left: `V${y - TAIL_HALF} Q${(w + tipX) / 2} ${y - 8} ${tipX} ${tipY} Q${(w + tipX) / 2} ${y + 4} ${w} ${y + TAIL_HALF}`,
    above: `H${x + TAIL_HALF} Q${x + 6} ${(h + tipY) / 2} ${tipX} ${tipY} Q${x - 6} ${(h + tipY) / 2} ${x - TAIL_HALF} ${h}`,
  }[side];
  return [
    `M${r} 0 H${w - r} Q${w} 0 ${w} ${r}`,
    side === "left" ? tail : "",
    `V${h - r} Q${w} ${h} ${w - r} ${h}`,
    side === "above" ? tail : "",
    `H${r} Q0 ${h} 0 ${h - r}`,
    side === "right" ? tail : "",
    `V${r} Q0 0 ${r} 0 Z`,
  ].join(" ");
}

export function SpeechBubble() {
  const [line, setLine] = useState<IntroLine | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);
  const said = useRef<HTMLSpanElement>(null);
  const unsaid = useRef<HTMLSpanElement>(null);

  // Which line is due. Kept apart from the drawing below, so the watcher
  // outlives every individual bubble.
  useEffect(() => {
    let raf = 0;
    let current: IntroLine | null = null;
    let openedAt = -1;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const { scrollProgress, docked } = experienceState;
      let due: IntroLine | null = null;
      const { phase } = win98State;
      const opening =
        !endingActive() &&
        phase === "off" &&
        powerPressState.phase === "armed";
      // The film can start again, and he greets that visitor too.
      if (!opening) openedAt = -1;
      if (
        endingSeconds("stands") >= GOODBYE_AT_S &&
        endingState.phase !== "card" &&
        endingSeconds("walks") < GOODBYE_UNTIL_S
      ) {
        due = GOODBYE;
      } else if (opening) {
        const loading = document.documentElement.hasAttribute("data-loader");
        if (openedAt < 0 && !loading) openedAt = now;
        const t = openedAt < 0 ? 0 : now - openedAt;
        if (t >= INVITATION_AT_MS) due = INVITATION;
        else if (t >= HELLO_AT_MS && t < HELLO_UNTIL_MS) due = HELLO;
      } else if (
        !endingActive() &&
        !docked &&
        (phase === "post" || phase === "splash" || phase === "desktop")
      ) {
        for (const spoken of SPOKEN) {
          const away = Math.abs(scrollProgress - spoken.p);
          const reach = spoken.line === current ? HIDE_BEYOND : SHOW_WITHIN;
          if (away < reach) due = spoken.line;
        }
      }
      if (due === current) return;
      current = due;
      setLine(due);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const node = box.current;
    if (!line || !node) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { text } = line;
    const placement = PLACEMENTS[line.id] ?? {};

    // The whole line is laid out from the start with the unsaid part
    // invisible, so the bubble has its final size and no word ever jumps to
    // the next row as it is typed.
    let shown = still ? text.length : 0;
    const write = () => {
      if (said.current) said.current.textContent = text.slice(0, shown);
      if (unsaid.current) unsaid.current.textContent = text.slice(shown);
    };
    write();

    let side: Side | null = null;
    let lastHx = 0;
    let start = -1;
    let scale = 1;
    let raf = 0;
    if (!still) nod();

    /** Against the edge he is beyond, at the free height nearest `y`. */
    const placeAtEdge = (edge: "left" | "right") => {
      const { innerWidth: vw, innerHeight: vh } = window;
      const w = node.offsetWidth;
      const h = node.offsetHeight;
      const x = edge === "right" ? vw - EDGE_GAP - w : EDGE_GAP;
      const top = x + w > vw - SKIP_W ? SKIP_H : MARGIN;
      const bottom = Math.max(vh - MARGIN - h, top);
      const wanted = clamp((placement.y ?? 0.3) * vh - h / 2, top, bottom);
      let y = wanted;
      if (placement.clear) {
        let best = Infinity;
        for (let i = 0; i <= 40; i++) {
          const candidate = top + ((bottom - top) * i) / 40;
          const score =
            overlap(x, candidate, w, h, placement.clear) * 100 +
            Math.abs(candidate - wanted);
          if (score < best) {
            best = score;
            y = candidate;
          }
        }
      }
      draw(
        x,
        y,
        w,
        h,
        edge === "right" ? "left" : "right",
        edge === "right" ? vw - 5 - x : 5 - x,
        h * 0.62,
      );
      return true;
    };

    const draw = (
      x: number,
      y: number,
      w: number,
      h: number,
      drawSide: Side,
      tipX: number,
      tipY: number,
    ) => {
      node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`;
      node.style.transformOrigin = `${tipX.toFixed(0)}px ${tipY.toFixed(0)}px`;
      path.current?.setAttribute("d", outline(w, h, drawSide, tipX, tipY));
      const { bubble } = experienceState;
      bubble.left = x;
      bubble.top = y;
      bubble.right = x + w;
      bubble.bottom = y + h;
    };

    const place = () => {
      if (placement.edge) return placeAtEdge(placement.edge);
      const { innerWidth: vw, innerHeight: vh } = window;
      const head = experienceState.headAnchor;
      if (placement.narrowEdge && !head.onScreen)
        return placeAtEdge(placement.narrowEdge);
      const w = node.offsetWidth;
      const h = node.offsetHeight;
      const hx = head.x * vw;
      const hy = head.y * vh;
      const keepOut = head.radius * vh + GAP;
      const fits = {
        right: hx + keepOut - GAP + GAP_MIN + w <= vw - MARGIN,
        left: hx - keepOut + GAP - GAP_MIN - w >= MARGIN,
        above: true,
      };
      // Without smooth scrolling the page jumps, and the first frame still has
      // the head where the last shot left it. A leap means choose again.
      if (Math.abs(hx - lastHx) > vw * 0.05) side = null;
      lastHx = hx;
      // Keep the side it has while that still fits: the head sways, and a
      // bubble that re-decided every frame would jump across his face.
      if (!side || !fits[side]) {
        const roomier = hx < vw / 2 ? "right" : "left";
        const other = roomier === "right" ? "left" : "right";
        if (placement.side) side = fits[placement.side] ? placement.side : "above";
        else side = fits[roomier] ? roomier : fits[other] ? other : "above";
      }
      const mx = head.mouthX * vw;
      const my = head.mouthY * vh;
      const x =
        side === "right"
          ? Math.min(hx + keepOut, vw - MARGIN - w)
          : side === "left"
            ? Math.max(hx - keepOut - w, MARGIN)
            : clamp(mx - w / 2, MARGIN, vw - MARGIN - w);
      const y =
        side === "above"
          ? Math.max(
              hy - keepOut - h,
              x + w > vw - SKIP_W ? SKIP_H : MARGIN,
            )
          : clamp(my - h * 0.5, MARGIN, vh - MARGIN - h);

      // The tip stops at the edge of the beard, pointing at it. From above it
      // would have to cross the face to get there, so it stops at the hair.
      const reach = head.radius * vh * (side === "above" ? 1.02 : 0.3);
      const fromX = side === "above" ? hx : mx;
      const fromY = side === "above" ? hy : my;
      const dx = (side === "right" ? x : side === "left" ? x + w : x + w / 2) - fromX;
      const dy = (side === "above" ? y + h : clamp(my, y, y + h)) - fromY;
      const length = Math.hypot(dx, dy) || 1;
      const tipX = fromX + (dx / length) * reach - x;
      const tipY = fromY + (dy / length) * reach - y;

      draw(x, y, w, h, side, tipX, tipY);
      return head.onScreen;
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (start < 0) start = now;
      const elapsed = now - start;
      if (!still) {
        // A pop out of the tail's tip, slightly past full size and back.
        const t = Math.min(elapsed / POP_MS, 1);
        scale = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
      }
      const shows = place();
      node.style.opacity = shows ? "1" : "0";
      experienceState.bubble.shown = shows;
      if (still) return;

      const due = Math.min(
        Math.floor(((elapsed - POP_MS * 0.6) / 1000) * CHARS_PER_S),
        text.length,
      );
      if (due <= shown) return;
      // No murmur for characters that are not spoken.
      for (let i = shown; i < due; i++) {
        if (i % BLIP_EVERY === 0 && /\w/.test(text[i])) {
          playVoiceBlip();
          break;
        }
      }
      shown = due;
      write();
    };
    place();
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      experienceState.bubble.shown = false;
    };
  }, [line]);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      <p className="sr-only" role="status">
        {line ? `Aravind says: ${line.text}` : ""}
      </p>
      {line && (
        <div
          key={line.id}
          ref={box}
          aria-hidden="true"
          className="absolute top-0 left-0 w-max max-w-[min(21rem,calc(100vw-4.5rem))] px-6 py-4"
          style={{ opacity: 0, transition: `opacity ${FADE_MS}ms ease-out` }}
        >
          <svg className="absolute inset-0 h-full w-full overflow-visible">
            <path
              ref={path}
              className="fill-bubble stroke-bubble-ink"
              strokeWidth={4}
              strokeLinejoin="round"
            />
          </svg>
          <p className="relative font-comic text-[22px] leading-[1.25] text-bubble-ink md:text-[26px]">
            <span ref={said} />
            <span ref={unsaid} className="opacity-0" />
          </p>
        </div>
      )}
    </div>
  );
}

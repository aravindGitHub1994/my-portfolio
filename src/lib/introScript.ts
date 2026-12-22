// What the figure says (ADR-016 §1, plan-0013). Content, not code: the lines
// were settled with the owner on 2026-12-22 and are not reworded without
// asking. Every claim in them must be supported by `resume.ts`.

import type { StopId } from "./chapters";

export interface IntroLine {
  id: number;
  text: string;
  /** The stop the line belongs to. Lines without one play on a clock: 1 and 2
   *  before the power press, 11 in the ending. Line 3 is the monitor's, where
   *  the boot plays, so scrolling back there brings it back too. */
  stop?: StopId;
}

export const INTRO_LINES: IntroLine[] = [
  { id: 1, text: "Oh. Hey. Didn't hear you come in." },
  { id: 2, text: "This machine's been off since 1998. Press power?" },
  {
    id: 3,
    stop: "monitor",
    text: "Turning it off and on again? I did that professionally for four years.",
  },
  {
    id: 4,
    stop: "reveal-1",
    text: "Hi, I'm Aravind. Data Manager, Bengaluru.",
  },
  {
    id: 5,
    stop: "reveal-2",
    text: "When the marketing numbers look wrong, I'm the one who finds out why.",
  },
  {
    id: 6,
    stop: "reveal-3",
    text: "Five-plus years of GA4 and Tag Manager. I plan the tags, build them, keep them honest.",
  },
  {
    id: 7,
    stop: "keyboard",
    text: "I also build things with AI. It does the typing, I do the worrying.",
  },
  {
    id: 8,
    stop: "mug",
    text: "If I do something twice by hand, the third time it's a script.",
  },
  {
    id: 9,
    stop: "cat",
    text: "I lead a team of analysts. The cats lead me.",
  },
  {
    id: 10,
    stop: "shoulder",
    text: "Enough talking. The work's in here.",
  },
  {
    id: 11,
    text: "Right. Logging off. You know where to find me.",
  },
];

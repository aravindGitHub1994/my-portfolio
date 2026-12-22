// Approach-act stat figures (ADR-006 §3, slice 3.3). Every number names its
// source below: a resume.ts bullet (quoted, so drift is caught in review), an
// array length, or a figure the owner supplied directly.
//
// ORDER IS LOAD-BEARING: `bootScript.ts` reads this list by position.

import { PROJECTS } from "./projects";
import { CAPABILITY_LIST } from "./capabilities";

export interface StatFigure {
  /** Final integer the count-up resolves to. */
  value: number;
  /** Rendered directly after the number (e.g. "+"). */
  suffix?: string;
  label: string;
}

export const APPROACH_STATS: StatFigure[] = [
  {
    // projects.ts PROJECTS["tagging"] outcome: "600+ client accounts audited,
    // tagged, or troubleshot since March 2021".
    value: 600,
    suffix: "+",
    label: "client accounts audited, tagged, or troubleshot",
  },
  {
    // resume.ts EXPERIENCE[Stagwell Media]: "…one consolidated daily
    // governance report across 44 Google Merchant Center accounts".
    value: 44,
    label: "Merchant Center accounts, one daily report",
  },
  {
    // Supplied by the owner (2026-12-22): a career total. Not to be confused
    // with the 19 websites in EXPERIENCE[Flatworld], which is one job.
    value: 200,
    suffix: "+",
    label: "websites tagged across my career",
  },
  {
    // resume.ts EXPERIENCE[Regalix]: "supported 200+ consultants with
    // advanced JavaScript and GTM solutions".
    value: 200,
    suffix: "+",
    label: "consultants supported as SME",
  },
  {
    value: PROJECTS.length,
    label: "projects documented end-to-end",
  },
  {
    value: CAPABILITY_LIST.length,
    label: "capability areas demonstrated",
  },
];

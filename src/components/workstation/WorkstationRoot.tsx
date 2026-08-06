"use client";

import dynamic from "next/dynamic";
import { BootLoader } from "./BootLoader";

// ssr:false keeps tier detection and three.js entirely client-side AND out
// of the initial bundle — the chunk only loads in the browser, and the
// prerender ships only the floor. Next 16 allows ssr:false only inside a
// client component, hence this thin wrapper.
const WorkstationExperience = dynamic(
  () => import("./WorkstationExperience"),
  { ssr: false },
);

/** Entry point for the Workstation experience (plan-0009 §0.2). */
export function WorkstationRoot() {
  return (
    <>
      {/* ADR-015: deliberately OUTSIDE the ssr:false import. The flash it
          covers happens in the window before that chunk exists, so the
          panel has to be in the prerendered HTML — a `loading:` fallback on
          the dynamic import would arrive exactly too late to help. */}
      <BootLoader />
      <WorkstationExperience />
    </>
  );
}

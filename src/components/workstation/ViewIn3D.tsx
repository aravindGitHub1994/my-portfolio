"use client";

import { Button } from "@/components/Button";
import { enter3D } from "@/lib/gpuTier";

/**
 * The static floor's way back to the scene (ADR-017 §1). Rendered by the tier
 * router and never in the prerendered HTML, so nobody without scripts or
 * without WebGL is offered something that cannot work.
 */
export function ViewIn3D() {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={enter3D}
      className="absolute top-4 right-4 z-40"
    >
      View in 3D
    </Button>
  );
}

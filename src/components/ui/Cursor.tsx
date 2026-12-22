"use client";

import { useEffect, useRef } from "react";

/**
 * The small label beside the pointer that surfaces a target's
 * `data-cursor-label` (ADR-009 §4 — "Reveal" over project previews). The
 * pointer itself is a native CSS cursor (ADR-017 §3, `cursors.css`), so the
 * label is placed directly on every move; easing it would leave it trailing.
 */
export function Cursor() {
  const label = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = label.current;
    if (!el || !window.matchMedia("(pointer: fine)").matches) return;

    const onMove = (e: PointerEvent) => {
      el.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    };
    const onOver = (e: PointerEvent) => {
      const text = (e.target as Element | null)
        ?.closest("[data-cursor-label]")
        ?.getAttribute("data-cursor-label");
      // The old text stays while it fades, instead of collapsing mid-fade.
      if (text) el.textContent = text;
      el.style.opacity = text ? "1" : "0";
    };
    const onLeave = () => {
      el.style.opacity = "0";
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerover", onOver, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerover", onOver);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[90]">
      {/* Below-right of the pointer, clear of the hand. */}
      <div
        ref={label}
        className="absolute top-6 left-8 font-mono text-[10px] tracking-[0.18em] whitespace-nowrap text-accent-bright uppercase opacity-0 transition-opacity duration-300"
      />
    </div>
  );
}

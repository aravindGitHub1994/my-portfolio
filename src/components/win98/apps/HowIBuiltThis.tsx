"use client";

// how_i_built_this.doc (plan-0012 slice 10, item 14) — the build essay
// inside the CRT, WordPad-shaped like `resume.doc` next door.
//
// Reads `src/lib/howIBuiltThis.ts`, which is also what the `/how-i-built/`
// route renders: one module, two surfaces, so the essay cannot say two
// different things. The "Open in browser..." control is the counterpart of
// WordPad's Download — a plain `<a>`, static-export safe, and the way out
// to a page that is easier to read at length than a 640 × 480 window.

import { HOW_I_BUILT } from "@/lib/howIBuiltThis";
import { HOW_I_BUILT_LINK, SITE } from "@/lib/nav";

export function HowIBuiltThis() {
  return (
    <div className="-m-2 flex h-[calc(100%+16px)] flex-col">
      {/* Menu + toolbar pastiche, matching WordPad's. */}
      <div className="shrink-0 px-1 pt-0.5">
        <div
          className="flex gap-3 px-1 py-0.5 font-w98 text-[8px] text-w98-ink"
          aria-hidden="true"
        >
          <span>File</span>
          <span>Edit</span>
          <span>View</span>
          <span>Format</span>
          <span>Help</span>
        </div>
        <div className="flex items-center gap-1 py-0.5">
          <span
            className="w98-sunken bg-w98-field px-1 py-0.5 font-w98 text-[8px] text-w98-ink"
            aria-hidden="true"
          >
            Times New Human · 12
          </span>
          <a
            href={HOW_I_BUILT_LINK.href}
            className="w98-btn ml-auto h-[18px] px-2 font-w98 text-[8px] leading-[18px] text-w98-ink no-underline"
          >
            Open in browser...
          </a>
        </div>
      </div>

      {/* The document */}
      <div className="w98-field min-h-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-[520px] p-3 text-w98-ink">
          <header className="text-center">
            <h2 className="font-w98 text-[11px] font-bold">
              {HOW_I_BUILT.title}
            </h2>
            <p className="mt-0.5 font-w98-mono text-[11px] italic">
              {HOW_I_BUILT.standfirst}
            </p>
            <p className="mt-0.5 font-w98-mono text-[11px]">{SITE.name}</p>
          </header>

          {HOW_I_BUILT.sections.map((section) => (
            <section key={section.id} className="mt-4">
              <h3 className="mt-4 mb-1 border-b border-w98-chrome-dark pb-0.5 font-w98 text-[9px] font-bold uppercase">
                {section.heading}
              </h3>
              {section.paragraphs.map((paragraph) => (
                <p
                  key={paragraph}
                  className="mt-1.5 font-w98-mono text-[11px] leading-[1.35]"
                >
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

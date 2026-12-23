import type { Metadata } from "next";
import Link from "next/link";
import { HOW_I_BUILT } from "@/lib/howIBuiltThis";
import { SOUND_CREDITS } from "@/lib/sounds";
import { SITE } from "@/lib/nav";

/**
 * The build essay at a real route (plan-0012 slice 10, ADR-012 §9).
 *
 * **Not an in-page anchor**, deliberately: the sign-off card links here,
 * and while the experience is mounted `globals.css` hides the static floor
 * outright — an anchor into it would scroll to something that is
 * `display:none`. A route works from every surface, is shareable, and is
 * the version a crawler indexes.
 *
 * Plain server component with no client JS: static export renders it to
 * `out/how-i-built/index.html`, which is readable with JavaScript disabled.
 * The content is `src/lib/howIBuiltThis.ts` — the same module the in-CRT
 * app reads, so the two can never drift.
 */
export const metadata: Metadata = {
  title: HOW_I_BUILT.title,
  description: HOW_I_BUILT.standfirst,
  alternates: { canonical: "/how-i-built/" },
  openGraph: {
    type: "article",
    title: `${HOW_I_BUILT.title} · ${SITE.name}`,
    description: HOW_I_BUILT.standfirst,
    url: "/how-i-built/",
    // This block replaces the root one whole, share picture included, so the
    // picture (src/app/opengraph-image.jpg) has to be named again here.
    images: [{ url: "/opengraph-image.jpg", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${HOW_I_BUILT.title} · ${SITE.name}`,
    description: HOW_I_BUILT.standfirst,
    images: ["/opengraph-image.jpg"],
  },
};

export default function HowIBuiltPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-24 sm:py-32">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-ink-subtle">
        {SITE.name}
      </p>
      <h1 className="mt-6 text-4xl text-ink sm:text-5xl">
        {HOW_I_BUILT.title}
      </h1>
      <p className="mt-6 text-lg text-ink-muted">{HOW_I_BUILT.standfirst}</p>

      <div className="mt-16 space-y-14">
        {HOW_I_BUILT.sections.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-24">
            <h2 className="text-xl text-ink sm:text-2xl">{section.heading}</h2>
            <div className="mt-4 space-y-4">
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} className="text-ink-muted">
                  {paragraph}
                </p>
              ))}
            </div>
          </section>
        ))}
      </div>

      <section id="sound-credits" className="mt-20 scroll-mt-24">
        <h2 className="text-xl text-ink sm:text-2xl">Sound credits</h2>
        <p className="mt-4 text-sm text-ink-muted">
          Trimmed and levelled from the originals. Every other sound is
          generated in code.
        </p>
        <ul className="mt-4 space-y-2 text-sm text-ink-muted">
          {SOUND_CREDITS.map((credit) => (
            <li key={credit.href}>
              {credit.used}:{" "}
              <a
                href={credit.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-ink underline underline-offset-4 hover:text-accent-bright"
              >
                {credit.title}
              </a>{" "}
              by {credit.by},{" "}
              <a
                href={credit.licenceHref}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4 hover:text-accent-bright"
              >
                {credit.licence}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-20 border-t border-line pt-8 text-sm text-ink-subtle">
        <Link
          href="/"
          className="text-ink-muted transition-colors hover:text-accent-bright"
        >
          ← Back to the workstation
        </Link>
      </p>
    </main>
  );
}

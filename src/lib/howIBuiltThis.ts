// The "how I built this" essay (plan-0012 slice 10, item 14).
//
// **DRAFT COPY — agent-written, awaiting the owner.** Same status
// `aboutMe.ts` carried before gate 9.2: the site is first person and the
// voice is the owner's, so every sentence below is a proposal, not a fact
// about how he talks. Rewrite freely; the structure is the part worth
// keeping.
//
// Structured sections rather than one blob, for the reason the plan gives:
// 800–1200 words in a `<pre>` inside a 640 × 480 window is unreadable.
// `WordPad.tsx` is the precedent for rendering typed sections richly, and
// the same module feeds the DOM route at `/how-i-built/`.
//
// **Confidentiality (CLAUDE.md):** no client name and no client spend figure
// appears here, and none may be added. Parties by role only. Checked at
// slice 10's acceptance criteria, and worth re-checking after any edit.
//
// Every technical claim below is true of this repo as it stands. If a
// sentence stops being true, the sentence is the bug — not the code.

export interface EssaySection {
  /** Anchor id on the DOM route, and the section list's key. */
  id: string;
  heading: string;
  paragraphs: string[];
}

export const HOW_I_BUILT = {
  title: "How I built this",
  standfirst:
    "A static website pretending to be a Windows 98 machine, and the working method that produced it.",
  sections: [
    {
      id: "the-machine",
      heading: "1. The machine",
      paragraphs: [
        "The computer in this scene is the one I learned on. A beige tower, a monitor that took a second to wake up, and a fan you could hear from the next room. I didn't have a plan for it then. I had a lot of time and nobody looking over my shoulder, which at that age is the same thing as a plan.",
        "So when I rebuilt this portfolio I didn't want a page about that machine. I wanted the portfolio to live inside it. You arrive at the tower's power button, you press it, and everything I have to show you is on the screen it boots into — the projects, the résumé, photographs, and a game of Minesweeper that actually plays.",
        "Dusk, not night. Night reads as a mood. Dusk reads as a specific evening, which is closer to what a memory is.",
      ],
    },
    {
      id: "how-it-is-made",
      heading: "2. How it's actually made",
      paragraphs: [
        "There's no server. The whole site is a static export — HTML and JavaScript on a CDN, no backend, no database, nothing running anywhere. Underneath the 3D there's a plain document carrying the same content, and that document is what a search engine, a screen reader, or a browser with the scene switched off will get.",
        "The room is built by code while you wait. No Blender — it isn't installed and I didn't want it in the loop. Every shape is a primitive, a lathe, or a curve extruded in TypeScript, and every surface is drawn into a canvas at startup: wood grain, plaster, aged plastic, the print on the mug, the poster on the wall. The only photographs anywhere in the scene are the ones actually in frames, and those are the same files the gallery already ships.",
        "The load-bearing idea is smaller than it looks: one store, two renderers. A single module knows the state of the fake operating system — which windows are open, what has focus, how far the boot has got — and it has no idea it's inside a 3D scene. When the camera is far away, that state is painted into a 2D canvas and uploaded as a texture onto the curved glass of the monitor. When you scroll close enough to read it, the monitor cross-fades to real DOM, aligned to where the glass is, so the text is crisp and tab order and screen readers work on real elements instead of a picture of them. The swap is a change of view, not a handoff of state — which is the only reason it can't get out of sync.",
        "Scrolling doesn't scroll. It scrubs a camera along a six-chapter path around one object, the monitor, and the camera's position is a pure function of how far down the page you are — so scrubbing backwards has nothing to undo. Once you're docked at the screen, scrolling suspends, because at that point you're using a computer rather than watching a film.",
        "If your machine can't hold the frame rate, the scene quietly drops decoration you weren't looking at, and only asks permission before doing anything you'd notice.",
      ],
    },
    {
      id: "the-method",
      heading: "3. The method",
      paragraphs: [
        "I write the spec. Agents write the code. I review everything.",
        "That's the actual arrangement, and it's more boring than it sounds. Every decision of consequence here is written down before it exists — as a record of what was decided, which alternatives lost, and why; then as a plan cut into slices, each with acceptance criteria I can check. Agents implement one slice at a time against those criteria. I look at what comes back.",
        "The criteria are the whole trick. \"Make the plant look nice\" isn't checkable and produces an argument. \"The plant doesn't intersect the CD stack, stays clear of the mouse and of the path the mug travels, and is visible in chapter three\" is checkable — and most of it is checkable without opening a browser, because the builders are pure functions. You can run them in Node, assemble the room in memory, and measure it. An early version of the reach for that mug dragged nine millimetres through the desk on its way. Nobody saw that. A script did.",
        "What I keep for myself is the part that isn't a measurement: whether it reads, whether it's honest, and whether it's worth doing at all.",
      ],
    },
    {
      id: "recycle-bin",
      heading: "4. What's in the Recycle Bin",
      paragraphs: [
        "Three files, and they're real. You can open the bin on the desktop.",
        "Before this there was a version built around a refracting glass lens — a prism you scrolled through, with the work dispersing behind it. It photographed beautifully. It failed at the only thing that mattered: you couldn't read it. I spent a long run of work on legibility, and each fix made the glass a little less like glass, until I had something that was still hard to read and no longer beautiful. Binning it was the right call, arrived at later than it should have been.",
        "The other two are shorter stories — a rotating glass cube of project cards, and a \"noise to signal\" concept that never got past a draft. I keep them in the bin rather than deleting them because a portfolio that only shows the things that worked is a portfolio about someone else.",
      ],
    },
    {
      id: "what-ai-was-good-at",
      heading: "5. What the agents were good at, and what they weren't",
      paragraphs: [
        "Good at: volume, precision, and never getting bored. A test harness that would have cost me an afternoon gets written in ten minutes, and it finds things eyes don't — an allocation happening on every frame, a hand sagging through the keycaps, a material leaking on every reload because a hand-maintained list of things to free was missing one line.",
        "Not good at: noticing that something is wrong in a way nothing measures. Partway through, I recomposed one camera shot onto the opposite wall. Every document describing that shot stayed exactly as convincing as it had been the day before, and three separate pieces of work after it put something against a wall the camera no longer looks at. Each time, the catch was projecting the geometry through the real camera and reading the numbers — not re-reading the prose.",
        "And one that stays mine. There's a framed photograph of me on the wall in there. The version of it the image pipeline generates is cropped to a fixed shape for the gallery grid, and on that particular photograph the crop lands below my neck. Every automated check passed. It was a headless torso in a picture frame, and the only way anyone was ever going to find that was to look at it.",
        "That's roughly the division of labour. The agents make it correct. I decide whether it's right.",
      ],
    },
  ] satisfies EssaySection[],
} as const;

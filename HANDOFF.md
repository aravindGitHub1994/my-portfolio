# HANDOFF — `entry-room-and-record` open, nothing built yet (2026-08-06, session 28)

## Start here next session

Branch **`entry-room-and-record`** is cut from `main` at `e51db04`. Two docs are
written and staged, uncommitted; **no code has changed.**

- **[ADR-015](docs/decisions/ADR-015-photographs-on-the-wall-and-the-loading-screen.md)** —
  real photographs on the wall (ends ADR-012 §3's zero-raster claim) and a loading
  screen in the prerendered HTML (replaces the static-floor flash).
- **[plan-0012](docs/plans/implementation-plan-0012.md)** — eleven slices (0–10)
  covering the owner's fourteen improvements. Read its slice table first.

**Begin with slice 0** (doc corrections + move the three untracked reference images
out of `public/` into gitignored `assets-src/workstation/`). After that, slices 1–6
(entry + character), 7–9 (room) and 10 (content) touch disjoint files and can run in
any order.

**Four owner decisions are still open** and block their slices: the tagline (slice 4,
7 options), the witty power-button line (slice 3, 5 options), which three photographs
hang on the wall (slice 9), and the typography taste call (slice 2).

**Item 11 needed no animation work.** `TowerPower.tsx:82` already keeps both LEDs lit
through `shutdown`, and `typing.ts` never reads the boot phase, so typing and clacks
already continue. The room merely goes dark because the CRT was its light — slice 6
lifts the lamp and ambient instead.

---

## Where `main` stands

**This file is a pointer, not a narrative.** Git history holds the story (`git log`,
and `git show 3aaf42b:HANDOFF.md` for the last full version); what isn't written down
elsewhere lives in `docs/qa/headless-qa-notes.md`. **Older documents cite sections of
this file that no longer exist** — that records what was true when written. Don't
restore an old version to satisfy a citation.

`main` carries **ADR-012 + ADR-013 + ADR-014** (`opening-and-fit`, merged `--no-ff`
2026-07-31). All gates PASSED — 1.3, 2.4, 3.3, 4.3, 6.2, 10.1, and 11.1 on everything
reachable without a tablet; records in `docs/qa/`. Plan-0011 is complete and
**supersedes gate 10.1's worklist**.

Two consequences worth knowing before you retune anything: gate 3.3 §4 answered "leave
it" four times out of five, and gates 2.4/4.3/6.2 settled the opening's numbers. Those
are **chosen values, not placeholders** — `WAG_RATE = 1.2`, `PAN_HOLD_MS`,
`PAN_DURATION_S`. And **chapter 0's camera geometry is forced, not chosen**: the shot
is behind-*right* because the figure occludes its own tower, the arc key exists because
the straight run clips the figure, and the rest is on the figure's left because of
glass obliquity. Plan-0011's measurements for all of the above are carried in
`docs/qa/11.1-opening-and-fit-checklist.md` §0 in full; don't re-derive them here.

## What shipped to `main` UNVERIFIED — read this before touching viewport code

**Gate 11.1 §1 was not run.** The owner passed everything reachable on their desktop
and merged with the tablet section outstanding; that is their call, recorded in the
checklist's verdict box. What it means concretely:

- **ADR-014 §3 and §4 — the entire viewport-adaptation half of this branch — shipped
  proved by arithmetic and have never been seen on a tablet.** §0 of the checklist
  says exactly what the arithmetic covers. `headless-qa-notes.md`'s standing lesson
  says why that is not the same thing: *a viewport matrix is only as wide as its
  widest entry*, and this branch exists because of that lesson.
- `FOV_MAX_DEG = 75` in `viewport.ts` is the one number in P1 that is taste rather
  than arithmetic, and it is **unconfirmed by eyes**.
- **iOS Safari's dynamic viewport is still unhandled**: `750vh` against an
  `innerHeight` trigger, and nothing in the repo uses `dvh`/`svh` or `visualViewport`.
- Three touch behaviours are unchecked: the coarse-pointer copy, tapping the backdrop
  to skip, and the skip taking the title card without an orphaned fade.

**If any of these bites, it is a new slice off `main` — not a regression of something
that passed.** Nothing here is known-broken; it is known-unwitnessed, which is a
different and more honest claim.

The other thing plan-0011 flagged and did not close: **the title card's role line dips
under WCAG AA on 5 % of its pixels** (4.06:1 worst, all above AA-large's 3:1), where
its first characters cross the corner lamp's bloom — checklist §0.6. Measured, not
retuned; the levers are the lamp's brightness and the card's position, both owner
calls, and the card is `aria-hidden` decoration duplicating the DOM floor.

## Standing rules, in precedence order

1. Root `CLAUDE.md` / `AGENTS.md` — the architecture contracts (one store two
   renderers, choreography owns scroll, the arm rig's four pivots, props are driven
   never re-parented, the shed ladder, zero Microsoft IP, confidentiality).
2. **A gate record outranks an ADR on what actually ships.**
   `docs/qa/6.2-picture-review.md` is the authority on the picture set — it cut 29
   photographs to 23, and ADR-013's "all 29 ship" is dead. Do not restore them on the
   ADR's authority.
3. `docs/decisions/ADR-015-…md`, then `ADR-014-…md`, then `ADR-013-…md`. **ADR-015
   amends ADR-012 §3 and §9** — the 3D scene is no longer zero-raster; the framed
   photographs sample Gallery thumbnails. ADR-013's amendments so far:
   **§2a, §3a, §7a, §10a** (plus **§9a**, a record of what shipped). Don't
   re-litigate the rest. **ADR-013 §7a has one factual error**, found by simulating
   `main`'s own module: it says two garnish rungs walk before the 30 s deadline at 10
   and 27 fps; it is one. Recorded in `fidelity.ts`, not silently corrected.
4. `docs/plans/implementation-plan-0012.md`, then `-0011.md`, then `-0010.md`. The AFK
   gate is always lint + build green.

## Working here

- `docs/qa/headless-qa-notes.md` — how to verify this scene without eyes. **Read it
  before writing a probe.** The `jiti` recipe is the cheapest way in, and the P2.1
  entry ("project a candidate camera pose through the real room, with an occlusion
  test") is the tool this whole branch was built on. Its three traps each produced a
  wrong answer first. **Its viewport matrix is now thirteen entries and closed** —
  the phone-portrait-only hole that produced the iPad defect is fixed at the source.
- **Comparing against `main` with jiti:** drop `git show main:<path>` beside the live
  file so its relative imports resolve, then delete it. **Compare sampled to sampled,
  never sampled to a literal** — at `p` exactly on a key, `lerpVectors(a, b, 1)` is
  `a + (b − a)`, which is not bit-exactly `b`, so a literal comparison reports ~1e-16
  of motion on keys that provably did not move.
- Standing lesson, and this branch exists because of it: **a viewport matrix is only
  as wide as its widest entry.**
- **`w98-intro-seen` is write-only now** (ADR-014 §6). Every checklist in `docs/qa/`
  opens by clearing it; that step is a no-op, not a mistake.
- Agent memory worth having loaded: `noise-signal-redesign-state.md`,
  `owner-motif-privacy.md`, `client-name-leak-accepted.md`, `windows-shell-gotchas.md`.
- Committer identity resolves to the owner's work email. Raised twice, **left
  deliberately** — don't raise it a third time.

# Portfolio (Claude guide)

Static-export **Next.js 16** portfolio. Start with `README.md` for the overview;
full agent rules and conventions live in `@AGENTS.md` (imported below). Quick facts:
`npm run dev` runs on **port 3004**, `npm run build` produces a static export in
`out/`, and site content is edited in `src/lib/*.ts` — not in JSX.

The experience is **The Workstation**
([ADR-012](docs/decisions/ADR-012-win98-workstation-cinematic-redesign.md)):
a cinematic, procedurally-built three.js scene of the owner's first
computer — a Windows 98 machine at dusk — with the portfolio living *inside*
it. Scroll scrubs a six-chapter camera journey (POWER ON · THE REVEAL · THE
DETAILS · OVER THE SHOULDER · THE DOCK · SIGN-OFF; ADR-016 §2) around one constant
object, the CRT. Words like *stop*, *line* and *ending* are defined in `CONTEXT.md`.
It **supersedes ADR-005…ADR-011 as the experience layer** — the Lens
(`src/components/lens/`, prism, refraction pass, kinetic text) is retired
wholesale; git history is its archive.

Two renderers, one store — the load-bearing idea (ADR-012 §4):

- `src/lib/win98State.ts` is the single Win98 store (boot phase, icons,
  z-ordered windows, focus). Pure — no DOM or three.js imports.
- **Cinematic mode:** `src/components/win98/painter.ts` paints that store into a
  2D canvas, uploaded as a `CanvasTexture` onto the CRT glass by
  `workstation/crt/CrtScreen.tsx` (barrel curvature, scanlines, phosphor mask).
  Event-driven only — **never** repaint per frame.
- **Docked mode:** at chapter 4 the CRT cross-fades to pixel-aligned live React
  DOM (`win98/shell/`), so text is crisp and focus/tab/screen-reader semantics
  are real. **Scroll suspends while docked**; `docked` is released on undock
  intent, never by a timer.

Because both renderers read one store, the dock swap is a *view* change, not a
state handoff — keep it that way. The shell renders in a **640×480 virtual
space** (`DESKTOP_W/H`); `Window.tsx` divides client px by a `scale` prop.

Other standing contracts:

- **The figure speaks (ADR-016):**
  a **stop** is a composed frame where the page may rest, separate from a chapter;
  `chapters.ts` owns `STOPS` and derives `REST_POINTS` from it. The page always
  settles on a stop. Bubbles are DOM placed from a projected head point, their
  lines live in `src/lib/introScript.ts` and are the owner's settled words, and
  `idle.ts` stays the **only** writer of head rotation.
- **The ending is not a chapter (ADR-016 §5):** Shut Down plays a timed, pure
  state machine (`src/lib/ending.ts`), never scrubbed. It releases the dock by
  the visitor's action, any click or key goes to the contact card, and only the
  ending may move the figure's root.
- **Brightness (gate 2.3):** luminance cap 0.7 in `CrtScreen` + `CAST_MAX 2.6`
  in `Lighting` — preserve in every screen change.
- **The arm rig (ADR-013 §1):** the figure's arms are two-bone rotational chains
  — `shoulderPivot{R,L}` → upper arm → `elbowPivot{R,L}` → forearm →
  `wristPivot{R,L}` → hand (ADR-019 §3) — and `character/armPose.ts` moves them by
  **rotating those six pivots only**. Never
  rebuild geometry, never write world positions, never translate a pivot. Pose
  quaternions are solved **once at driver creation**; nothing in the frame path
  solves anything. `armPointLocal` in `buildBody.ts` is the single source of truth
  for where the palm and fingertips are.
- **Props are driven, never re-parented (ADR-013 §6):** `scene/propHandles.ts` is
  a noticeboard — **the room publishes, the character consumes**, one-way, and
  `RoomScene` must never import from `character/`. A carried prop stays a child of
  the room for its whole life, so no unmount order can dispose it twice or never.
- **Fidelity:** high by default. A runtime FPS watchdog **asks before**
  downgrading (`src/lib/gpuTier.ts`, `?tier=high|low|static`; ADR-010 §2 survives
  as a process rule). Under sustained slow frames `workstation/fidelity.ts` walks
  a one-way shed ladder — **six rungs**: four silent garnish rungs, then the DRS
  floor, then an offer of the static floor. **No sound is a rung, nor is the
  steam** (ADR-017 §5a): losing them buys no frames. ADR-014 §5 deleted the
  `dust` rung along with its subject,
  and the corner lamp that replaced the motes is **not** a rung. **DRS chases
  60 fps; the ladder defends the 30 fps floor** — two knobs, two targets, so
  they cannot oscillate against each other.
- **Pieces that never move apart are joined** at build time by
  `scene/mergeFixed.ts`: a new part that moves, or gets its texture later, must be
  named in its `MOVES`, or its motion will not show.
- **Lazy apps (ADR-012 §8):** `win98/apps/lazyApps.ts` maps appIds → a dynamic
  import of a `registerNN.ts` chunk that calls `registerApp` at top level.
- **The Gallery's raster assets (ADR-013 §9/§9a):** `public/pictures/` holds the
  **23** photographs (46 files, 3.39 MB) that gate 6.2 cleared — the first and only
  app that ships raster assets. Regenerate with `npm run pictures`, which reads an
  **explicit allow-list** in `scripts/build-pictures.mjs` and never globs a
  directory; that allow-list is the mechanism keeping the tattoo *reference*
  close-ups and the AI concept sheets in gitignored `assets-src/`. `src/lib/
  pictures.ts` owns ids/groups/captions and is answerable to
  `docs/qa/6.2-picture-review.md`, never to the ADR; dimensions come from
  `scripts/pictures-manifest.tsv` and are never typed by hand. **The pipeline does
  not redact number plates** — every plate shipping today was blacked out by hand
  in the source, and a new photograph needs the same hand. **`painter.ts` must
  never import `pictures.ts`** (it is in the initial bundle; the captions belong to
  the Gallery's chunk).
- **What the 3D scene may sample (ADR-015, amending ADR-012 §3):** the scene builds
  all its geometry and all its *surface* textures procedurally — seeded canvas bakes —
  but for the ADR-018 models below. **The only raster images it samples are the framed
  photographs on the wall**, which reuse images already shipped for the Gallery (two thumbnails and
  one viewer copy — ADR-015's slice-9 amendment says why). No new image
  file is added to `public/` for the scene, and nothing under `assets-src/` is ever
  read at runtime. Those textures are **not** made by `createRoomMaterials`, so
  `materials.ts`'s hand-maintained `dispose()` will not catch them — they need their
  own disposal path. The frames are **not** a fidelity rung.
- **The Blender models (ADR-018, ADR-019, ADR-020):** the figure and both cats wear skins from
  `public/models/*.bin`, our own format, made by `scripts/blender/` (`npm run cats`,
  `npm run figure`, with `BLENDER` pointing at a portable copy). The code-built bodies
  stay: they are the joints every driver moves, the low tier, and the fallback if a file
  fails. `scene/grownModel.ts` grows the figure and `builders/catSkin.ts` the cats;
  `figureModel.ts` and `catModel.ts` each stretch a skin over the code's joints.
  `npm run figure` also needs MPFB and MakeHuman's assets (see `scripts/build-figure.mjs`),
  and its joint numbers live in both the Python and the TypeScript and **must match**; a
  cat's are written in its file. The cats' base mesh may not be passed on: never commit it.
  Colour is on the vertices, tattoos are canvas paths
  (`character/tattooArt.ts`): no image files. The owner's photographs stay in
  `assets-src/`.
- **3D on every visit (ADR-017 §1):** an accepted static-floor offer lasts for that
  visit and is never stored. The floor's "View in 3D" button reloads into the scene;
  `?view=3d` is how it gets past reduced motion. `detectTier` and the inline script
  in `layout.tsx` mirror each other and change together.
- **Sound (ADR-017 §4):** the tunes, beep, error, window sounds, voice blips, hum
  and fan are synthesized in `src/lib/audio.ts`. Keys, clicks, power switch, drive,
  steps, door, lamp switch, cat and the metal track are recordings. Clips in `public/audio/` are
  built from an explicit list out of gitignored `assets-src/audio/`, each with a row
  in `LICENSES.md`; NonCommercial sources never ship. Nothing downloads before the
  power press. The record card's cover, `public/record/nine-lives.webp`, is a page
  element from `npm run cover`; the 3D scene never samples it.
- **Zero Microsoft IP (ADR-012 §10):** all icons original pixel art, no Microsoft
  sound recorded or imitated, fonts openly-licensed period faces. Never commit raw client screenshots — imagery under
  `public/screens/` must be dummy-data recreations.

**Confidentiality.** Client names and client financial figures must not appear
anywhere in this repo — not in code, docs, commit messages, or ADRs, *including*
prose describing this rule. Refer to parties by role ("a named client", "real spend
figures"). ADR-006 §7a's account of which files leaked is inaccurate and its
remediation is not being pursued; treat the rule above as authoritative and the §7a
narrative as unreliable.

@AGENTS.md

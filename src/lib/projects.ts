import type { CapabilityKey } from "@/lib/capabilities";
import { SITE } from "@/lib/nav";

/** Host for the one card whose URL pill is a real address, derived from
 *  `SITE.url` rather than typed — that value is env-driven per deploy
 *  (`NEXT_PUBLIC_SITE_URL`), so a hand-typed copy here would go stale the
 *  first time the site moves. Falls back with `SITE.url` itself. */
const SITE_HOST = (() => {
  try {
    return new URL(SITE.url).host;
  } catch {
    return SITE.url;
  }
})();

export interface Project {
  /** Also the diagram filename (public/diagrams/<slug>.svg). */
  slug: string;
  title: string;
  /** One-line hook. */
  tagline: string;
  capabilities: CapabilityKey[];
  problem: string;
  approach: string;
  outcome: string;
  /** Plain "built with" tech, shown as text — not a skill claim. */
  stack: string[];
  /**
   * "How I used AI agents" callout text. Optional: hand-craft projects have no
   * honest AI angle (ADR-005), and inventing one would be a lie — "Read the
   * build" omits the section rather than filling it (ADR-008 §4).
   */
  howAI?: string;
  /** Public path, e.g. "/diagrams/taxonomy.svg". */
  diagram: string;
  /**
   * Optional recreated product screenshot (ADR-006 §7) — public path under
   * /screens/. MUST be a fabricated, dummy-data recreation (fictional
   * clients/SKUs/figures), never a raw client capture (§7a). The Work act
   * renders its Beat-1 image pane only when this is present.
   */
  screenshot?: string;
  /**
   * Fictional domain shown in the Safari-frame URL pill (ADR-008 §1). Must
   * stay inside the recreation universe (ADR-006 §7) — never a real client
   * or employer domain. Only meaningful on cards with a screenshot.
   */
  domain?: string;
  /**
   * The screenshot is a GENUINE capture, not a dummy-data recreation.
   *
   * True for exactly one project and it must stay that way: this site,
   * which is the owner's own and has no client data in it to fabricate
   * around (plan-0012 slice 10). Everything else under `public/screens/`
   * is a fabricated recreation and the ban on raw client captures is
   * absolute — so the flag exists to keep `ProjectWindow` from labelling a
   * real capture "(recreation)", which would be a lie in the direction
   * nobody thinks to check.
   */
  screenshotIsReal?: true;
  status?: "in-progress";
}

export const PROJECTS: Project[] = [
  {
    // The core-craft card (ADR-008 §4) — manual measurement work, so no
    // `howAI`: inventing an AI angle would break the honesty rule (ADR-005).
    slug: "tagging",
    title: "Tagging & Measurement",
    tagline:
      "Five years of hands-on tag architecture — DevTools-driven audits, multi-platform tag plans, client- and server-side GTM built on DOM-level custom variables and triggers, and the post-launch governance that keeps client measurement trustworthy.",
    capabilities: ["measurement", "governance"],
    problem:
      "Client measurement rarely fails loudly — it drifts. Tags double-fire or never fire, dataLayers go stale after a redesign, conversions stop matching platform reports, and every new ad platform bolts on another snippet nobody owns. Media budgets get optimized against those numbers, so a broken tag quietly misdirects real spend.",
    approach:
      "Every engagement starts by auditing what actually fires on the site — tracing requests, the dataLayer, and page behaviour in Chrome DevTools until the failure is reproduced, not guessed. From there it's either repairing the existing tagging architecture in place or authoring a new multi-platform tag plan — GA4, Meta, Criteo, Google Ads, CM360, DV360, Kakao, StackAdapt, The Trade Desk, and more — implemented as a structured dataLayer with GTM on top. Where a site exposes no clean data hooks, custom GTM variables and triggers are hand-built in vanilla JS against the DOM itself to set tag parameters reliably; where first-party durability matters, a server-side GTM container carries the measurement past the browser's limits.",
    outcome:
      "600+ client accounts audited, tagged, or troubleshot since March 2021 — and kept healthy after launch, with governance and troubleshooting treated as part of the implementation rather than an afterthought.",
    stack: [
      "Google Tag Manager",
      "GA4",
      "JavaScript",
      "dataLayer",
      "Server-side GTM",
      "Chrome DevTools",
    ],
    diagram: "/diagrams/tagging.svg",
    screenshot: "/screens/tagging.png",
    // The container shown in the GTM recreation (fictional universe).
    domain: "www.veyra-electronics.com",
  },
  {
    slug: "taxonomy",
    title: "Taxonomy Builder",
    tagline:
      "A multi-tenant platform that turns marketing naming conventions from a spreadsheet headache into a governed, auditable workflow.",
    capabilities: ["agentic-build", "full-stack", "automation"],
    problem:
      "Activation teams hand-typed campaign naming strings — Campaign → Ad Set → Creative — across multiple channels and clients, with no shared dictionary and no audit trail. Naming drift broke downstream reporting and cost analysts hours per launch.",
    approach:
      "Designed a reactive hierarchy builder backed by a per-channel rules and dictionary engine, with a recursive taxonomy generator on the backend and a debounced, memoized frontend so large campaign trees stay responsive. Layered in JWT-based auth with a fail-closed, per-tenant access guard so one login can be scoped to a subset of clients, and a two-tier cache in front of Postgres to keep generation fast at scale.",
    outcome:
      "Shipped a Dockerized, multi-tenant web app now used by the activation team for day-to-day taxonomy generation: bulk dictionary import, per-channel UTM rule builders, immutable versioned Excel exports with a full audit log, and a reporting SQL generator that reverses taxonomy strings back into dimensions for BigQuery/PostgreSQL.",
    stack: ["React", "TypeScript", "Express", "PostgreSQL", "Docker"],
    howAI:
      "Directed Claude Code through spec-driven development end to end — architecture decisions captured as ADRs before code, the recursive taxonomy engine and the fail-closed tenant guard built from written specs, and regression coverage added alongside each feature rather than after.",
    diagram: "/diagrams/taxonomy.svg",
    screenshot: "/screens/taxonomy.png",
    domain: "app.taxonomy-builder.io",
  },
  {
    slug: "budget",
    title: "Budget Optimizer (MMM)",
    tagline:
      "A Bayesian marketing-mix-modeling pipeline that turns multi-market spend and revenue history into a defensible budget reallocation.",
    capabilities: ["data-pipeline", "agentic-build", "automation"],
    problem:
      "Spend was allocated across channels and geographies on instinct rather than evidence, with no consistent way to compare incremental return across markets or to test how a reallocated budget would perform before committing real spend.",
    approach:
      "Built a repeatable pipeline: ingest and clean multi-market spend/KPI history, align it into a geo-time panel with Xarray, and fit a Bayesian marketing-mix model (Google Meridian, MCMC sampling) with ROI-based priors so results stay business-interpretable. Validated convergence on R-hat and effective sample size before trusting any output, then ran the model's budget optimizer under fixed- and flexible-budget scenarios with per-channel spend constraints.",
    outcome:
      "Delivered a reusable optimization workflow that produces an HTML report (response curves, channel contributions) and an Excel export of recommended reallocations — giving stakeholders a model-backed answer to \"where should the next dollar of spend go\" instead of a guess.",
    stack: ["Python", "Pandas", "Xarray", "Google Meridian", "JAX"],
    howAI:
      "Used Claude Code and Gemini CLI as the implementation team for the modeling pipeline — translating MMM domain requirements (priors, spline knots, convergence thresholds) into working Python, and codifying hard-won \"gotchas\" (Meridian's strict dimension naming, API churn between versions) as a standing project context so they get caught automatically on the next run.",
    diagram: "/diagrams/budget.svg",
    screenshot: "/screens/budget.png",
    domain: "budget-optimizer.app",
  },
  {
    slug: "gmc",
    title: "GMC Insights",
    tagline:
      "A monitoring dashboard that aggregates product disapprovals across 44 Google Merchant Center sub-accounts into one searchable table.",
    capabilities: ["api-integration", "full-stack", "data-pipeline"],
    problem:
      "Feed health had to be checked sub-account by sub-account across 44 separate Google Merchant Center accounts, with no consolidated view — making it slow to spot a widespread disapproval issue versus a one-off.",
    approach:
      "Authenticated a single service account as admin on the parent multi-client account, then used the Merchant API's account and product-status endpoints to discover sub-accounts and pull aggregate disapproval data on demand. Cached results in SQLite to stay well inside API quota, and exposed it through a FastAPI backend to a React table with sub-account, issue-type, and free-text filtering.",
    outcome:
      "Replaced manual per-account checking with a single live table covering all 44 stores — filterable by sub-account or issue type, with a direct link to Google's fix guidance per issue code, so the team can triage by scope (one store vs. a feed-wide problem) instead of guessing.",
    stack: ["Python", "FastAPI", "React", "TypeScript", "SQLite"],
    howAI:
      "Had Claude Code drive the build from a written PRD and ADRs — the service-account auth decision, the API call strategy (discovery → aggregate status → on-demand drill-down), and the SQLite caching layer were all specified first and implemented against that spec, keeping Merchant API quota usage predictable from day one.",
    diagram: "/diagrams/gmc.svg",
    screenshot: "/screens/gmc.png",
    domain: "gmc-insights.app",
  },
  {
    slug: "personas",
    title: "Personas",
    tagline:
      "Exploring synthetic, privacy-safe personas — built from a large demographic dataset — as a stand-in audience for testing campaign messaging.",
    capabilities: ["data-pipeline", "agentic-build"],
    problem:
      "Testing campaign messaging or product copy against real demographic and psychographic segments usually means either expensive panel research or handling real user data with all its privacy overhead.",
    approach:
      "Working with a large, commercially-permissive synthetic persona dataset (millions of records, OCEAN personality traits plus socio-professional and geographic fields) to select representative segments and simulate how different personas would respond to campaign messaging or product copy, entirely without touching real PII.",
    outcome:
      "In progress — early use cases under evaluation include market-segmentation pitch testing, cross-market message resonance checks, and bias/localization stress-testing for AI-generated copy, with no real user data involved at any stage.",
    stack: ["Python", "LLM APIs", "Pandas"],
    howAI:
      "Using Claude Code to prototype the segment-selection and persona-simulation logic conceptually before any production use — this is the earliest-stage project on this page and is explicitly framed as exploratory, not shipped.",
    diagram: "/diagrams/personas.svg",
    status: "in-progress",
  },
  {
    // The site you are reading (plan-0012 slice 10). Adding it here is the
    // only edit its wiring needs: `Explorer` builds its list from PROJECTS,
    // `lazyApps.ts` maps `project-<slug>`, `register51.ts` registers each
    // one, and `stats.ts` reads `PROJECTS.length` — so the "projects
    // documented" stat and the BIOS POST line move 5 → 6 by themselves.
    slug: "portfolio",
    title: "This Portfolio",
    tagline:
      "A cinematic Windows 98 workstation, built entirely by code at runtime, with the portfolio living inside the CRT.",
    capabilities: ["agentic-build", "full-stack"],
    problem:
      "A portfolio claiming that its author specifies systems and directs AI agents to build them has to demonstrate it, not assert it. The previous version — a refractive glass lens the visitor scrolled through — looked good in stills and failed the only test that mattered: the work behind the glass was hard to read.",
    approach:
      "Rebuilt around one autobiographical image: the owner's first computer, a Windows 98 machine at dusk, with the site running on its screen. Every shape and every surface in the room is generated by code at load — primitives, lathes and extruded curves in TypeScript, textures drawn into canvases — with no DCC tooling and no imported models. The load-bearing decision is one store feeding two renderers: a single pure module holds the fake OS's state, a 2D painter puts it on the CRT as a texture for the wide shots, and live pixel-aligned DOM takes over when the camera docks at the glass, so text stays crisp and focus, tab order and screen-reader semantics are real. Scroll scrubs a six-chapter camera path as a pure function of progress. Everything is specified first — an architecture decision record per change of direction, an implementation plan cut into slices with checkable acceptance criteria — and agents implement one slice at a time against them.",
    outcome:
      "Ships as a static export with no server: an HTML-and-JavaScript bundle on a CDN, with a plain document underneath carrying the same content for search engines, screen readers and anyone whose machine declines the 3D. A runtime watchdog sheds decoration silently when frames get slow and asks before doing anything the visitor would notice. Most acceptance criteria are closed by measurement rather than opinion — the builders are pure functions, so the room can be assembled in Node and its geometry, camera framing and resource disposal checked without a browser.",
    stack: [
      "Next.js",
      "TypeScript",
      "three.js",
      "React Three Fiber",
      "GSAP",
      "Tailwind CSS",
    ],
    howAI:
      "This is the clearest example of the working method on the site: the specs, the architecture and the review are the owner's; the implementation is the agents'. Each slice arrives with acceptance criteria written before any code, and the ones that can be measured are — an early version of the figure's reach for the coffee mug dragged nine millimetres through the desk on the way, which no one saw and a script caught. The essay at /how-i-built/ covers what the agents were good at, and the two things they were not.",
    diagram: "/diagrams/portfolio.svg",
    // The one real capture on the site: chapter 3's wide at 1440 × 900,
    // driven through the actual experience (power pressed, boot watched
    // out, scrolled to the rest point) and pinned to `?tier=high`, because
    // a headless browser renders this scene at 2–6 fps and the fidelity
    // watchdog had already shed it to `low` on the first attempt.
    screenshot: "/screens/portfolio.jpg",
    screenshotIsReal: true,
    domain: SITE_HOST,
  },
];

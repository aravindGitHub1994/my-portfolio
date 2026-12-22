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
    title: "Merchant Center Governance Report",
    tagline:
      "One daily report across 44 Google Merchant Center accounts that says what broke, where, and which problem to fix first.",
    capabilities: ["automation", "api-integration", "governance"],
    problem:
      "A disapproved product stops showing in ads and listings, and nothing announces it. Spread across 44 Merchant Center accounts, that means a lot of places to look, and a long list of issues says nothing about which ones matter. A problem on a product nobody sees and a problem on a bestseller look exactly the same.",
    approach:
      "A Python job calls the Merchant API for every account and builds one consolidated Excel report. It tracks approval rates per account, runs a daily spike radar that flags unusual jumps in disapprovals, and gives each account its own issue filters across feeds. Issues are then ranked by product impressions, so the problems on the most visible products sit at the top. Power Automate picks up the finished file and emails it to stakeholders through Outlook, every day, without anyone pressing a button.",
    outcome:
      "Stakeholders get the state of all 44 accounts in their inbox each day, already in the order it should be worked through. The team starts from the issue that affects the most-seen products instead of from whichever account someone happened to open.",
    stack: ["Python", "Merchant API", "Excel", "Power Automate", "Outlook"],
    howAI:
      "Built with agentic AI coding in Claude Code: I decided what the report had to answer and how issues should be ranked, and directed the agent through writing the automation.",
    diagram: "/diagrams/gmc.svg",
    // An illustration of the pipeline with invented report data, not a
    // capture (docs/projects/recreations/gmc-recreation.html).
    screenshot: "/screens/gmc.png",
    domain: "reports.veyra-electronics.com",
  },
  {
    slug: "personas",
    title: "Synthetic Campaign A/B Testing",
    tagline:
      "A personal project: AI personas visit an ad's landing page and decide whether to buy, so two versions can be compared before real budget is spent.",
    capabilities: ["data-pipeline", "agentic-build"],
    problem:
      "An A/B test needs real visitors, and visitors cost media budget. By the time a weak landing page has proved it is weak, the money that proved it is gone. I wanted a cheap first look: a way to compare a control page with a challenger before either one meets a real audience.",
    approach:
      "The audience comes from NVIDIA's open persona datasets, which are synthetic, so no real person's data is involved. Two AI models are chained. TypeSafe AI's Jev decision model profiles each persona with seven typed questions: the Big Five personality traits, an income band relative to their country, and how familiar they are with the category. A persona joins the panel only when Jev is at least 70% confident they are interested in that type of product. DeepSeek then role-plays each one from the ad's landing page through the shop to a convert-or-drop decision, and a significance test compares control against challenger.",
    outcome:
      "In progress. It works end to end: profiling, screening, simulated visits, and the comparison at the end. The one experiment so far used a fictional electronics shop, with tax shown on the product pages against tax added at checkout. The personas preferred seeing it up front, which is what you would expect. I treat that as a sanity check and not as evidence that the method is accurate. No evals have been run yet, so how well simulated shoppers match real ones is still an open question.",
    stack: ["Python", "Jev", "DeepSeek", "NVIDIA persona datasets"],
    howAI:
      "AI is the material here as well as the tool. One model answers narrow, typed questions, a second one role-plays, and keeping those jobs separate means the panel is chosen before any shopping behaviour is simulated.",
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

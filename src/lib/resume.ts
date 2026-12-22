// Resume content: three proficiency tiers (honest about depth), real
// experience timeline, and education/certifications.

export interface SkillTier {
  name: string;
  blurb?: string;
  skills: string[];
}

export const SKILL_TIERS: SkillTier[] = [
  {
    name: "Core strengths",
    blurb: "Daily-driver tools — measurement, tagging, and data work.",
    skills: [
      "Google Analytics (GA4)",
      "Google Tag Manager (Client & Server-side)",
      "SQL",
      "BigQuery",
      "CRO & A/B Testing",
      "Looker Studio",
      "JavaScript",
    ],
  },
  {
    name: "Build with AI",
    blurb:
      "Ships production software by directing AI coding agents — spec-driven, agent-led implementation.",
    skills: [
      "Claude Code",
      "Gemini CLI",
      "Spec-driven development",
      "Custom agent skills",
      "Multi-model agent simulations",
      "Python",
      "React",
      "Docker",
    ],
  },
  {
    name: "Working knowledge",
    blurb: "Comfortable reading, reviewing, and directing — not claiming mastery.",
    skills: [
      "TypeScript",
      "Express",
      "Bayesian modeling (Meridian/MMM)",
      "PostgreSQL",
      "FastAPI",
      "Power Automate",
      "Power BI",
      "Excel/VBA automation",
    ],
  },
];

/**
 * When the job ran. Values are display strings (e.g. "May 2024"), with `end`
 * omitted for a current role. A job held under several titles carries one
 * period for the whole stay; the PDF is where each title has its own dates.
 */
export interface ExperiencePeriod {
  start?: string;
  end?: string;
}

/** One line for every surface that shows dates, so they cannot disagree. */
export function formatPeriod(period?: ExperiencePeriod): string | null {
  if (!period) return null;
  if (period.start) return `${period.start} – ${period.end ?? "Present"}`;
  return period.end ?? null;
}

export interface ExperienceItem {
  role: string;
  org: string;
  location: string;
  period?: ExperiencePeriod;
  points: string[];
}

export const EXPERIENCE: ExperienceItem[] = [
  {
    role: "Data Manager, Analytics",
    org: "Stagwell Media",
    location: "Bengaluru",
    period: { start: "May 2024" },
    points: [
      "Architected and built a multi-tenant, Dockerized taxonomy engine web app for marketing naming conventions and automated taxonomy generation, including a \"Lego-style\" UTM builder and dynamic taxonomy forms that cut manual effort for the activation team. Built with agentic AI coding in Claude Code.",
      "Designed automated SQL report generation for BigQuery, improving cross-channel data accuracy.",
      "Built a Python automation that produces one consolidated daily governance report across 44 Google Merchant Center accounts: approval rates, a disapproval spike radar and per-account issue filters, ranked by product impressions so the most visible products are fixed first, and emailed every day through Power Automate.",
      "Led technical implementation and troubleshooting of tracking across Campaign Manager, Google Cloud Platform, Meta, TikTok, and Google Merchant Center.",
      "Built a proprietary first-party CRO solution on GTM and JavaScript, enabling in-house A/B testing.",
      "Integrated data workflows across SQL, Python, and third-party APIs into robust, repeatable pipelines.",
      "Manages and mentors a team of analysts.",
    ],
  },
  {
    role: "Web Analyst",
    org: "Flatworld Solutions",
    location: "Bengaluru",
    period: { start: "Sep 2023", end: "Apr 2024" },
    points: [
      "Designed a tagging architecture in Google Tag Manager spanning 19 websites, keeping tracking and taxonomy consistent across all of them.",
      "Built dashboards in Looker Studio and Excel that turned raw tracking data into actionable reporting.",
      "Partnered with Marketing/SEO and Web Development to support ongoing campaigns and brand initiatives.",
    ],
  },
  {
    role: "SME Technology / Senior Implementation Consultant / Implementation Consultant",
    org: "Regalix",
    location: "Bengaluru",
    period: { start: "Mar 2021", end: "Mar 2023" },
    points: [
      "Promoted to Subject Matter Expert; supported 200+ consultants with advanced JavaScript and GTM solutions for Google tracking implementations.",
      "Facilitated client transitions to GA4 and handled high-priority cases as part of an exclusive pilot program.",
      "Enabled advanced tracking in Google Ads/Analytics via hard-coded tagging and GTM.",
    ],
  },
  {
    role: "Senior Technical Support Technician / Technical Support Technician",
    org: "Dell International Services",
    location: "Bengaluru",
    period: { start: "Apr 2018", end: "Aug 2020" },
    points: [
      "Resolved hardware and software issues for commercial and consumer clients while driving non-warranty service sales.",
      "Supported business continuity during COVID-19 by transitioning to US out-of-warranty sales support.",
    ],
  },
  {
    role: "Tech Support Analyst",
    org: "Sutherland Global Services",
    location: "Cochin",
    period: { start: "Jul 2016", end: "Jan 2018" },
    points: [
      "Elevated to Team Resolution Expert; led a team of 18 to expedite resolutions and improve sales conversion rates.",
    ],
  },
];

export interface EducationItem {
  credential: string;
  institution: string;
  period?: string;
}

export const EDUCATION: EducationItem[] = [
  {
    credential: "CBSE 12th Boards",
    institution: "Chinmaya Vidyalaya, New Delhi",
  },
  {
    credential: "Google Analytics — Standard & Advanced",
    institution: "Google",
  },
  {
    credential: "GTM Fundamentals",
    institution: "Google",
  },
  {
    credential: "Introduction to Data Studio",
    institution: "Google",
  },
  {
    credential: "SQL & Python",
    institution: "freeCodeCamp",
  },
];

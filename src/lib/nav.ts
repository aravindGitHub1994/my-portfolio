// In-page act anchors (ADR-005: single scroll page), shared by nav and footer.
export interface NavLink {
  href: string;
  label: string;
}

export const NAV_LINKS: NavLink[] = [
  { href: "#approach", label: "Approach" },
  { href: "#work", label: "Work" },
  { href: "#skills", label: "Skills" },
  { href: "#trajectory", label: "Trajectory" },
  { href: "#contact", label: "Contact" },
];

/** Resume stays a direct PDF download (no /resume page anymore). */
export const RESUME_LINK: NavLink = { href: "/resume.pdf", label: "Resume" };

/** The build essay (plan-0012 slice 10), at a real route rather than an
 *  in-page anchor. It has to work from the sign-off card too, where the
 *  static floor is `display:none` and an anchor would go nowhere.
 *
 *  **Not a `SOCIAL_LINKS` entry**: `DialUp.tsx:36-37` resolves those to
 *  external URLs by matching an appId against the label, and this is an
 *  internal page — it would open the dial-up gag and then navigate off-site. */
export const HOW_I_BUILT_LINK: NavLink = {
  href: "/how-i-built/",
  label: "How I built this",
};

export const SITE = {
  name: "Aravind Krishna Kumar",
  /** The owner's call, session 29. A keyword triad rather than a
   *  title-plus-claim. 29 characters, already upper-case — so the
   *  `uppercase` class on the title card and in the footer is a no-op on it
   *  rather than a transform. Renders in three places: the start-screen
   *  title card, the footer, and `resume.doc` inside the CRT. */
  role: "DATA ANALYTICS · AI · SYSTEMS",
  email: "krishnakumar.aravind94@gmail.com",
  // Update to your deployed URL (e.g. https://your-name.vercel.app).
  // Falls back to env var so it can be set per-deploy without code changes.
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://example.com",
};

// Social / contact links.
export interface SocialLink {
  label: string;
  href: string;
}

export const SOCIAL_LINKS: SocialLink[] = [
  {
    label: "LinkedIn",
    href: "https://linkedin.com/in/aravind-krishna-kumar-91058a10b",
  },
  { label: "GitHub", href: "https://github.com/aravindGitHub1994" },
];

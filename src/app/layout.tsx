import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { LenisProvider } from "@/components/LenisProvider";
import { Footer } from "@/components/Footer";
import { Cursor } from "@/components/ui/Cursor";
import { SITE } from "@/lib/nav";

// next/font self-hosts these at build time — the browser only ever requests
// them from 'self', which the vercel.json CSP (font-src 'self') requires.
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

const description =
  "Data Analytics Manager who ships production software by directing AI coding agents — real projects across taxonomy engines, Bayesian budget models, and analytics tooling.";

export const viewport: Viewport = {
  themeColor: "#050507",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} — Portfolio`,
    template: `%s · ${SITE.name}`,
  },
  description,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    siteName: `${SITE.name} — Portfolio`,
    title: `${SITE.name} — Portfolio`,
    description,
    url: SITE.url,
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name} — Portfolio`,
    description,
  },
};

/**
 * Opts this visitor into the ADR-015 loading screen, synchronously, before
 * the parser reaches the panel's markup — so the panel is either up on the
 * first paint or never shown at all, never shown-then-yanked.
 *
 * Opt-IN is the whole trick: the panel is display:none in the stylesheet, so
 * JS being off, this script throwing, or the bundle never arriving all leave
 * the floor visible. See BootLoader.tsx.
 *
 * The three checks and their ORDER mirror `detectTier` in `lib/gpuTier.ts`
 * exactly — an explicit ?tier= override, then a remembered floor choice, then
 * reduced motion. If that function's routing changes, this has to change with
 * it, or the loader will cover a visitor who is about to be handed the floor.
 * Only "static" is checked because only high|low|static are honoured there.
 *
 * The localStorage read has its own try/catch: Safari private mode throws on
 * access, and `floorRemembered()` treats that as "not remembered" rather than
 * as a reason to change route.
 */
const BOOT_LOADER_OPT_IN = `(function(){try{
var d=document.documentElement;
if(new URLSearchParams(location.search).get('tier')==='static')return;
try{if(localStorage.getItem('w98-fidelity-floor')==='1')return;}catch(e){}
if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
d.setAttribute('data-loader','');
}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // `suppressHydrationWarning` is here for ONE attribute and one only:
    // `data-loader`, which BOOT_LOADER_OPT_IN below puts on <html> before the
    // parser reaches <body> — so by the time React hydrates, the client's
    // <html> deliberately carries an attribute the server's HTML does not.
    // That is the mechanism working, not a bug, but React cannot tell the
    // difference and logs a hydration mismatch (and never patches attribute
    // mismatches up, so the loader kept working while the console did not).
    //
    // The suppression is ONE LEVEL DEEP by design — it covers this element's
    // own attributes and nothing inside <body>, so a real mismatch anywhere
    // that matters is still loud. Moving the opt-in off <html> would mean
    // giving up the pre-paint guarantee, which is the whole point of it.
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* VT323 carries the entry screen, the loading screen and the
            sign-off card as of slice 2, and its @font-face is `block` — so
            the block period is dead time on screen unless the file is
            already in flight. Preloaded here rather than left to CSS
            discovery, which cannot start the fetch until the stylesheet has
            parsed. `crossOrigin` is required even same-origin: fonts fetch
            in CORS mode, and a preload that does not match the real request
            downloads the file twice. `font-src 'self'` in vercel.json
            already covers it. */}
        <link
          rel="preload"
          href="/fonts/VT323-Regular.ttf"
          as="font"
          type="font/ttf"
          crossOrigin="anonymous"
        />
      </head>
      <body className="flex min-h-full flex-col">
        {/* First child of <body>, and inline: an inline script is
            parser-blocking, so it runs before the loader markup below it has
            been parsed — there is no frame in which the panel could paint
            against the wrong decision. `next/script` is not usable here;
            even beforeInteractive does not promise to run before paint. */}
        <script dangerouslySetInnerHTML={{ __html: BOOT_LOADER_OPT_IN }} />
        <Cursor />
        <LenisProvider>
          <div className="flex flex-1 flex-col">{children}</div>
          <Footer />
        </LenisProvider>
      </body>
    </html>
  );
}

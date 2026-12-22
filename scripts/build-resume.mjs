// The website's resume PDF (plan-0013 slice 1): docs/resume.md is the source,
// public/resume.pdf and docs/resume.pdf are the output.
//
//   npm run resume
//
// It prints through an installed Chrome or Edge, so there is no dependency to
// add; set CHROME_PATH if neither is in its usual place.
//
// **The phone number must never appear here.** The owner's original PDF has
// one and is gitignored for that reason, so the script refuses to print a
// source containing any long run of digits.

import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = join(ROOT, "docs/resume.md");
const OUTPUTS = ["public/resume.pdf", "docs/resume.pdf"];
const FONT = join(
  ROOT,
  "node_modules/next/dist/next-devtools/server/font/geist-latin.woff2",
);

const BROWSERS = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];

const escape = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Only the inline markdown the source uses: links, bold, italic, email. */
const inline = (s) =>
  escape(s)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/(^|\s)([\w.]+@[\w.]+\w)/g, '$1<a href="mailto:$2">$2</a>');

/** A job line's trailing dates sit at the right margin. */
const DATES = /^(.*?)(?: \| | \()(\w{3} \d{4} – (?:\w{3} \d{4}|Present))\)?$/;
const jobLine = (s) => {
  const m = s.match(DATES);
  return m
    ? `<div class="row"><span>${inline(m[1])}</span><span class="dates">${m[2]}</span></div>`
    : `<div>${inline(s)}</div>`;
};

function toHtml(markdown) {
  const out = [];
  let depth = 0;
  let head = null;
  const setDepth = (next) => {
    for (; depth < next; depth++) out.push("<ul>");
    for (; depth > next; depth--) out.push("</ul>");
  };
  const flushHead = () => {
    if (head) out.push(`<div class="job">${head.join("")}</div>`);
    head = null;
  };
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const bullet = line.match(/^( *)\* {3}(.*)$/);
    if (bullet) {
      flushHead();
      setDepth(bullet[1].length ? 2 : 1);
      out.push(`<li>${inline(bullet[2])}</li>`);
      continue;
    }
    if (!line) {
      flushHead();
      continue;
    }
    setDepth(0);
    if (line === "---") {
      flushHead();
      out.push("<hr>");
    } else if (line.startsWith("### ")) {
      out.push(`<h2>${inline(line.slice(4))}</h2>`);
    } else if (line.startsWith("# ")) {
      out.push(`<h1>${inline(line.slice(2))}</h1>`);
    } else if (line.length > 200) {
      out.push(`<p>${inline(line)}</p>`);
    } else {
      (head ??= []).push(jobLine(line));
    }
  }
  flushHead();
  setDepth(0);
  return out.join("\n");
}

const markdown = readFileSync(SOURCE, "utf8");
if (/(?:\d[\s-]?){8,}/.test(markdown)) {
  throw new Error("docs/resume.md contains what looks like a phone number.");
}
const browser = BROWSERS.find((path) => path && existsSync(path));
if (!browser) throw new Error("No Chrome or Edge found; set CHROME_PATH.");

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Aravind Krishna Kumar — Data Manager, Analytics</title>
<style>
  @font-face { font-family: Geist; src: url("${pathToFileURL(FONT)}"); font-weight: 100 900; }
  @page { size: A4; margin: 15mm 16mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 9.6pt/1.45 Geist, sans-serif; color: #1f2430; }
  h1 { margin: 0 0 4pt; font-size: 21pt; line-height: 1.15; letter-spacing: -0.01em; color: #0d1220; }
  h2 { margin: 12pt 0 4pt; font-size: 11pt; letter-spacing: 0.02em; color: #0d1220; break-after: avoid; }
  p { margin: 0; }
  hr { margin: 10pt 0 0; border: 0; border-top: 0.6pt solid #d5d9e2; }
  a { color: #2451c9; }
  ul { margin: 2pt 0; padding-left: 13pt; }
  li { margin: 1.5pt 0; break-inside: avoid; }
  .job { margin-top: 7pt; break-inside: avoid; break-after: avoid; }
  h1 + .job { margin-top: 0; }
  .row { display: flex; justify-content: space-between; gap: 12pt; }
  .dates { white-space: nowrap; color: #4a5263; }
</style></head><body>
${toHtml(markdown)}
</body></html>`;

const work = mkdtempSync(join(tmpdir(), "resume-"));
try {
  const page = join(work, "resume.html");
  const pdf = join(work, "resume.pdf");
  writeFileSync(page, html);
  execFileSync(browser, [
    "--headless=new",
    "--disable-gpu",
    "--allow-file-access-from-files",
    `--user-data-dir=${join(work, "profile")}`,
    "--no-pdf-header-footer",
    `--print-to-pdf=${pdf}`,
    pathToFileURL(page).href,
  ]);
  for (const output of OUTPUTS) copyFileSync(pdf, join(ROOT, output));
  console.log(`Wrote ${OUTPUTS.join(" and ")}`);
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

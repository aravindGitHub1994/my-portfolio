# Merchant Center governance report

What the project is, for anyone editing its write-up in `src/lib/projects.ts`. The source for
every claim is the owner's resume (`docs/resume.md`).

- **What it does:** a Python automation produces one consolidated daily governance report, as an
  Excel file, across 44 Google Merchant Center accounts.
- **What it tracks:** approval rates, a daily disapproval spike radar, and per-account issue
  filters across feeds.
- **What comes first:** issues are ranked by product impressions, so problems on the
  highest-visibility products are actioned first.
- **How it is delivered:** by email every day, using Power Automate and Outlook.
- **How it was built:** agentic AI coding with Claude Code.

Do not add result figures, client names or account names. None have been supplied, and client
details may not appear in this repo.

# Handoff: Figg, 2026-12-27

For whoever picks Figg up next, a person or Claude. [PROGRESS.md](PROGRESS.md) has the detail and the reasons; [AGENTS.md](AGENTS.md) has the rules. This repo is public, so keep secrets, addresses and personal details out of it.

**Pull requests, in merging order:** #51 (accounts, switched off), #52 (Plan next week buttons), then the one that updates the older tests and this file; it includes #52. #48 (meal notes and history) is merged and live. GitHub shows which are in. Merging to `main` updates the live app, so ask Ellie first.

## Done
- **Live before #48:** Claude's week as cards, swipes, the recipe wheel on plates, voice cooking, groceries, Copy for Claude, Apple Health in the iPhone app, no repeat recipes, and amounts changed only while cooking.
- **#48:** rating opens the full recipe for tweaks, notes sit under the steps, and `/profile` shows every meal made. Its database update (`0014`) has run.
- **#51:** sign-in by emailed code, invites, and a separate Figg for each person. Off until `ACCOUNTS=on`. Its database update (`0015`) has run; `0016` has not, on purpose.
- **#52:** Plan next week is a small plate with a plus, and a bigger purple button from the plan's last day.

## Next
1. Set up sign-in emails, then switch accounts on. Ellie paused this on Dec 27, so wait for a go-ahead. The steps are in PROGRESS.md, and each needs Ellie's yes.
2. Friends and profiles, with sharing a recipe. Then the feed, then hearts and comments.

## Waiting on Ellie
- When to start on sign-in emails.
- "All the recipes should be public": does that mean friends only? We think so, but it isn't confirmed. Ask before step 2.
- PR #11, a Claude connector that saves and reads the week plan: open and never reviewed.

## Not tested
- A real sign-in email. The tests use a fixed code.
- On a real iPhone: the animations, the new Plan buttons, and adding a photo while rating. The app was installed on Dec 27; with a free Apple ID it needs `ios/install.sh` again every 7 days. Changes outside `ios/` reach it without a reinstall.

## Tests
The browser tests that described designs Ellie has since changed were updated on Dec 27: 401 pass, none fail, and 5 are skipped because they need a built app. So a failure now means something. If the Mac is busy, rerun it alone first.

`tests/sandbox/` runs a throwaway database; its paths assume a Mac with Homebrew. For two runs at once, give each its own checkout, `SANDBOX_PORT` and `SANDBOX_DB`, or they reset each other's data.

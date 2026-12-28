# Handoff: Figg, 2026-12-28

For whoever picks Figg up next, a person or Claude. [PROGRESS.md](PROGRESS.md) has the detail and the reasons; [AGENTS.md](AGENTS.md) has the rules. This repo is public, so keep secrets, addresses and personal details out of it.

**`main` is the live app**, with accounts switched off. Merging to it updates the live app, so ask Ellie first. #57 was merged on Dec 28. **What's newer is in [#63](https://github.com/elliejhuang/figg/pull/63)**, which isn't merged.

## What's in #63
- **Anything coming up?** on Plan next week: tap a day of the week ahead to say it's super busy or that a meal or coffee is out, or type something. Copy for Claude sends it. A switch, off by default, asks Claude to read the calendar connected in Claude; it hasn't been tried with a real one. No database change, no reinstall.

## What #57 brought
- **Pasting from Claude:** Copy for Claude brings up Open Claude and a paste box. Coming back brings up a purple sheet with the same box, then the week with Add to plan.
- **Recipes and past notes (#55):** a made meal opens its recipe before its rating. Each box on Plan next week keeps its own past notes. The whole card on `/profile` opens Edit profile, and the profile picture can be a fig in colors Ellie picks.
- **Goals (#61):** four that aren't about losing weight, and a color for each.
- **Timer, Undo and can sizes (#60):** an alert that has gone off can be cancelled, and one Undo brings back everything just removed.
- **Claude connector (#59), off:** lets Claude read the week and save a plan. It does nothing until `MCP_TOKEN` is set on Vercel (README, "Connecting Claude"). It replaces #11.

## Next
1. Ellie looks at #63 and picks how calendar events come in. Try #57's paste steps on their iPhone.
2. Sign-in emails, then accounts on. Ellie paused this on Dec 27, so wait for a go-ahead. The steps are in PROGRESS.md, and each needs Ellie's yes.
3. Friends and profiles, with sharing a recipe and private photo storage. Then the feed, then hearts and comments.

## Waiting on Ellie
- The go-ahead to merge #63, and whether calendar events come from Claude (built), the iPhone app (needs a reinstall) or a Google sign-in.
- Whether to turn the connector on, and whether #11 can be closed.
- When to start on sign-in emails.
- "All the recipes should be public": does that mean friends only? We think so, but it isn't confirmed. Ask before step 3.

## Built but not tried on a real iPhone
- Tapping the box on the purple sheet (iOS should add its own Paste bubble) and whether Open Claude opens the Claude app. The tests use a pretend clipboard.
- The timer and Undo changes, the animations, the Plan buttons, and adding a photo while rating.
- Also untried anywhere: the connector from Claude itself, a real sign-in email, and accounts in the iPhone app.

The app was installed on Dec 27; with a free Apple ID it needs `ios/install.sh` again every 7 days. Changes outside `ios/` reach it without a reinstall.

## Tests
The browser tests that described designs Ellie has since changed were updated on Dec 27 (PR #53), so a failure now means something. If the Mac is busy, rerun it alone first. A few are skipped because they need a built app. In a Linux container four also fail on `main`: "Recipes for dinner" (`about-me-sections`), R1-3, R6-4 and `r6d` bug 6.

`tests/sandbox/` runs a throwaway database; its paths assume a Mac with Homebrew. For two runs at once, give each its own checkout, `SANDBOX_PORT` and `SANDBOX_DB`, or they reset each other's data.

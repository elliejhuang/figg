# Handoff: Figg, 2026-12-27

For whoever picks Figg up next, a person or Claude. [PROGRESS.md](PROGRESS.md) has the detail and the reasons; [AGENTS.md](AGENTS.md) has the rules. This repo is public, so keep secrets, addresses and personal details out of it.

**Everything below is live**, with accounts switched off. Merging to `main` updates the live app, so ask Ellie first.

## Done
- **The app so far:** Claude's week as cards, swipes, the recipe wheel on plates, voice cooking, groceries, Copy for Claude, Apple Health in the iPhone app, no repeat recipes, and amounts changed only while cooking.
- **Meal notes and history (#48):** rating opens the full recipe for tweaks, notes sit under the steps, and `/profile` shows every meal made. Its database update (`0014`) has run.
- **Accounts, switched off (#51):** sign-in by emailed code, invites, and a separate Figg for each person. Nobody signs in until `ACCOUNTS=on`. Its database update (`0015`) has run; `0016` has not, on purpose.
- **Plan next week (#52):** it's a small plate with a plus, and a bigger purple button from the plan's last day.

## Next
1. Set up sign-in emails, then switch accounts on. Ellie paused this on Dec 27, so wait for a go-ahead. The steps are in PROGRESS.md, and each needs Ellie's yes.
2. Friends and profiles, with sharing a recipe and private photo storage. About me and the profile photo live only on the phone today, so they don't follow someone to a new one. Then the feed, then hearts and comments.
3. Update the older tests listed below.

## Waiting on Ellie
- When to start on sign-in emails.
- "All the recipes should be public": does that mean friends only? We think so, but it isn't confirmed. Ask before step 2.
- PR #11, a Claude connector that saves and reads the week plan: open and never reviewed.

## Not tested
- A real sign-in email (the tests use a fixed code), accounts in the iPhone app, and saving in the live app since `0015` ran.
- On a real iPhone: the animations, the new Plan buttons, and adding a photo while rating. The app was installed on Dec 27; with a free Apple ID it needs `ios/install.sh` again every 7 days. Changes outside `ios/` reach it without a reinstall.

## Older tests that need updating
These specs are locked and describe designs Ellie has since changed. A separate checker updates them, not whoever made the change:
- Colours and the old voice button: `r1` R1-8a, R1-9b; `r1b` R1b-1, R1b-2; `r3` R3-3, R3-5; `r5` R5-27; `r8` R8-18; the first two in `r6e`
- Steps as a wheel: `r6a` R6-2, R6-4. Groceries icon: `r1` R1-6. Plan next week has a picture now: `r6a` R6-11
- Rating and Recipes I've made (#48): `deck-sheets` B5, "How did it go?" in `spacing`, `r7` R7-8

Some also fail for other reasons, such as `r1` R1-3. Compare with `main` before blaming a change. `tests/sandbox/` runs a throwaway database; its paths assume a Mac with Homebrew.

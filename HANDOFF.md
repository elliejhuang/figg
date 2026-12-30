# Handoff: Figg, 2026-12-28

For whoever picks Figg up next, a person or Claude. It should stand on its own. Read [AGENTS.md](AGENTS.md) for the rules and [PROGRESS.md](PROGRESS.md) for the detail and the reasons. This repo is public: no secrets, addresses or personal details in it.

**`main` is the live app** at its Vercel address, and the iPhone app shows that same site. Merging to `main` updates it, so ask Ellie first.

## Where things stand
- **Live:** #63, below. #57 (Open Claude and the paste boxes, recipe before rating, past notes in each box, your own fig as profile picture, goals beyond weight loss, timer and Undo fixes) and #56 (Claude reuses saved recipes with Figg's own numbers). #55, #59, #60 and #61 are closed because their work is in #57.
- **What #63 added, the newest thing:** "Anything coming up?" on Plan next week. Tap a day, pick Super busy or a meal or coffee out, or write a note under Other. "Sync your calendar", off by default, only adds a line asking Claude to read the calendar connected in Claude; Figg never sees it. Ellie picked this look and this way of reading the calendar. No database change, no reinstall.
- **Switched off, accounts:** built, but sign-in emails are on hold until Ellie asks. The steps are in PROGRESS.md, and each needs Ellie's yes. `0016` hasn't been run, on purpose.
- **Switched off, the Claude connector:** does nothing until `MCP_TOKEN` is set on Vercel (README, "Connecting Claude"). Ellie hasn't decided. It replaces #11.

## Open branches and pull requests
- **`claude/project-thread-13onyr`**: the new-recipes slider on Plan next week, with a sliced plate as its handle. Web only, no database change. Waiting for Ellie to look and merge; details in PROGRESS.md.
- **#62**, `video/first-meal-plan`: the first meal plan video with its source, from a separate session. Adds one folder, changes nothing in the app. Its README says how to draw it again.
- **`friends`**, no pull request, from a separate session: the data side of friends (following, likes, comments, saving a copy). Its own PROGRESS.md has Ellie's decisions, including that everyone on Figg can see everyone's recipes, and says the design waits for Ellie's pick from three mockups. It needs `0018` run and accounts on. `main` has moved since, so merge `main` in first.
- **The fig video** (coloring a fig, 13 seconds, made in Demo Studio): its source and the steps to film it again are in Ellie's private `design-knowledge` repo, pull request 15, because it uses their food photos. Two paths in the script changed after filming, so it hasn't been run since. Ellie has the finished video and hasn't reacted to it.
- **#11**, `claude/peaceful-tesla-ec92k3`: the old connector. Ask Ellie whether to close it.

## Not tried yet
- **On a real iPhone:** whether Open Claude opens the Claude app, pasting from the purple sheet, coloring the fig, the week view, a photo added while rating, the swipes in Recipes I've made, Past notes, the timer and Undo fixes, the animations.
- **Anywhere:** "Sync your calendar" with a real calendar, the connector from Claude itself, a real sign-in email, accounts in the iPhone app.
- The iPhone app was installed Dec 27 and stops opening about Jan 3. `ios/install.sh` on the Mac, phone plugged in, renews it; ask Ellie before each install.

## Ideas Ellie hasn't answered
- A real Save button on Edit profile (each color saves as it's tapped today), then filming the fig video again. More fig options, such as eyes or hats.
- Grocery amounts that match saved recipes: a reused meal keeps Figg's amounts, but groceries still follow Claude's reply.
- Combining old copies of the same recipe left by early imports. They're hidden. Move their meals, cooks, photos and list entries first, because deleting a recipe deletes its history.
- Our guesses, fine to change: "New" in Recipes I've made means the last 30 days, and recipes deleted there are remembered per phone. Comments for friends on "How did it go?" wait for accounts; Ellie doesn't want a private note box there.

## How Ellie likes to work
- Pictures before anything goes live, a few versions when a look is open, and few, combined pull requests. No Vercel test versions: only `main` builds.
- Soft rounded rectangles for anything with words, circles for icons and meal photos, subtle labels, short hints or none, nothing busy or repeated. Leave the "Made it" swipe, the season row and the Recipes look alone. More under "Key decisions" in PROGRESS.md.
- Say up front when something costs money. Ellie turned down paid voices.

## Tests
"How we work" in PROGRESS.md has the commands and, for a Linux container, the setup. Known to fail there: "Recipes for dinner" (`about-me-sections`), R1-3, R6-4 and `r6d` bug 6. Anything else that fails means something; rerun it alone first. #63 updated three older tests (R5-10, R5-14, R6-36) for the new section; nobody else has checked those edits.

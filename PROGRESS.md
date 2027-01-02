# Progress

What's done, what's next, and why things are the way they are. Read this first; update it before you finish.

This repo is public: keep health details, secrets, account ids and security gaps out of this file.

**Last updated:** 2027-01-02
**Live version:** `main` after the voice PR that follows #89, deployed on Vercel.

## Now

In review (branch `swipe-plate-photos`, no database change). Ellie picks it from pictures before it's merged:
- **Swipe the plate** (Ellie, Jan 1: "maybe merged recipes can show like multiple photos", then "Swipe the plate"). `plate-photos.tsx` is a scroll-snap strip over the recipe sheet's plate, with dots under it that are one button (next photo, then round again). One photo looks as it did.
- **Which photos** (`lib/recipe-photos.ts`): the main one, then the recipe's own photos that come after it. Ones she replaced, one meal's photos, and the copies once saved seconds after a meal's photo stay out. For that, a new main photo takes the old one's `position` and the old one goes before everything (`lib/photo-order.ts`).

Live (the PR after #93, Jan 1). `drizzle/0021_mute.sql` went on the live database first (one nullable column, `dish_verdicts.until`):
- **Love, mute, delete** (Ellie, Jan 1: "small buttons, but there should be a heart, the mute, and then the cancel ... the swiping should be these 3 actions as well"). `say-buttons.tsx` has the buttons and the same three as swipe tiles; `dish-say.ts` decides what a tap means. The buttons are toggles; the swipe tiles only ever say what's on them. Overlapping saves go through `latest-save.ts`. On Plan next week the cards and the blacklist share one set of answers (`judge` in `week-checkin/index.tsx`); Edit profile has its own (`useSays`). Swiping to leave a meal out of the copy is gone; "Put back" stays for ones left out before.
- **Mute** is 28 days (`MUTE_DAYS`), then it ends by itself, once that day has begun everywhere. In the table `until` is the day and `verdict` is what comes after: "again" keeps a heart, or stops 1 or 2 stars from deleting the dish afterwards; "no" means nothing (`saidNow`). A muted dish keeps its place on the wheel. Delete only stops Claude planning a dish: the recipe stays.
- **Menu blacklist** ("for now") replaces "Don't plan again" in About me: the same meal cards, grouped Muted and Deleted.
- **Skip and Swap** offer Not now, Mute for a while and Delete forever in a smaller message. Quick reasons are gone; "why" is only asked after Delete forever, where it can be left empty.

Live (the PR after #92, Jan 1): swap rows that line up, and a question when a new recipe is close to one she has (Ellie: "The swaps kind of look unintuitive here, like they're kind of misaligned", "when you add a new thing, it should ask if you want to merge it with a different recipe, if it's like somewhat similar, and then if you don't, then you can just skip it"). No database change.

- Ingredients with several swaps chosen at once are a row each, with their amounts in the same column as everything else. Every arrow is on the right edge. The opened list has ticks when more than one can be picked, and dots when it's one.
- Saving a new recipe asks "Merge with one you have?" when it's close to one on the Recipes page: up to three foods different and cooked the same way (`findSimilar` in `plan/variant.ts`; the plan's own variants still allow two, because there she isn't asked). The names have to be alike, or else most of the food the same. A recipe with only a name goes by its name. It's asked once, before anything is saved, by every way of adding. The same dish by name still gets "You already have this one".
- Merging leaves the saved recipe as it was. What's swapped joins that ingredient's swaps, what's added becomes a side, and the new photo joins the recipe's photos (it's the one shown only if there was none). A side is an ingredient with its own slot that isn't chosen; on the recipe's sheet it can be added to the recipe or removed. Amounts, steps and the name of the new one aren't kept, and there's no one-tap undo.
- Recipes already saved as near-copies are still left alone; Ellie hasn't asked to combine them.
- Also fixed: a planned dish with several foods chosen for one ingredient counted them as additions, so it never matched its recipe. The accounts test covers every newer action again.
- Not decided: showing several photos on a merged recipe (Ellie: "maybe ... I don't know"). Mockups are in the thread.
- Tests: `merge.spec.ts`, `variant.test.ts` (not locked).

Live (PR #92, Jan 1), no database change: **adding a recipe by hand comes first** (Ellie: "ask for the photo and the title, and then other options can be like paste a link, scan a screenshot, paste the text").

- The sheet opens on the photo's plate, the name and Next. Next goes to the meal, ingredients and notes, which can all be left as they are. Under it, "Or bring one in" has the three other ways as small tiles; "Paste a link" is now a step of its own, like "Paste text".
- A name or photo put in first is kept when a recipe is then read in, and closing asks before losing either. Zooming the photo stays on the second step, so the first is only two questions.
- Tests: R20-9 and R20-15 to 15d in `feedback-r20.spec.ts`, changed for the new order and locked again. The sandbox has no photo storage, so photos were checked by hand with the upload faked.

Live (the PR after #90, Jan 1), no database change:
- **Claude can bring back recent dinners.** The rule against the last three weeks is gone (Ellie, Jan 1: "it's totally fine to bring back a dinner from the last 3 weeks"), and each line of the history has her latest stars ("full history for context of like what I've rated things").
- **The "name wasn't saved" tests no longer miss.** The warning was fine. In a built app the offline helper (`public/sw.js`) sometimes carried the save past the tests' pretend outage, so it really saved: 29 of 269 tries. Tests now run with the helper off (`serviceWorkers: "block"` in `playwright.config.ts`); a test that fakes the network with `page.route` needs that. `name-outage.spec.ts` checks the warning with the helper on and the network really cut (225 of 225 in a loop).

Live (the voice PR after #89, Jan 1): voice that can be counted on in the iPhone app. It needs the app reinstalled (`ios/install.sh`); the website alone doesn't change. No database change.

- **The timer rings with the phone locked.** The app sets a real iPhone alarm (AlarmKit, iOS 26 and up; a notification before that) 2 seconds after the page's own ring, and takes it back if Figg is on the screen (`ios/MyTable/PhoneTimer.swift`, `lib/voice/phone-app.ts`).
- **The mic stays open between phrases** and keeps the last 1.5 seconds, so a first word isn't cut (`MicFeed.swift`). It closes 12 seconds after voice mode is left. If it can't be opened twice, the old way is used until the page reloads.
- **"Stop" works over a reply,** using the iPhone's echo cancelling, only through its own speaker.
- **AirPods microphone** is a switch on the "What voice mode heard" page, off by default, because it drops sound to call quality.
- Checked in the simulator: the alarm on a locked screen, setting it again, clearing it, and that the open mic starts. The simulator can't recognise speech, so hearing words, "stop" over a reply, loudness and AirPods still need a real phone.
- Tests: `tests/unit/ios-bridge.test.ts`, `tests/unit/phone-timer.test.ts`.

Live (PR #89, Jan 1), from Ellie's answers on the night of Dec 31. No database change.

- **Don't plan again** lists the No more dishes, in About me on Edit profile and on Plan next week, so one can be taken back after its meal has left Last week. `judgeListed` saves by the dish's name, since its meal may be gone.
- **The plan uses food up.** Claude is asked to plan leftovers and food that spoils first and to say what a meal uses (`uses_up` in the pasted plan, read from `plan_weeks.raw`). The card says "Uses your spinach"; a swapped-in meal doesn't. Food that spoils fast goes in the first half of the week. Claude isn't asked to say why it picked anything ("I don't want to say why. That's unnecessary").
- **Claude gets the full history,** one line a dish (`historyLines`): when, how often, stars and what was skipped ("it should have like a full history, Claude, of my meals, even if it's condensed").
- **Skipping offers a quick reason** in the message that was there already. It's kept in the skipped meal's `plan_meals.note`. A skipped meal never goes straight to made, so a reason can't turn into a cooking note.
- **From using Figg for a full test week:** Last week has one card a dish ("Made 2×, skipped once (no time)") where it asked about the same dish four times; a leftover counts as the dish it's from everywhere; "Not now" on the wheel question is remembered for 60 days (`lib/plan/not-now.ts`).
- Checked with the longest and oddest content on 22 screens at 320, 390 and 1280px: nothing scrolls sideways. axe finds nothing serious except the wheel, whose options hold links; it's fully usable by keyboard. Pinch zoom is off on purpose (`layout.tsx`).
- Plans come in by copy and paste. Ellie doesn't want the Claude connector, so nothing new is built for it.
- Tests: `feedback-r21.spec.ts`, `tests/unit/smarter-week.test.ts`, R20-12 in `feedback-r20b.spec.ts`.

Live (PR #88, Dec 31), the rest of Ellie's Dec 31 list. `drizzle/0020_no_more.sql` only adds: a table for what each person said about a dish (`dish_verdicts`) and `plan_weeks.is_log`. **It has to run on the live database before this is merged,** because Plan reads both.

- Skipping says only "Skipped", with Undo and "Don't give me this again". That opens a sheet with the dish's name and "Why?" (reasons and a note, both optional), and nothing is swapped in. Swapping offers the same for the meal that left. Back saves nothing, and Done has an Undo.
- Plan next week, Last week: each meal has a See again / No more switch. It starts where the stars put it (1 or 2 is No more). The No more ones sit at the bottom under "Claude won't plan these again" ("i think i like the switch better but sort it with no more at the bottom").
- Only what she says is saved. A dish with nothing saved follows its stars, so a better rating later brings it back. What Claude is told, by copy and through the connector, uses the same rule (`noMore` in `lib/checkin.ts`), and a No more dish isn't offered as a swap.
- "I made this" is on every recipe, with a plan or without. Without one, the meal goes in a hidden week (`is_log`, one per person) that never counts as the plan. It shows on the profile and to friends like any other.
- Someone new sees three first steps under the wheel until they're done: their fig, first recipe, first meal made. Following isn't one.
- Tests: `feedback-r20b.spec.ts`, `tests/unit/no-more.test.ts`, and R20-17 (first steps) in `feedback-r20-accounts.spec.ts`. R2-2 allows the taller cards.

Live (PR #87, Dec 31), the part of Ellie's Dec 31 list that needs no change to the database.

- "How many new recipes?" runs from "All favorites" to "All new", with the percent back at the bottom, fading into whichever end it nears ("i liked how it faded into the labels").
- With no plan yet, the purple banner says "Let's plan your first week", with nothing under it.
- History: "Skipped" is plain gray words. Make today is the purple button, and Rate, Make again and Add to wheel are tiles with icons, like the ones behind a swiped card.
- An empty wheel is only the plus, since a plate never shows to its left. (This replaces the empty plates of PR #86.)
- A groceries list has more room above its title and under it.
- Adding a recipe is one bottom sheet from start to finish (`add-recipe-sheet.tsx`): its photo and name or a way to read one in, the reading, the recipe to look over, then onto the wheel. The meal chips have their icons. `/recipes/new` still works as a page.
- The invite form is two even fields and a button. The message and the sign-in page say "Hi Ben, Welcome to Figg!"
- Someone new goes to `/welcome`: pick your fig, with every setting, then "What do you want to do first?" (Save my recipes, or Plan my week). Only planners get the About me questions. Nothing asks them to follow anyone ("LOL dont put follow me as a step").
- Tests: `feedback-r20.spec.ts`, and `feedback-r20-accounts.spec.ts` with accounts on. R19's and R5-24 now describe this look.

Live (PR #86, Dec 31), the clear parts of Ellie's 26-line list from Dec 30. The bigger ideas were mocked up in Paper ("Skip, add, first visit · Dec 30"); she picked from them on Dec 31 (above).

- Plan next week: "How many new recipes?" runs from "Only favorites" to "All new", which both always show (the percent rides over the handle), then "What's happening next week?". Headings start where their boxes do. Boxes are 16px round and what's in them 12px. Last week also lists what was skipped or swapped, in gray.
- An open meal's fig (voice) is in the card's bottom right corner, so Ingredients and Steps keep the whole row.
- History is cards in the meal's color, with the plate and the photo as it was adjusted, and the day above the name. Skipped ones are gray with a filled "Skipped".
- Groceries is plain white, like the lists page (Ellie: "I like it better without the background"), and its words start 24px in.
- The plate that opens Plan next week has a calendar, not a plus. With no week, or nothing left to make, the purple banner asks, and the words sit straight on the page.
- An empty wheel is still the wheel: empty plates around the plus.
- Scan a photo, Paste a link and Paste text share one look (`src/components/add-way.tsx`).
- Inviting asks for a name. It travels in the link after a # (`/sign-in#hi=Ben`), which browsers don't send to the server, so typing an email never shows whose it is. They can change it when they join.
- Tests: `feedback-r19.spec.ts`, and `feedback-r19-accounts.spec.ts` with accounts on. Older tests that described the old look now describe this one.

Live (PR #84, Dec 30): from Ellie's "Make it more clear when smthg is one vs 2 servings. Default should be 1? If I put it in 2 can u divide the amounts so it shows 1", "Yes switch to 1 as in halve the ingredients etc" (recipes already saved too), and "when you press an ingredient from that page, it should cross it off. And then you can tap again to uncross it."

- A recipe that makes 2 to 4 shows its amounts for 1 serving everywhere, under a line that says so ("For 1 serving · recipe makes 2"). Calories were already per serving, so the two now match. More than 4 (a pan of cornbread) is shown whole, "For all 9 servings".
- Only what's shown is divided (`src/lib/portion.ts`). What's saved is still the whole recipe, so nothing was rewritten, nothing drifts from rounding, and groceries and leftovers still count the whole batch. In the recipe sheet a typed amount is for what's shown, and is saved multiplied back up.
- The cooking screen counts servings, ½, 1, 2, 4 and the whole recipe, and opens at 1. The steps keep their words, so where they're for more servings than are being made, the heading says "for all 2 servings".
- "That page" was read as the cooking screen's Ingredients. What's crossed off is kept on the phone with her place in the recipe.
- Tests: `tests/unit/portion.test.ts`, `feedback-r18-servings.spec.ts`. The five older tests that expected full amounts from a recipe for 4 now expect amounts for 1 (R8-10, R8-11, R9-r3, R9-r7, r6d "bug 2").

Live (PR #83, Dec 30), from Ellie's Dec 30 list:
- "Add it to your wheel?" has the plates and Adjust photo (Ellie: "should be able to choose plate & adjust photo when adding to wheel"), both saved to the recipe as they're changed, and a back arrow to the rating. It shows the recipe's main photo, because that's the one the crop belongs to.
- A made meal that isn't on the wheel has Add to your wheel in History, and in its recipe when opened from the profile or Plan next week.
- Return starts a new line in Notes to yourself. In steps and ingredients it still saves.

Live (PR #82, Dec 30; Ellie picked it from mockups in Paper): the bottom bar's icons sit on little plates, like the meals on their cards (Ellie: "make the bottom icons match what we have today for like breakfast, lunch, snack, dinner").

- Plan, Recipes and Groceries are redrawn with fewer, bolder shapes and the meals' purple line. The meal icons are unchanged.
- Friends is two Figgs looking at each other, drawn like the app icon (Ellie: "make it look like the icon Figg"). Small, they have bigger eyes and no seeds, because outlined seeds had turned into teeth. From 64px they have the app icon's seeds.
- The bar is 72px tall, from 68. Plates are smaller under 360px, so a word clears the round corners of its pill. Tests: `food-icons.spec.ts`.

Live (PR #81, Dec 30): the photo on "How did it go?" sits on the recipe's plate, and with no photo yet the plate is empty (Ellie: "It should have the plate around it too").

Live (PR #79, Dec 30): rating a repeat starts with the photo the recipe already has, with Change photo under it (Ellie: "Old photo should show up if it's a repeat recipe maybe options to update photo"). A new photo becomes the recipe's, and is also kept with that day's meal, so an earlier meal keeps the photo that was added with it. If only an older plan's copy of the dish has a photo, that one shows. Tests: `meal-history.spec.ts`.

Live (PR #77, Dec 30; Ellie picked it from mockups in Paper): every meal card on Plan has a plate left of its title, and the line with the meal and the time is gone.

- On the wheel already: its photo on its own plate, just as the wheel has it (`wheel` on `DeckMeal`, from `getWheelRecipe` in `lib/plan/server.ts`, which also matches by name because older plans made copies). On the wheel without a photo: the faded fig on its plate. Not on the wheel: the meal's icon on a plain plate, even when there's a photo, so a photo always means a repeat.
- The plate is the same size in the same place on every card (Ellie: "without messing up the symmetry of the cards"), smaller under 360px. Ingredients line up under the title. The open card's fig is at the end of the Ingredients and Steps row.
- VoiceOver still hears which meal it is, and "on your wheel".
- A variant's "+ oranges" sits under the title, beside the plate. The plate shows the recipe it's a variant of.
- Tests: `plan-plates.spec.ts`. `food-icons.spec.ts`, `fig-look.spec.ts` and `voice-everywhere.spec.ts` were changed to match.

Live (PR #78, Dec 30): a dish that's one of her recipes with a small change shows up as a variant of it, not a new recipe (Ellie: "it should just use my old turkey sandwich recipe and then like add oranges", "if it's like just like swapping out one ingredient, you should just add that as a swap"). `0019_variants.sql` (one new column) is already on the live database (Dec 30, with Ellie's OK).

- What's different is counted, not scored as a percentage. One or two foods added, swapped or left out, cooked the same way, is a variant. Three, or another main cooking method, is a new recipe. `src/lib/plan/variant.ts` decides, for the import and its preview alike.
- An add stays on that day's meal (`plan_meals.variant`), which says "+ oranges"; the recipe is untouched. A swap also becomes an option on the recipe's own ingredient, and only that day has it picked.
- Claude names the recipe in `variant_of`, and the ingredients have to agree. If Claude names none, the titles must share two words and the calories be within 25%, because showing the wrong recipe is worse than a second one.
- The recipe's sheet lists what was added under Sides, above the servings (Ellie: "maybe call it sides and put it above the serving"), as rows like the ingredients, with no plus of their own (Ellie: "sides should look more clean"). A swap is a quiet "or burger bun" under the ingredient it replaces (Ellie: "Swap should go under the item it's swapping out"). Tapping either shows when it's planned and Make it its own recipe. "Make it its own recipe", there and on the open Plan card, splits one out with Undo; a split one isn't matched again.
- Copy for Claude now lists what's in each saved recipe, so the message is longer than before.
- Left as they are: recipes already saved twice under near-alike names (an exact name still wins), a change of amount only ("extra broccoli" is a new recipe), and the grocery list, which still comes from Claude's reply. A swap doesn't reword the saved steps.
- Tests: `tests/unit/variant.test.ts`, `variants.spec.ts` (neither locked).

In review (Dec 29, branch `claude/project-thread-jr2vzk`): the grocery list says what to buy, not grams (Ellie: "I want it in like the buyable amount"). Bell pepper 660 g is 5, cottage cheese 2130 g is 3 tubs (24 oz), meat is by the half pound.

- `src/lib/buyable.ts` turns the plan's amounts into these when the list is shown, so the list already in use changes too. What's saved is still the plan's own line, and recipes and voice mode stay in grams. What she typed in herself is shown as typed.
- Package sizes and the weight of one of each food are typical US grocery ones, in one table there. It rounds up, but lets a plan be up to 5% short rather than buy a whole extra one. A food it doesn't know is in pounds or ounces.
- The prompt for Claude now asks for groceries the way they're bought. Those amounts are shown as they come.
- Renaming an item keeps its amount; typing "bell pepper, 3" changes both.
- Tests: `tests/unit/buyable.test.ts`, `groceries-buyable.spec.ts`.

Live (PR #80, Dec 30): from Ellie's "The card on main page should go to the 'voice mode' page on tap. If it's alr expanded", "Change amts should go somewhere more intuitive also make ingredients and steps full width".

- Plan: a tap on a closed card opens it, and a tap on an open one goes to the cooking screen, on Ingredients or Steps, whichever the card was showing. The microphone still waits for a tap on the fig. "Show less" at the bottom closes a card (our addition, since the tap no longer does; words because of "I don't love the arrow").
- ½×, 1×, 2× and 4× moved from under the ingredients to right above them, as one full-width switch that says "Makes 2 servings".
- The Ingredients and Steps switch fills its row on Plan cards, the recipe sheet and a friend's meal. On an open Plan card it makes room at the end for the fig that starts cooking.
- Tests: `feedback-r17-cook.spec.ts`. R1-3 (its fade check), R6-4 and sometimes R3-14 fail on `main` too, so they aren't from this.

Live (PR #65, Dec 28; Ellie picked it from mockups in Paper): the profile is filled with your fig's color.

- Who you are stays on the color: name and how many meals. The white below is for recipes (Ellie: "i like the white part being just for the recipes"), except the one button beside the fig. The fig on its plate sits half on each. The month is right above the meals, because beside the name it read as the day she joined.
- No profile photos (Ellie: "Get rid of the option to add a photo"): everyone is a fig, on Edit profile and in About me too. A photo saved before stays on the phone, unused and unshown.
- Page color, on Edit profile, is the fig's background until another is picked, and Match my fig sets it back (`page` in `lib/profile-fig.ts`; null means it matches). It's on the phone with the fig, in `recipe-box:profile-fig@1`. The plate is still `recipe-box:profile-plate@1`.
- Live (PR #66): the fig's colors, plate and page color are one gray card on Edit profile, "Your fig", closed on every visit and apart from About me (Ellie, Dec 28: "your fig settings should be collapsable ... or like separated at the very least"). Tests open it with `openFig` in `helpers.ts`.
- Live (PR #66; Ellie, Dec 28, picked "version 1 for all of them" from mockups in Paper): Edit profile is a wide gray button on the white, beside the fig and in line with the name (`onWhite`: `#e8e8ed`, because Ellie wanted it "slightly more visible"; Follow is in the same spot on a friend's profile). On Edit profile a long name wraps instead of being cut off (a textarea that saves as one line), the inside colors have seeds (`FigInside`), goals and food sit under an "About me" heading with the Claude line under it, and the two foods are gray text boxes. In review (branch `plan-food-boxes`; Ellie: "do the text boxes on plan next week too"): the same boxes in Plan next week's About me.
- Both pages share one top, `ProfileTop` in `profile-picture.tsx`, so the picture doesn't move between them. The color fades in once the phone's copy can be read, so it never starts as another color.
- Edit profile is drawn before it wakes up, so a name can be typed before anything listens. `typed-early.ts` notes it as it's typed (React resets the box as it wakes, sometimes twice) and `account.tsx` keeps it. The name is saved at each pause in typing; a page that's closing sends anything newer to `/api/name` with a beacon, but a busy browser can drop that (about 1 in 11 on a loaded Mac), so don't rely on it. Test: `name-early.spec.ts`.
- A long name wraps and pushes the fig and the meals down (Ellie: "fine for long names for now").
- Tests: `profile-fig.spec.ts`, `profile-card.spec.ts`. The locked tests about the photo were changed or taken out with it.

In review (branch `claude/project-thread-13onyr`; Ellie, Dec 29: "a slider of like showing how much new recipes you want to try versus old ones", "make it like a fun interaction", "what percent you want to be like new things"): "Try something new?" on Plan next week, above "Anything coming up?".

- A thick line whose handle is a small plate cut in ten; each ten percent serves a slice. The percent sits under the handle, between Favorites and All new, and an end's label makes way when the two would touch. Ellie picked it on Dec 30 from three rounds of pictures: the first one, Figg walking along ten plates, was "clunky and big", and she wanted a thicker line, a thinner section and no words on the line. A tap sends the plate there; keys and VoiceOver use the range input underneath. Scrolling the page past it doesn't move it.
- What it shows is always what Claude is told, so it starts at a real number: 30%, a guess of ours. Putting it on Plan next week was our guess too. It counts different recipes, not meals, and leaves out alternates. If there aren't enough old recipes, Claude fills in with new ones.
- The goal Try new foods now asks for new ingredients only, because the slider says how many recipes are new.
- Kept on the phone with the rest of the check-in (`newShare`). Code: `lib/plan/new-share.ts`, `week-checkin/new-share.tsx`. Tests: `new-share.test.ts`, `new-share.spec.ts` (not locked). Not tried on an iPhone.

Live but switched off (PR #51, Dec 27, "let's start building it" and "let's do invite only for now"): accounts, step 1 of sharing Figg with friends. Friends, profiles, sharing a recipe, the feed, hearts and comments come after, in that order.

Live but switched off, like accounts (PR #67, merged Dec 29): friends. Ellie picked the screens from mockups in Paper.

- What Ellie decided (Dec 27): everyone on Figg can see everyone's recipes, which for now means ones that have been made (`visible.ts`), because a profile shows meals made and not everything saved; following is one tap with no approval; a profile shows the meals someone made and their stars. Notes, goals, weight, activity, food and emails always stay private.
- `src/lib/friends/server.ts` reads and `actions.ts` saves. Everything starts from `viewer()`, so with accounts off or nobody signed in no friends table is touched. Every column is named, never a whole row, because meals and recipes carry private notes: keep it that way.
- `0018_friends.sql` adds only new tables, so the app works before and after it runs. It ran on the live database on Dec 29.
- The feed (`/friends`, its own tab once signed in): plain white, words on the left, the whole plate on the right, about four to a screen. Tapping a meal opens it like one of your own recipes, then a line, the word Comments, and the comments ("I kind of want to see like the actual recipe and then the comments"). Save recipe is only in there.
- A friend's profile is yours with Follow where Edit profile is. Both share `ProfileTop` and `MadeGrid`.
- Others see your fig and its plate, never a photo. The phone is still where they're kept. `KeepFace`, on Friends, Profile and Edit profile, sends what was changed on this phone and takes what was changed on another since, by when the account's copy was saved.
- Recipe photos still have public, unguessable addresses.
- Saving someone's recipe makes your own copy, with its own photo file, without the notes. `forked_from_id` says which recipe it came from.
- Tests: `tests/unit/friends-db.test.ts`, on the same `recipes_two` database as `accounts-db.test.ts`, one after the other, and `tests/e2e/friends.spec.ts` and `friends-recheck.spec.ts`, which need a server with accounts on, like `accounts.spec.ts`.

- `ACCOUNTS=on` switches it on. Without it nothing changes: everything belongs to person 1 and nobody signs in.
- Email, then a code sent to it, no password (Ellie). Supabase makes and emails the code; who's invited and staying signed in are our own tables (`people`, `sessions`). Code: `src/lib/auth/`, `/sign-in`, `/account`.
- Recipes, lists, grocery lists, weeks and learned foods have an owner. Everything else belongs to whoever has what it hangs off. Every read and save goes through `me()`; a new action or read has to be added to `accounts-db.test.ts`, which fails until it is.
- What's kept on the phone (check-in draft, your fig and its plate, voice log) is put away and brought back when someone else signs in on it (`lib/auth/device.ts`).
- A friend gets 40 recipe reads from Claude a month. Person 1 has no limit. The limit on voice questions is 300. Both numbers are guesses.
- Friends have voice mode (Ellie, Dec 29: "for friends unlock the voice mode again im just sending it to a few"), after a day of it being only person 1's (PRs #70, #71). `hasVoice` in `lib/auth/me.ts` decides it. Locked again, a friend gets the same cooking screen with only Ingredients (and ½× to 4×) and Steps; no test covers that while it's open to everyone. Test: `voice-friends.spec.ts`, on a server with accounts on.
- `/sign-in` (Ellie, Dec 27, picked it: "I love the first one"): beige, and the big fig leaning in from the right with its foot out of sight (`peeking-fig.tsx`). No label over the field, the example text says what it's for.
- `/account` is Edit profile, and works without accounts too (then it's only the name, fig, plate, page color and About me; the name is the first person's in `people`). Ellie, Dec 27: the name is the heading and is edited in place. The About me fields sit under it with no label and no gray box, after one line saying Claude uses them. Goals shows the ones picked, and drops down for the rest. They're one saved copy, on the phone, shared with Plan next week (`use-saved-checkin.ts`). Deleting an account clears it from the phone. Inviting happens on a dark purple card, email and all, with two small figs hugging on top of the button; Sign out is under it.
- With Apple Health on, weight and activity say "From Apple Health" on both pages (no lock icon, no explaining: Ellie). Tapping one offers "Fill it in myself", and "Use Apple Health" gives it back (`HealthLink.own`). Something typed over Health's value before this goes back to Health's.
- Switching it on: `0016` and `0018` ran on the live database and person 1 has an email (Dec 29, Ellie: "Yes, go ahead"; every table is copied in `backup_20261229`). Left: a real code has to arrive first (Supabase sends through Gmail, and the first try timed out), then `ACCOUNTS=on` in Vercel and a redeploy. Turned on before that, nobody can sign in, Ellie included.
- `0015_accounts.sql` ran on the live database on Dec 27, with Ellie's yes, after every table was copied.
- Not tried yet: a real emailed code. The tests use a fixed one.
- Photo files stay at their long, unguessable public addresses for now. Making them private belongs with step 2, when things are first shared.

Live (PR #57; Ellie, Dec 27, 11:43 PM: "clicking on the recipe should pull up the recipe first not ur rating"; and "we should keep a history of those jic"):

- A made meal opens its recipe first, in Your meals, Last week and Recipe history, as it already did in Plan's History. The recipe shows "Made Dec 14" with that time's stars; tapping that opens the rating sheet. Stars on the cards aren't a button of their own: they sit in the middle, where a tap for the recipe lands. A recipe opened from a made meal can't be deleted there, because every time it was made would go with it.
- The three boxes on Plan next week are kept each time they're copied for Claude, one entry per day (`week_notes`), and each box has its own "Past notes" inside it, showing only what was in that box (Ellie, Dec 28: "separated by input field and should be near the input fields"). What was on the phone before this goes in first. The boxes still keep their words from week to week.
- `drizzle/0017_week_notes.sql` (one empty table) ran on the live database on Dec 28, with Ellie's yes.

Live (merged Dec 27 as PR #48; "notes for next time" and "a history of all the meals you've made ... in like a grid on your profile"). `drizzle/0014_photo_meal.sql` ran on the live database on Dec 27, with Ellie's yes.

- The rating sheet (her second round, same evening): a round photo button, and purple stars. It has no note box (Ellie, Dec 27: "I'd rather see the full recipe in context than add a private note"): "Any tweaks for next time?" opens the full recipe on its steps, and so does adding the meal to the wheel. Notes written there before are kept. A comment for friends can go on this sheet once there are accounts.
- Notes live under the steps, never at the top (Ellie): the recipe's own (`recipes.notes`), then the newest note from a time it was made, by dish name. Same on the open Plan card.
- The servings stepper says "This recipe makes".
- `/profile`, from the round button on Plan: every meal made, by month, each on its plate. A remade meal is its own tile. Tap one for its recipe. The top was redrawn on Dec 28, see below.
- A photo added from the rating sheet belongs to that one meal (`photos.plan_meal_id`), so a remake doesn't change the older picture. Without one, a tile shows the recipe's photo.
- Also here, by Ellie's ask: the lunch icon is a salad bowl, snack a pear and dessert a chocolate bar.
- Recipe history in About me (was "Recipes I've made") (Ellie, Dec 27: "it's not showing like my whole wheel. Which I wanted to show"): All lists what she made, then the rest of the wheel, one card per dish and no "Show all". The toggle's other half, Recipes I've made, is only what she made; it replaced New, which was close to Last week (Ellie, Dec 27). Liked and Didn't like are gone, and so are the meal, date and count on each card (Ellie, same evening). Swipe right deletes: it hides the dish here and leaves its meals out of the copy for Claude (`deleted` and `leftOut`, kept on the phone), and nothing in the database or on the wheel changes. Swipe left edits the rating; a wheel recipe never made from a plan has no meal to rate, so it has no left swipe. It's one card per recipe; `/profile` is one tile per time. These cards and Last week's put the name, note and stars in one column, beside the photo on its plate, or the fig without a photo.
- New recipe page (Ellie, Dec 27: "it should be in a circle with the borders"): Add photo is an empty plate and Import recipe is a button in the top right corner. The page deals the plate (`dealPlate`), and saving keeps it, so the photo stays on the plate it was seen on.
- Tests: `meal-history.spec.ts`, `profile-card.spec.ts`, `profile-name.spec.ts`.

Rounds 9 to 11 are live, and so is all of round 12 (Ellie, Dec 25):

- Plan's "To make / Skipped / Made" switch, with undo and "Make today" (PR #28; now Make and History, PR #38).
- Voice: answers come in the unit asked for, replies start sooner, and a ring around the orb shows when it's listening (PR #26). Grams, conversions and replacements get a proper answer (PR #29).
- Cottage cheese has its own calories instead of counting as regular cheese. Six recipes with estimated calories keep the old number in the Swap list until they are next edited; the recipe itself shows the new one.
- Voice mode's steps scroll as a wheel, like the alarm picker (PR #27).
- New name and icon: Figg, with the side-eyeing fig (PR #30). Needs one iPhone reinstall.

The new icon, the same side-eye on a cut-open purple and red fig, is merged (PR #34). The iPhone shows it after a reinstall.

Voice answers start with the number asked for; the rules answer only when every word fits the question, otherwise Claude does; half a sentence waits for the rest; `/cook/log` ("What it heard" on the Talk page) keeps the last 60 turns on the phone (PR #32). Replies stay in Apple's voice; a Kokoro version is saved, unmerged, in PR #33.

Live (PR #35, Ellie, Dec 26): voice mode is gone from the tab bar and opens only from an open meal card. The cooking screen takes the card's colour, starts on the ingredients, and keeps the microphone off until the fig is tapped. The band behind the current step and the timer are pale white now, since yellow vanished on yellow cards. A size asked for by voice is no longer applied again once the recipe itself was resized on the card (PR #36).

Live (PR #43, Ellie, Dec 26, after seeing the fig colours): honey for breakfast, so it isn't a second pink beside lunch; the fig rolls along the Make and History switch, whole on Make and bitten on History; Spin has a fig slice that turns with the wheel; a recipe without a photo shows the app icon's fig instead of its first letter, and the add tile is a whole fig; the tab bar's highlight no longer turns square on iPhone while it slides (a "fully round" radius is now given in real pixels). Tests: `fig-look.spec.ts`.

Live (PR #45, Ellie, Dec 26, picked from pictures): the fig on a recipe without a photo is half faded, on the plate's own off-white instead of rose, so it reads as a placeholder; the add tile is a round fig slice instead of a purple whole fig.

Live (PR #39, Ellie, Dec 26: "a little more figg coded"): the colours come from the icon, and the voice button is the fig itself, whose eyes show what voice mode is doing. Tests: `fig-look.spec.ts`.

Live (PR #37, Dec 26): recipe photos sit on decorated plates, on the wheel, in the recipe sheet and on the recipe page. Nine rims in fig colours, drawn in `src/components/plate.tsx`; the list and its order are in `src/lib/plates.ts` (never reorder it, or recipes change plates). No eyes on plates (Ellie). Tests: `feedback-r14-plates.spec.ts`. Fig slices, purple checks and petals were redrawn, calmer and more realistic (PR #41).

Live (PR #42, Dec 26): the Photo sheet can turn a photo a quarter turn and pick which plate it sits on (`recipes.plate`, from `drizzle/0013_plate.sql`, already on the live database). Turning saves a new, upright picture and leaves the old file in storage. A recipe with no plate picked keeps the one it was dealt.

Live (PR #36, round 13, Ellie's voice call on Dec 26): add ingredient at the left edge with an example; bolder macros on Plan cards; the swap sheet in the meals' colours with photos; Skipped laid out like Made; repeats aren't added to the wheel, the swap list or the plan. Tests: `feedback-r13.spec.ts`.

Live (PR #38, round 14, Ellie, Dec 26): Plan's switch is Make and History. History lists made and skipped meals together, from every week, each with a way back into the plan.

Live (PR #40, Ellie, Dec 26: "making the animations more intentional like the card color expanding to fill the background"): a card's colour grows into the cooking screen with its title, and closing shrinks it back onto that card, still open and where it was; a recipe's photo travels between the wheel, or a History row, and its sheet; one white pill slides between tabs while the list fades in; a swapped meal settles into its card and the word History answers a skip. Tests: `feedback-r14-motion.spec.ts`. Not yet seen on an iPhone.

Live (PR #44, Dec 26): small painted icons for breakfast, lunch, snack, dinner and dessert, on every new meal's card, the swap sheet, the Recipes menu and the Meals choices, and the tab bar and the add-to-wheel page redrawn to match. Tests: `food-icons.spec.ts`. Groceries is still an apple.

Live (PR #49, round 15, Ellie, Dec 26: "I want the old recipe card to show up and not a new one"): a dish Claude plans again uses the recipe already saved, from any week, on the wheel or not. Adding a recipe that's already on the Recipes page, by hand or from a link, text or photo, shows the saved one first. Tests: `feedback-r15-repeats.spec.ts`, `dish-key.test.ts`. Plans imported before this left hidden copies of the same dishes in the database; nothing was merged or deleted.

Live (PR #50, round 15, Ellie, Dec 26): ½×, 1×, 2× and 4× are on the cooking screen's Ingredients page only, for the meal being made. They're gone from the recipe sheet and the Plan card. Test: R15-7.

Live (PR #52, round 16, Ellie, Dec 27, picked from pictures): Plan next week on Plan is a small fig plate with a plus instead of grey words. From the plan's last day a bigger purple button takes its place: "Your week is almost over. Let's make next week delicious" ("Your week is over" once the last day has passed). It goes by the phone's date only, so it never flashes up a day early. Tests: `feedback-r16-plan-next-week.spec.ts`.

Live (PR #57, Dec 28, Ellie: "make the paste into Claude flow easier", "a purple bottom sheet that says like paste here", then "should look the same as the white paste it box" and no toggle, "it should just appear after u hit copy"): Copy for Claude brings up Open Claude and a white box for the reply under it, with nothing to open. It stays for a day or until the week is added, since copying again would wipe the reply off the clipboard. Coming back brings up a purple sheet with the same box (`replyBox` in `week-checkin/styles.ts`), on Plan too, in case iOS closed Figg meanwhile. On the sheet it's a button, so one tap pastes without the keyboard; if the clipboard can't be read it becomes a real box in place. A good reply opens the week with Add to plan always in sight. Closing the sheet puts it away until she leaves again, and it stops after 3 hours. Loading the page again doesn't count as leaving. Her own message pasted by mistake says it belongs in Claude. Code: `claude-return.tsx` (on every page, so it only watches), `claude-return-sheet.tsx` (loaded when it's needed; loading it everywhere slowed the first tap on Plan), `lib/plan/claude-trip.ts`. Tests: `claude-return.spec.ts` (not locked). Not tried on an iPhone: the paste, and whether Open Claude opens the Claude app.

PR #57 was merged on Dec 28. It held PRs #55, #59, #60 and #61, which are closed (Ellie: "Put all of these PRs into one PR at the end").

Live (PR #54): a cooking timer that has gone off stays until it's dismissed, through a reload or leaving for another screen, for half an hour. Before, a reload lost it. The moment it ended is saved with her place in the recipe (`rang` in `cook-screen.tsx`). Tests: `timer-kept.spec.ts`.

Live (PR #57, Dec 28): "cancel the timer" stops one that has gone off, here or for another meal; marking the meal made from Plan clears its alert but leaves a running one; another meal's alert shows under the recipe's name while cooking (`cook-timer.tsx`); an open cooking screen lets go after half an hour too. Tests: `timer-leftovers.spec.ts`. Things removed while the message is up share one Undo, on a recipe, groceries and skipped meals; swaps on Plan still undo one at a time. Tests: `undo-all.spec.ts`. A failed save costs nothing else its Undo, and what won't come back can be tried again. Rows go back under their old number (`lib/issued-id.ts`), so putting one back twice can't make two. With a timer running here and another meal's alert up, "cancel the timer" stops the alert. Known gaps: closing a recipe while Undo is working hides a failure, and Undo also puts back which swap was chosen, over one picked in the seconds after the removal. The "bug 6" timer test can fail now and then: it writes the timer before the page has started, and in development React's second start-up run saves over it (it does on `main` too). Tests: `undo-failures.spec.ts`.

Live (PR #57, Dec 27): Plan next week is lilac, like the plate that opens it, with each section on a white card (`data-ground` in `globals.css` tints a page). About me follows the iPhone's own grouped lists: dark medium titles on one left edge, what's filled in under them, hairlines between, and "From Apple Health" under the value it's about. The Health heart uses the colours of Apple's own icon. Chosen goals are rounded rectangles, and Last week's cards leave out the meal and minutes. "Recipes for" shows the meal's icon. Words on lilac are fig or ink, since the hint grey is too faint there. Tests: `about-me-sections.spec.ts`.

Live (PR #57, Dec 28, Ellie: "a few more goal options that aren't weight loss focused"): Eat more plants, Sleep better, Gut health and Try new foods, on Edit profile and Plan next week. Copy for Claude says what each asks of the meals (`GOAL_MEANS` in `checkin.ts`). When goals are picked and Lose fat isn't one, it also says not to plan a calorie deficit, since last week's targets otherwise carry over; an Other goal in her own words turns that line off. Every goal, Other too, has its own colour (Ellie: "make sure each is a diff color but still in color scheme"): plum, bloom, peach and fern join the fig palette in `globals.css`. Tests: `goals.test.ts`, `goal-colors.spec.ts`.

Live (PR #63, Dec 28): "Anything coming up?" on Plan next week (Ellie, Dec 28: "a calendar view of the next week", with a way to say "I'm getting coffee this day, or this is going to be a really busy day").

- Seven days to tap. A day takes Super busy, Coffee, Breakfast, Lunch or Dinner out with one tap and nothing more asked. Other opens a note for that day. Copy for Claude sends each by date with what it asks of the meals. Saved on the phone by date, so one week's marks never show up in the next. Code: `lib/plan/coming-up.ts`, `week-checkin/coming-up.tsx`.
- The week shown is the coming Monday's (today, on a Monday), or the one after a plan that already covers it.
- "Sync your calendar" (Ellie's name for it, Dec 28) is off until she switches it on. It only adds a line to the copy asking Claude to read the calendar connected in Claude; Figg never sees it, and event names stay out of the plan. Ellie picked this on Dec 28 over the iPhone app reading the phone's calendars (free, needs a reinstall) and Figg signing in to Google. Not tried with a real calendar yet.

Silent mode: Safari speaks on an audio session the page can't control, so replies there can't be made to ignore the switch without playing them as audio files. The iPhone app's own fix (PR #21) is in `ios/` and needs a reinstall; `/cook/log` says whether the installed app has it.

## Next

1. Pick up from [HANDOFF.md](HANDOFF.md): what is waiting on Ellie. The iPhone app was built on the Mac and installed on Dec 27.
2. Cook a meal with voice on a real iPhone, Silent mode off. Speech has never been tested on a phone.
3. Use it for one full week: plan, cook, rate, Copy for Claude, import the next plan.
4. Decide whether to turn on the Claude connector (read the week, save a plan). It came in with PR #57 and replaces PR #11, which was built on an older app. It stays off until a key is set (README, "Connecting Claude"), and hasn't been tried from Claude itself. With `ACCOUNTS=on` it refuses everyone: one key can't say whose week it is, so it needs a key per person first.
5. Decide whether Plan next week should sync between Safari and the iPhone app. Today it's saved on each device.

### Known small issues

- An ingredient choice's name can only be changed in the full editor.
- Some browser tests are timing-sensitive: `r6d` bug 6 (only in development: React runs effects twice there, so for about 20 ms after a reload the saved timer is blank, and the test can reload inside that gap), `r7c` c13, `r6c` V4 (its question can slip past the stand-in to the real server, which answers "Claude isn't set up yet"), the `r6f` quick flick, `friends` "isn't lost to a plate" (the page still open from before can save over the plate the test puts in), and `r8` R8-2 and R8-3, which tap before the page has loaded. Rerun them alone before trusting a failure.

## Done

| Date | What shipped | PR |
|---|---|---|
| 2026-12-25 | Round 12: Plan's To make / Skipped / Made switch, faster voice replies, steps as a wheel, the name Figg and its icon | #26, #27, #28, #30 |
| 2026-12-24 | Round 11: even spacing, photos in Copy for Claude, bigger centered ingredients in voice mode | #25 |
| 2026-12-24 | Simpler calories sheet: a big total and one line per ingredient | #22 |
| 2026-12-24 | Rounds 9-10: swipes with a halfway stop, Ingredients and Steps switch, everything editable in the recipe sheet, calories sheet, profile photo and history, Apple Health, continuous voice, first spacing fixes | #21 |
| 2026-12-23 | Rounds 5-8: always-editable recipe sheet, "Earlier this week" log, Claude's groceries and My items, roomier About me, steadier voice, saved pages for offline, iPhone install script | #13 |
| 2026-12-22 | Round 1: Your week, voice pages, Orbit photo wheel, new tab bar, iPhone app shell | #12 |
| 2026-12-21 | Overnight bug fixes, pale card redesign, Claude fallback for voice, locked tests | #10 |
| 2026-12-20 | Meal deck: import Claude's week, day-by-day cards, voice cooking | #8 |

The iPhone app was installed on a real phone on 2026-12-23. With a free Apple ID it needs `ios/install.sh` again every 7 days.

## Key decisions

**Product**
- Claude writes the week and the app is where you act on it. It is a planner, not a calorie tracker: no daily totals, no rings, just numbers.
- Copy for Claude puts the words first, then each photo as its own clipboard item, so the app pasted into needn't pick one. Browsers that can't do that get the words alone. "Copy only the words" shows after a copy with photos.
- Figg can't paste Claude's reply by itself: iOS lets a page read the clipboard only during a tap, then asks with its own Paste bubble. So it's tap the box, iOS's Paste, Add to plan. The message isn't put in the link to Claude, because it holds personal details and can't carry photos. Adding the week, or 3 hours passing, ends the wait.
- Plan next week is one editable page with a single Copy for Claude. Low ratings fill "Recipes I don't like" and go to Claude.
- Lunch and dinner are separate labels over one shared set of recipes.

**Plan**
- Swiping left halfway leaves Swap and Skip showing, to tap. All the way skips. Past the two buttons the card drags at half speed, because skipping by accident was too easy. Right is Made it.
- The Ingredients and Steps switch shows on closed cards too; tapping a half opens the card to it.
- No Made it, Swap or Skip buttons on the card. The swipes replace them; hidden ones remain for keyboards and VoiceOver.
- Plan has two lists behind one switch: Make, and History (Ellie, Dec 26; it was To make, Skipped and Made for a day). History mixes made, skipped and swapped-out meals, newest first, and goes back through every week. The end of the row has the stars, or the word Skipped or Swapped.
- "Make again" adds a copy of the meal to today, so the old one keeps its day and rating. Swapped-out meals from earlier weeks aren't listed, only made and skipped ones.
- Macros on a card are four bold numbers with their names under them (Ellie, Dec 26: the single small line was hard to see). Still no rings.
- One dish is one recipe. `savedDishes` in `plan/server.ts` is the only place that decides what counts as a repeat, by name through `dishKey`: capitals, accents, punctuation, "&" and a plural "s" don't count, a different word does. Names aren't unique in the database on purpose, because with accounts two people can each have the same dish.
- A repeat shows the saved recipe's amounts, steps, photo and calories, not the ones in Claude's reply. The prompt tells Claude to give a changed meal a new title and name the recipe it comes from (`variant_of`). The grocery list still comes from the reply. The copy for Claude lists her saved recipes with their numbers per serving (`reusable` in `checkin.ts`: on the wheel or made before, not disliked or deleted, 80 at most), and the import preview's day totals use the saved numbers too (`withSavedNumbers`), so a plan adds up the same in Claude, the preview and Plan (Ellie, Dec 28). It lists what's in each one too, so Claude can tell a small change from a new dish. Editing a recipe changes it on every day it's planned.
- Each time a meal is made is still its own row in History. Old plans have copies of the same dish, so "already on the wheel" and a swap's photo go by name too. Swap leaves out wheel recipes already in the plan, and pasting the same reply twice adds nothing.
- "Make today" adds a skipped or swapped-out meal to today and leaves the rest of the plan alone. "Undo skip" shows only while its day is still ahead, and "Undo swap" only while the meal that replaced it hasn't been made or skipped.
- Renaming a recipe renames its planned meals, unless Claude gave the meal a different name.

**Groceries**
- The list comes from Claude's reply. Swaps never change it, because the shopping is already done.
- An item with no aisle (`detail` is null) is the user's own. Those move to the next week's list unless ticked, and Clear leaves them.
- The blank line for adding an item is at the end.

**Recipe sheet**
- No Edit button. Everything saves where it's typed; tap the photo, tags or calories to change them, each in its own bottom sheet.
- The calories sheet opens as the per-serving total and a plain list, one number a line. Tapping an ingredient opens its Scan label and calories, protein, fat and fiber, one ingredient at a time. Carbs and sugar follow the calories.

- Servings to make are picked only on the cooking screen (Ellie, Dec 26: "just double it for the time I'm making it", "only ... when you're actually cooking"). It's the same resize voice uses, kept on the phone with her place in the recipe and forgotten once the meal is made. Nothing is saved to the recipe, the plan or other days.

**Voice**
- Common requests are handled in the app. Anything else goes to Claude Haiku 5.5 through `/api/cook/ask`.
- An answer uses the unit that was asked for, from the weight in the line's brackets ("1 Oikos cup (150 g)") before the food table. If it can't be worked out, Claude gets the question; it never falls back to the recipe's unit.
- Spoken conversions have a few cup weights of their own (`CUP_G` in `intents.ts`), such as pumpkin puree and egg whites, kept apart from the food table so calories stay as they are.
- A replacement is read out only when the recipe has saved swaps. Otherwise, or when the question names another food, Claude answers with an amount in grams.
- In the iPhone app a half-second pause ends a sentence that is already a whole question. Changes and timers wait for the app's full pause. A question for Claude is sent during that pause, so the two waits overlap.
- The voice button is Figg from the icon: looks aside while waiting, at you while listening, up while thinking, and bobs while talking. The ring and ripples around it mean listening and nothing else. A turning arc is thinking.
- No Next or Back buttons. Steps are a wheel like the iPhone's alarm picker (Ellie, round 12; before that the list stayed put): scroll or tap, and it always settles with one step on the yellow band in the middle. Every reply is also shown in writing.
- Ingredients page: one centered line each, 22-26px (32 was too big for Ellie), the largest size at which the whole list stays on one line. A line too long even at 22px wraps instead of shrinking the rest (about 2% of a sample of real ones; Ellie's limit is 5%).

**iPhone app**
- A thin native shell around the live site, using Apple's speech. Web changes reach it without a reinstall.
- Free signing, not the paid developer program.
- Never commit the signing team id in `ios/MyTable.xcodeproj/project.pbxproj`.

**Motion**
- Something moves only to show where it came from or went. It's in `src/lib/motion/`: `card-reveal` (card to cooking screen), `photo-flight` (recipe photos), `use-sliding-pill` (tabs), `curves`. Nothing over 420ms, and reduced motion only fades.
- The colour starts on the tap and the page changes 200ms later, once it's covered. Changing sooner showed Plan's loading screen around the growing card. If the next page doesn't come in 4 seconds the colour lifts.
- The Made it swipe, the wheel's spin and the season section were left alone; Ellie likes them as they are.

**Design**
- Food icons are in `src/components/food-icons.tsx`: the plates' colours inside a fig-skin line, edges a little uneven, no eyes. The line turns cream on fig purple (`onFig`) so red still stands out there. Arrows, X, plus and the season icons stay plain lines.
- The app is called Figg (was My Table), a made-up food word. The icon is a fig cut open, on rose: flat shapes, no shadows. It replaced a slate fig on blue that looked like garlic (Ellie, Dec 25). It's drawn in `src/lib/app-icon.tsx`, with a 1024px copy in `ios/MyTable/Assets.xcassets`. The Xcode project keeps the name MyTable and the same app id, so the phone updates the app instead of adding a second one.
- The repo is `figg` (was `recipes`) and the Mac folder is `~/Developer/figg` (was `recipe-box`), renamed 2026-12-26. Keep `recipe-box` in the saved-data keys and the `recipe-box/week@1` plan format, or saved check-ins and old plans stop loading. The site is at `cookfigg.vercel.app` since Dec 29, and the old `recipe-box-eight-mu` address sends people there. An iPhone app installed before then opens an address made from the old Vercel project name, so it needs `ios/install.sh` again.
- Anything you tap that says a word is a rounded rectangle (`rounded-btn`, or `rounded-btn-sm` under 44px), not a pill. Round buttons hold only an icon. Small labels you only read stay pills.
- Recipes have painted plates, flat shapes only. A recipe keeps its plate everywhere because it goes by the recipe's id, so two neighbours on the wheel can now and then match. The wheel's pick is 212px, up from 190, to win back some of the photo the rim takes.
- Hint text is `#6e6e73`, short, and never takes two lines.
- Undo sits above the bottom bar and never touches it.
- Spacing: 20px sides on pages and sheets (Groceries is 16px, Ellie's ask), 20px inside cards, 12px between cards, 24px between sections, 8px from a label to its content. Page titles 28px medium, sheet titles 20px medium. Voice mode (24px sides) and the calories sheet title (22px) don't follow this yet.
- The room under a page's last item is `--page-bottom` in `globals.css`, larger when the tab bar shows. Pages don't add their own.
- Pale cards with dark text. Colours, from the fig icon (Dec 26, replacing lemon, sky, Dusty Grape and thistle): fig `#5d3b66` for buttons, the tab bar and quiet text; honey `#fbeac2` for breakfast; blush `#fbdadd` for lunch; lilac `#e8d8ee` for dinner; sage `#dde8d0` for snacks, dessert and the Groceries page; rose `#f3a9b8` only behind the fig. They're named in `globals.css`, so change them there.
- Roomy and quiet: few boxes, lines, shadows and icons. About me is modelled on a Headspace choice screen.

## How we work

- No Vercel test versions (Ellie, Dec 26): `vercel.json` builds only `main`, because the daily build limit is shared by every project in the account. Show pictures before merging, and group small changes into one pull request. The branch pattern is `**` because a single `*` doesn't match names with a slash. A branch made before this change still builds until `main` is merged into it.
- In a Linux container: link `/opt/homebrew/opt/postgresql@16/bin` to `/usr/lib/postgresql/16/bin`, start Postgres as the `postgres` user on port 54329 with a superuser called `sandbox`, and make an empty `.sandbox/pg` so the script skips its own setup. If the pinned Playwright has no browser there, use an uncommitted config that spreads `playwright.config.ts` and sets `launchOptions.executablePath`. The whole browser suite takes over 10 minutes, so run it in parts, one part at a time.
- Run `npm run sandbox`, then `source tests/sandbox/env.sh`. It uses a local database. Treat the live database as read-only.
- For each change: write a failing test, lock it, build, then have a separate agent check it. Don't edit a locked test to make it pass.
- Before merging: `npx tsc --noEmit`, `npx eslint src tests`, `npm test`, `npm run build`, then the browser tests.
- When a merged design change breaks a locked test, update that test and its lock in the next pull request, checked by someone who didn't write it. Left alone, 18 piled up by Dec 27.
- `npm test` alone skips 19 database tests. They need their own database: set `SANDBOX_DB=recipes_d` (recipes) or `SANDBOX_DB=recipes_two` (accounts) before `npm run sandbox` and `source tests/sandbox/env.sh`.
- `groceries.spec.ts` S1 always fails on a production build, because the route it uses is development-only.
- Keep `.claude/`, `results.json` and `src/app/recipes/.claude/` out of commits.

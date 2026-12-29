# First meal plan video

A 22.8-second demo of planning a week with Figg and Claude: goals, last week's meals, notes, copy for Claude, copy the reply, paste it, add it to the plan, get the groceries, and a meal lands on the wheel. `first-meal-plan.mp4` is version 5 at 1080 x 1350, 60 fps, no sound.

## What Ellie asked for

- "Can u use demo studio to make a video for my first figg meal"
- "Here's another vid to show the grocery list updating."
- On version 1: "It doesn't need text explaining it it should be phone case wrapped w zooms where necessary/helpful and just show the flow"
- On version 2: "It's better but it's not a very interesting or compelling video and the paste side of the app isn't super clear can you work on that and also push this to the figg GitHub so we have a working copy"
- On version 3, on a call (speech to text, shortened):
  - "I like it a lot more. I think I want to show a little bit more of the flow where you're like planning the week. [...] you don't have to be like selecting new goals and stuff, but you can kind of like briefly show it."
  - "show the like history part of it [...] and then um add like the person typing something for last week", such as "didn't have a lot of time", "got hungry late at night", "liked beef more than chicken" and "really busy on like Wednesdays"
  - "I like the part where you like paste the meal plan in I want the part where the like whole meal plan on the screen loads in like the colorful boxes I want that to be more fun I like the plates but it's a little bit like um misleading because the plates don't show up anywhere in the actual meal plan part [...] Maybe you can have like all the plates spinning or something and like becoming the meal plan or show like the meal plan stacking up"
  - "I don't love the like grocery icons, but you could show the groceries becoming like the meals and then getting added to your plate. Or your wheel or something."
- On version 4: "Just say like got hungry late at night, don't show removing an item, cut the copy for Claude part shorter so it's just copy for Claude and then swipes to Claude and then pastes it a little too much zooming don't do the swirling played just do the items stacking change my pfp the a fig"

## Done

- Version 5, checked through stills across the whole video, not watched playing.
- The planning steps with one typed note, a finger swipe to Claude and back, Monday's five meals stacking up, and four groceries that become a burger bowl on the wheel.
- The camera leans in twice, for the typing and for the paste. Nothing spins.
- The app icon's fig stands in for Ellie's profile photo everywhere.
- No text added on top, a phone frame throughout, zooms tied to the taps.
- Left out on purpose: daily targets, daily totals, one row of the Plan next week page, the rating pop-up and Control Center.

## What is real and what is rebuilt

- **Screen recordings of the real app:** Claude's reply scrolling, the week scrolling, the grocery list loading and scrolling.
- **Captures of the app with test data:** Sunday's Plan screen, Plan next week with its goals and last week's meals, the purple "Got Claude's reply?" sheet, the frame of the Next week sheet, and the wheel. The three goals and last week's meals are samples, not Ellie's.
- **Rebuilt in `render.mjs`:** every tap, the keyboard and typing, the switches between apps, the tick after copying in Claude, the reply showing in the paste box, the page scrolling, Sunday's date, the wheel (same sizes and spacing as `src/components/today-view.tsx`), and the words in the Next week sheet (`week.json`, from Ellie's own import, without the totals).
- **Invented, not in the app:** the meals stacking up before they spread into the plan, the groceries flying onto a plate, and the painted food. In the app a meal joins the wheel after someone makes and rates it, not from the grocery list.

Demo Studio's export needs Google Chrome, and the machine that made this had no browser, so neither Demo Studio nor Figg could be opened there. That is why there is a script.

## Draw it again

Needs Node 22, `@napi-rs/canvas`, ffmpeg and the Inter fonts. Put the sources below in one folder, then:

```sh
export SRC=/path/to/sources NODE_MODS=/path/to/node_modules OUT=out
mkdir -p $SRC/r1 $SRC/r2
ffmpeg -i first-recording.mp4 -t 9.95 $SRC/r1/%04d.png                     # 597 frames
ffmpeg -i second-recording.mp4 -t 4.25 $SRC/r2/%04d.png                    # 255 frames
node render.mjs still 0.3 2.9 4.9 10.45 13.5 22     # single pictures, by second
seq 0 11 | xargs -P 3 -I{} node render.mjs part {} 12
for i in $(seq 0 11); do echo "file part$i.mp4"; done > $OUT/list.txt
ffmpeg -f concat -i $OUT/list.txt -c copy video.mp4   # should be 1,368 frames
```

More than three at a time can run out of memory and drop frames without saying so, so count them. Timing is in `t`, the zooms in `cam`, the taps in `taps`, the background colors in `tint`.

## Kept outside this repo

This repo is public, and the recordings show Ellie's daily targets and totals. Never commit them. Ask Ellie for:

- The two screen recordings from Dec 27, 2026 (10.8 and 17.7 seconds). Don't use the first 0.25 seconds of the first one: the targets are on screen.
- `status.png`: the top 188 pixels of Ellie's screenshot of the week.
- From the Figg Project's files: `built.png` (`plan-next-week/built.png`), `page.png` (`meal-history/recipe-first-and-past-notes.png`), `sheets.png` (`claude-return/matching-paste-boxes.png`), `goals.png` (`goals/goal-colors.png`) and `goals-off.png` (`goals/new-goals.png`).
- From Ellie's main channel files: `plates.png` (`figg-plates-final.png`, all nine plates), `wheel.png` (`figg-icons/faded-filler-and-slice.png`) and `tabs.png` (`figg-icons/meal-and-tab-icons.png`).

Versions 1 to 4 and version 1's Demo Studio project are also kept outside. `render-v2.mjs` is version 2's script, for reference.

## Left to do

- Ellie's feedback on version 5.
- Ellie posts it. The meal cards show calories and macros, so that is Ellie's call first.
- The paste box is on `main` since PR 57 merged on Dec 28, so the planning, copy, paste and Add to plan steps could be recorded on the phone and swapped in.

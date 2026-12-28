# First meal plan video

A 17.8-second demo of Ellie's first week from Claude going into Figg: copy for Claude, copy the reply, paste it, add it to the plan, get the groceries. `first-meal-plan.mp4` is version 3 at 1080 x 1350, 60 fps, no sound.

## What Ellie asked for

- "Can u use demo studio to make a video for my first figg meal"
- "Here's another vid to show the grocery list updating."
- On version 1: "It doesn't need text explaining it it should be phone case wrapped w zooms where necessary/helpful and just show the flow"
- On version 2: "It's better but it's not a very interesting or compelling video and the paste side of the app isn't super clear can you work on that and also push this to the figg GitHub so we have a working copy"

## Done

- Version 3, checked through stills across the whole video, not watched playing.
- No text added on top, a phone frame throughout, zooms tied to the taps.
- Left out on purpose: daily targets, daily totals, one row of the Plan next week page, the rating pop-up and Control Center.

## What is real and what is rebuilt

- **Screen recordings of the real app:** Claude's reply scrolling, the week scrolling, the grocery list loading and scrolling.
- **Captures of the app with test data:** Sunday's Plan screen, Plan next week, the purple "Got Claude's reply?" sheet, and the frame of the Next week sheet. The purple sheet comes from PR 57, so check that it is live before saying it is.
- **Rebuilt in `render.mjs`:** every tap, the switches between apps, the copied reply flying to the paste box, the cards springing in, the plates, Sunday's date, and the words in the Next week sheet (`week.json`, from Ellie's own import, without the totals).

Demo Studio's export needs Google Chrome, and the machine that made this had no browser, so neither Demo Studio nor Figg could be opened there. That is why there is a script.

## Draw it again

Needs Node 22, `@napi-rs/canvas`, ffmpeg and the Inter fonts. Put the sources below in one folder, then:

```sh
export SRC=/path/to/sources NODE_MODS=/path/to/node_modules OUT=out
mkdir -p $SRC/r1 $SRC/r2
ffmpeg -i first-recording.mp4 -t 9.95 $SRC/r1/%04d.png                     # 597 frames
ffmpeg -i second-recording.mp4 -t 4.25 $SRC/r2/%04d.png                    # 255 frames
node render.mjs still 0.3 4.95 7.35 10.6     # single pictures, by second
seq 0 8 | xargs -P 3 -I{} node render.mjs part {} 9
for i in $(seq 0 8); do echo "file part$i.mp4"; done > $OUT/list.txt
ffmpeg -f concat -i $OUT/list.txt -c copy video.mp4   # should be 1,068 frames
```

More than three at a time can run out of memory and drop frames without saying so, so count them. Timing is in `t`, the zooms in `cam`, the taps in `taps`, the background colors in `tint`.

## Kept outside this repo

This repo is public, and the recordings show Ellie's daily targets and totals. Never commit them. Ask Ellie for:

- The two screen recordings from Dec 27, 2026 (10.8 and 17.7 seconds). Don't use the first 0.25 seconds of the first one: the targets are on screen.
- `status.png`: the top 188 pixels of Ellie's screenshot of the week.
- `built.png`, `page.png`, `sheets.png`: the captures `plan-next-week/built.png`, `meal-history/recipe-first-and-past-notes.png` and `claude-return/purple-paste-sheet.png` in the Figg Project's files.
- `plates.png`: the picture of all nine plates, `figg-plates-final.png`.

Versions 1 and 2 and version 1's Demo Studio project are also kept outside. `render-v2.mjs` is version 2's script, for reference.

## Left to do

- Ellie's feedback on version 3.
- Ellie posts it. The meal cards show calories and macros, so that is Ellie's call first.
- Once PR 57 is live, the copy, paste and Add to plan steps could be recorded on the phone and swapped in.

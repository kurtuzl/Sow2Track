# Step-by-step demo (Try the demo / Take the tour)

The demo in the Web app (`src/demo/demoMarkup.html` + `src/demo/demoLogic.js`) is
**generated** from the canvas mockup "Web Login Demo – Step by Step"
(https://claude.ai/artifact/6y4tTP7PM9AtwVhaySq3TN). Don't edit those two files by hand.

To change the demo:

1. Add a new round, e.g. `make9.cjs`, that edits `project/Main.dc.html`
   (copy the pattern of the others: find an exact piece of text, replace it).
2. Add it to the list in `build.cjs`.
3. Run `node web/scripts/demo/build.cjs`. It rebuilds the board, writes the two app
   files, and runs a quick check (`sim.cjs`).
4. Publish `project/Main.dc.html` to the canvas so the mockup matches the app.

`project/Main.orig.html` is the original onboarding practice mockup the demo starts from.
`src/demo/dcTemplate.ts` draws the board in the app (plus "See more" on parts that scroll).
